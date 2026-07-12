import type {
  ComputedStyleDiffDraft,
  MutationDraft,
  StyleChangeDraft,
  StylesheetRuleChangeDraft,
} from '@/shared/types';
import type { RecorderAttributionState } from './attribution-engine';
import type { RecorderEmitter } from './emitter';
import type { NodeRegistry } from './node-registry';
import type { ObservedScope } from './observed-scope';
import type { RuntimeContextTracker } from './runtime-context';

export function createDomInstrumentation({
  activationTokenAttribute,
  emitter,
  getActiveActivationToken,
  nativeCssStyleDeclaration,
  nativeCssStyleSheet,
  nativeDomTokenList,
  nativeElement,
  nodeRegistry,
  onMutations,
  onStyleChanges,
  onComputedStyleDiffs,
  onStylesheetRuleChanges,
  observedScope,
  runtimeContextTracker,
  targetWindow,
}: {
  activationTokenAttribute: string;
  emitter: RecorderEmitter;
  getActiveActivationToken: () => string | null;
  nativeCssStyleDeclaration: typeof CSSStyleDeclaration | null;
  nativeCssStyleSheet: typeof CSSStyleSheet | null;
  nativeDomTokenList: typeof DOMTokenList | null;
  nativeElement: typeof Element | null;
  nodeRegistry: NodeRegistry;
  onMutations?: (
    mutations: Array<{
      flowActivationToken: string | null;
      mutation: MutationDraft;
    }>
  ) => void;
  onStyleChanges?: (activationToken: string, styleChanges: StyleChangeDraft[]) => void;
  onComputedStyleDiffs?: (activationToken: string, diffs: ComputedStyleDiffDraft[]) => void;
  onStylesheetRuleChanges?: (
    activationToken: string,
    stylesheetRuleChanges: StylesheetRuleChangeDraft[]
  ) => void;
  observedScope: ObservedScope;
  runtimeContextTracker: RuntimeContextTracker;
  targetWindow: Window;
}) {
  const trackedComputedStyleProperties = [
    // Keep this list focused on user-visible design changes that are useful for recreation.
    'display',
    'visibility',
    'opacity',
    'color',
    'background-color',
    'background-image',
    'width',
    'min-width',
    'max-width',
    'height',
    'min-height',
    'max-height',
    'top',
    'right',
    'bottom',
    'left',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'border-radius',
    'box-shadow',
    'filter',
    'backdrop-filter',
    'clip-path',
    'row-gap',
    'column-gap',
    'gap',
    'transform',
  ] as const;
  let activeMutationObserver: MutationObserver | null = null;
  let restorePatchedDomApis: (() => void) | null = null;
  const detachedStylesheetBackings = new Map<
    HTMLStyleElement,
    {
      backingStyle: HTMLStyleElement;
      originalSheetDescriptor?: PropertyDescriptor;
    }
  >();
  // CSSOM writes already emit inline style evidence, so the mirrored attribute record should be skipped once.
  const pendingInlineStyleMutationSkips = new Map<Element, number>();

  const getCurrentStyleAttribution = (): RecorderAttributionState | null =>
    runtimeContextTracker.getCurrentStyleAttribution();

  const sampleTrackedComputedStyle = (target: Element): Record<string, string> => {
    const computedStyle = targetWindow.getComputedStyle(target);
    return Object.fromEntries(
      trackedComputedStyleProperties.map((property) => [property, computedStyle.getPropertyValue(property)])
    );
  };

  const createComputedStyleDiffDrafts = (
    target: Element,
    source: ComputedStyleDiffDraft['source'],
    beforeSample: Record<string, string> | null,
    afterSample: Record<string, string>
  ): ComputedStyleDiffDraft[] => {
    const activeActivationToken = getActiveActivationToken();
    if (!beforeSample || !activeActivationToken || !observedScope.isNodeInObservedScope(target)) {
      return [];
    }

    const attribution = getCurrentStyleAttribution();

    return trackedComputedStyleProperties
      .filter((property) => beforeSample[property] !== afterSample[property])
      .map((property) => ({
        timestamp: Date.now(),
        targetNodeKey: nodeRegistry.getNodeId(target),
        rootEventId:
          attribution?.activationToken === activeActivationToken ? attribution.rootEventId : undefined,
        contextId:
          attribution?.activationToken === activeActivationToken ? attribution.contextId : undefined,
        source,
        property,
        oldValue: beforeSample[property] ?? '',
        newValue: afterSample[property] ?? '',
      }));
  };

  const createStyleChangeDraft = (
    target: Element,
    source: StyleChangeDraft['source'],
    property: string,
    oldValue: string,
    newValue: string
  ): StyleChangeDraft | null => {
    const activeActivationToken = getActiveActivationToken();
    if (!activeActivationToken || !observedScope.isNodeInObservedScope(target)) {
      return null;
    }

    const attribution = getCurrentStyleAttribution();

    return {
      timestamp: Date.now(),
      targetNodeKey: nodeRegistry.getNodeId(target),
      rootEventId:
        attribution?.activationToken === activeActivationToken ? attribution.rootEventId : undefined,
      contextId:
        attribution?.activationToken === activeActivationToken ? attribution.contextId : undefined,
      source,
      property,
      oldValue,
      newValue,
    };
  };

  const isStylesheetStyleRule = (rule: CSSRule | null | undefined): rule is CSSStyleRule => {
    return Boolean(rule && typeof rule === 'object' && 'selectorText' in rule && 'style' in rule);
  };

  const getStylesheetRuleSelectorText = (
    rule: CSSRule | null | undefined,
    fallbackText = ''
  ): string => {
    if (isStylesheetStyleRule(rule) && typeof rule.selectorText === 'string') {
      return rule.selectorText;
    }

    return fallbackText;
  };

  const getStylesheetRuleText = (rule: CSSRule | null | undefined, fallbackText = ''): string => {
    if (rule && typeof rule.cssText === 'string') {
      return rule.cssText;
    }

    return fallbackText;
  };

  const getStylesheetRuleIndex = (rule: CSSRule | null | undefined): number => {
    if (!rule?.parentStyleSheet) {
      return -1;
    }

    return Array.from(rule.parentStyleSheet.cssRules).indexOf(rule);
  };

  const findStylesheetRuleOwner = (declaration: CSSStyleDeclaration): CSSStyleRule | null => {
    const owner = (declaration as CSSStyleDeclaration & { parentRule?: CSSRule | null }).parentRule;
    return isStylesheetStyleRule(owner) ? owner : null;
  };

  const createStylesheetRuleChangeDraft = ({
    source,
    selectorText,
    ruleIndex,
    property,
    oldValue,
    newValue,
  }: {
    source: StylesheetRuleChangeDraft['source'];
    selectorText: string;
    ruleIndex: number;
    property?: string;
    oldValue?: string;
    newValue?: string;
  }): StylesheetRuleChangeDraft | null => {
    const activeActivationToken = getActiveActivationToken();
    if (!activeActivationToken) {
      return null;
    }

    const attribution = getCurrentStyleAttribution();

    // Attach rule evidence to concrete nodes only when the selector can be matched safely.
    const targetNodeIds = selectorText
      ? observedScope
          .collectObservedElements()
          .filter((element) => {
            try {
              return element.matches(selectorText);
            } catch {
              return false;
            }
          })
          .map((element) => nodeRegistry.getNodeId(element))
      : [];

    return {
      timestamp: Date.now(),
      selectorText,
      ruleIndex,
      targetNodeIds,
      property,
      oldValue,
      newValue,
      rootEventId:
        attribution?.activationToken === activeActivationToken ? attribution.rootEventId : undefined,
      contextId:
        attribution?.activationToken === activeActivationToken ? attribution.contextId : undefined,
      source,
    };
  };

  const markInlineStyleMutationSkip = (target: Element): void => {
    pendingInlineStyleMutationSkips.set(target, (pendingInlineStyleMutationSkips.get(target) ?? 0) + 1);
  };

  const consumeInlineStyleMutationSkip = (target: Element): boolean => {
    const pendingCount = pendingInlineStyleMutationSkips.get(target) ?? 0;
    if (pendingCount <= 0) {
      return false;
    }

    if (pendingCount === 1) {
      pendingInlineStyleMutationSkips.delete(target);
      return true;
    }

    pendingInlineStyleMutationSkips.set(target, pendingCount - 1);
    return true;
  };

  const toMutationDraft = (
    record: MutationRecord
  ):
    | {
        flowActivationToken: string | null;
        mutation: MutationDraft;
      }
    | null => {
    const activeActivationToken = getActiveActivationToken();
    if (!activeActivationToken || !observedScope.isNodeInObservedScope(record.target)) {
      return null;
    }

    if (record.type === 'attributes' && record.attributeName === activationTokenAttribute) {
      return null;
    }

    const attribution = runtimeContextTracker.getCurrentMutationAttribution();
    const flowActivationToken =
      !attribution || attribution.activationToken === activeActivationToken
        ? activeActivationToken
        : null;
    const draft: MutationDraft = {
      type: record.type,
      timestamp: Date.now(),
      targetNodeKey: nodeRegistry.getNodeId(record.target),
      rootEventId:
        attribution?.activationToken === activeActivationToken ? attribution.rootEventId : undefined,
      contextId:
        attribution?.activationToken === activeActivationToken ? attribution.contextId : undefined,
    };

    if (record.type === 'childList') {
      draft.addedNodeKeys = Array.from(record.addedNodes).map((node) => nodeRegistry.getNodeId(node));
      draft.removedNodeKeys = Array.from(record.removedNodes).map((node) => nodeRegistry.getNodeId(node));
      return {
        flowActivationToken,
        mutation: draft,
      };
    }

    if (record.type === 'attributes') {
      draft.attributeName = record.attributeName ?? undefined;
      draft.oldValue = record.oldValue;
      draft.newValue =
        record.target instanceof Element && record.attributeName
          ? record.target.getAttribute(record.attributeName)
          : null;
      return {
        flowActivationToken,
        mutation: draft,
      };
    }

    draft.oldValue = record.oldValue;
    draft.newValue = record.target.nodeValue;
    return {
      flowActivationToken,
      mutation: draft,
    };
  };

  const toStyleChangeDrafts = (record: MutationRecord): StyleChangeDraft[] => {
    if (record.type !== 'attributes' || !(record.target instanceof Element) || !record.attributeName) {
      return [];
    }

    if (record.attributeName === activationTokenAttribute) {
      return [];
    }

    if (record.attributeName === 'style') {
      if (consumeInlineStyleMutationSkip(record.target)) {
        return [];
      }

      const draft = createStyleChangeDraft(
        record.target,
        'style-attribute',
        'style',
        record.oldValue ?? '',
        record.target.getAttribute('style') ?? ''
      );
      return draft ? [draft] : [];
    }

    if (record.attributeName === 'class') {
      const draft = createStyleChangeDraft(
        record.target,
        'class-change',
        'class',
        record.oldValue ?? '',
        record.target.getAttribute('class') ?? ''
      );
      return draft ? [draft] : [];
    }

    return [];
  };

  const emitStyleChanges = (activationToken: string, styleChanges: StyleChangeDraft[]): void => {
    if (styleChanges.length === 0) {
      return;
    }

    emitter.emitStyleChanges(activationToken, styleChanges);
    onStyleChanges?.(activationToken, styleChanges);
  };

  const emitComputedStyleDiffs = (
    activationToken: string,
    diffs: ComputedStyleDiffDraft[]
  ): void => {
    if (diffs.length === 0) {
      return;
    }

    emitter.emitComputedStyleDiffs(activationToken, diffs);
    onComputedStyleDiffs?.(activationToken, diffs);
  };

  const emitStylesheetRuleChanges = (
    activationToken: string,
    stylesheetRuleChanges: StylesheetRuleChangeDraft[]
  ): void => {
    if (stylesheetRuleChanges.length === 0) {
      return;
    }

    emitter.emitStylesheetRuleChanges(activationToken, stylesheetRuleChanges);
    onStylesheetRuleChanges?.(activationToken, stylesheetRuleChanges);
  };

  return {
    hydrateDetachedStylesheets(): void {
      if (targetWindow.document === document || !document.head) {
        return;
      }

      targetWindow.document.querySelectorAll('style').forEach((node) => {
        if (!(node instanceof HTMLStyleElement) || node.sheet || detachedStylesheetBackings.has(node)) {
          return;
        }

        const backingStyle = document.createElement('style');
        backingStyle.textContent = node.textContent;
        document.head.appendChild(backingStyle);
        detachedStylesheetBackings.set(node, {
          backingStyle,
          originalSheetDescriptor: Object.getOwnPropertyDescriptor(node, 'sheet'),
        });

        Object.defineProperty(node, 'sheet', {
          configurable: true,
          get: () => backingStyle.sheet,
        });
      });
    },

    install(): void {
      if (restorePatchedDomApis) {
        return;
      }

      const restoreCallbacks: Array<() => void> = [];

      if (nativeCssStyleDeclaration) {
        const nativeSetProperty = nativeCssStyleDeclaration.prototype.setProperty;
        const nativeRemoveProperty = nativeCssStyleDeclaration.prototype.removeProperty;
        const cssTextDescriptor = Object.getOwnPropertyDescriptor(
          nativeCssStyleDeclaration.prototype,
          'cssText'
        );
        const nativeGetCssText = cssTextDescriptor?.get;
        const nativeSetCssText = cssTextDescriptor?.set;

        restoreCallbacks.push(() => {
          nativeCssStyleDeclaration.prototype.setProperty = nativeSetProperty;
          nativeCssStyleDeclaration.prototype.removeProperty = nativeRemoveProperty;
          if (cssTextDescriptor) {
            Object.defineProperty(nativeCssStyleDeclaration.prototype, 'cssText', cssTextDescriptor);
          }
        });

        nativeCssStyleDeclaration.prototype.setProperty = function setPropertyWithAttribution(
          this: CSSStyleDeclaration,
          property: string,
          value: string | null,
          priority?: string
        ): void {
          const target = observedScope.findStyleDeclarationTarget(this);
          const ownerRule = target ? null : findStylesheetRuleOwner(this);
          const oldValue = this.getPropertyValue(property);
          const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

          nativeSetProperty.call(this, property, value, priority);

          const activeActivationToken = getActiveActivationToken();
          if (target && activeActivationToken) {
            const attribution = getCurrentStyleAttribution();
            const newValue = this.getPropertyValue(property);
            if (oldValue === newValue) {
              return;
            }

            markInlineStyleMutationSkip(target);
            emitStyleChanges(activeActivationToken, [
              {
                timestamp: Date.now(),
                targetNodeKey: nodeRegistry.getNodeId(target),
                rootEventId:
                  attribution?.activationToken === activeActivationToken
                    ? attribution.rootEventId
                    : undefined,
                contextId:
                  attribution?.activationToken === activeActivationToken
                    ? attribution.contextId
                    : undefined,
                source: 'cssom-set-property',
                property,
                oldValue,
                newValue,
              },
            ]);
            const afterSample = sampleTrackedComputedStyle(target);
            emitComputedStyleDiffs(
              activeActivationToken,
              createComputedStyleDiffDrafts(target, 'cssom-set-property', beforeSample, afterSample)
            );
            return;
          }

          if (!ownerRule || !activeActivationToken) {
            return;
          }

          const newValue = this.getPropertyValue(property);
          if (oldValue === newValue) {
            return;
          }

          const draft = createStylesheetRuleChangeDraft({
            source: 'rule-style-set-property',
            selectorText: getStylesheetRuleSelectorText(ownerRule, getStylesheetRuleText(ownerRule)),
            ruleIndex: getStylesheetRuleIndex(ownerRule),
            property,
            oldValue,
            newValue,
          });

          if (draft) {
            emitStylesheetRuleChanges(activeActivationToken, [draft]);
          }
        };

        nativeCssStyleDeclaration.prototype.removeProperty = function removePropertyWithAttribution(
          this: CSSStyleDeclaration,
          property: string
        ): string {
          const target = observedScope.findStyleDeclarationTarget(this);
          const ownerRule = target ? null : findStylesheetRuleOwner(this);
          const oldValue = this.getPropertyValue(property);
          const beforeSample = target ? sampleTrackedComputedStyle(target) : null;
          const removedValue = nativeRemoveProperty.call(this, property);

          const activeActivationToken = getActiveActivationToken();
          if (target && activeActivationToken) {
            const attribution = getCurrentStyleAttribution();
            const newValue = this.getPropertyValue(property);
            if (oldValue === newValue) {
              return removedValue;
            }

            markInlineStyleMutationSkip(target);
            emitStyleChanges(activeActivationToken, [
              {
                timestamp: Date.now(),
                targetNodeKey: nodeRegistry.getNodeId(target),
                rootEventId:
                  attribution?.activationToken === activeActivationToken
                    ? attribution.rootEventId
                    : undefined,
                contextId:
                  attribution?.activationToken === activeActivationToken
                    ? attribution.contextId
                    : undefined,
                source: 'cssom-remove-property',
                property,
                oldValue,
                newValue,
              },
            ]);
            const afterSample = sampleTrackedComputedStyle(target);
            emitComputedStyleDiffs(
              activeActivationToken,
              createComputedStyleDiffDrafts(
                target,
                'cssom-remove-property',
                beforeSample,
                afterSample
              )
            );
            return removedValue;
          }

          if (ownerRule && activeActivationToken) {
            const newValue = this.getPropertyValue(property);
            if (oldValue !== newValue) {
              const draft = createStylesheetRuleChangeDraft({
                source: 'rule-style-remove-property',
                selectorText: getStylesheetRuleSelectorText(ownerRule, getStylesheetRuleText(ownerRule)),
                ruleIndex: getStylesheetRuleIndex(ownerRule),
                property,
                oldValue,
                newValue,
              });

              if (draft) {
                emitStylesheetRuleChanges(activeActivationToken, [draft]);
              }
            }
          }

          return removedValue;
        };

        if (nativeGetCssText && nativeSetCssText) {
          Object.defineProperty(nativeCssStyleDeclaration.prototype, 'cssText', {
            configurable: true,
            enumerable: cssTextDescriptor?.enumerable ?? false,
            get: nativeGetCssText,
            set: function setCssTextWithAttribution(this: CSSStyleDeclaration, value: string): void {
              const target = observedScope.findStyleDeclarationTarget(this);
              const oldValue = nativeGetCssText.call(this);
              const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

              nativeSetCssText.call(this, value);

              const activeActivationToken = getActiveActivationToken();
              if (!target || !activeActivationToken) {
                return;
              }

              const newValue = nativeGetCssText.call(this);
              if (oldValue === newValue) {
                return;
              }

              const attribution = getCurrentStyleAttribution();
              markInlineStyleMutationSkip(target);
              emitStyleChanges(activeActivationToken, [
                {
                  timestamp: Date.now(),
                  targetNodeKey: nodeRegistry.getNodeId(target),
                  rootEventId:
                    attribution?.activationToken === activeActivationToken
                      ? attribution.rootEventId
                      : undefined,
                  contextId:
                    attribution?.activationToken === activeActivationToken
                      ? attribution.contextId
                      : undefined,
                  source: 'style-attribute',
                  property: 'style',
                  oldValue,
                  newValue,
                },
              ]);
              const afterSample = sampleTrackedComputedStyle(target);
              emitComputedStyleDiffs(
                activeActivationToken,
                createComputedStyleDiffDrafts(target, 'style-attribute', beforeSample, afterSample)
              );
            },
          });
        }
      }

      if (nativeCssStyleSheet) {
        const nativeInsertRule = nativeCssStyleSheet.prototype.insertRule;
        const nativeDeleteRule = nativeCssStyleSheet.prototype.deleteRule;

        restoreCallbacks.push(() => {
          nativeCssStyleSheet.prototype.insertRule = nativeInsertRule;
          nativeCssStyleSheet.prototype.deleteRule = nativeDeleteRule;
        });

        nativeCssStyleSheet.prototype.insertRule = function insertRuleWithAttribution(
          this: CSSStyleSheet,
          rule: string,
          index?: number
        ): number {
          const ruleIndex = nativeInsertRule.call(this, rule, index);
          const activeActivationToken = getActiveActivationToken();
          if (!activeActivationToken) {
            return ruleIndex;
          }

          const insertedRule = this.cssRules[ruleIndex] ?? null;
          const draft = createStylesheetRuleChangeDraft({
            source: 'insert-rule',
            selectorText: getStylesheetRuleSelectorText(insertedRule, rule),
            ruleIndex,
            oldValue: '',
            newValue: getStylesheetRuleText(insertedRule, rule),
          });

          if (draft) {
            emitStylesheetRuleChanges(activeActivationToken, [draft]);
          }

          return ruleIndex;
        };

        nativeCssStyleSheet.prototype.deleteRule = function deleteRuleWithAttribution(
          this: CSSStyleSheet,
          index: number
        ): void {
          const deletedRule = this.cssRules[index] ?? null;
          const draft = createStylesheetRuleChangeDraft({
            source: 'delete-rule',
            selectorText: getStylesheetRuleSelectorText(deletedRule, getStylesheetRuleText(deletedRule)),
            ruleIndex: index,
            oldValue: getStylesheetRuleText(deletedRule),
            newValue: '',
          });

          nativeDeleteRule.call(this, index);

          const activeActivationToken = getActiveActivationToken();
          if (draft && activeActivationToken) {
            emitStylesheetRuleChanges(activeActivationToken, [draft]);
          }
        };
      }

      if (nativeElement) {
        const nativeSetAttribute = nativeElement.prototype.setAttribute;
        const nativeRemoveAttribute = nativeElement.prototype.removeAttribute;

        restoreCallbacks.push(() => {
          nativeElement.prototype.setAttribute = nativeSetAttribute;
          nativeElement.prototype.removeAttribute = nativeRemoveAttribute;
        });

        nativeElement.prototype.setAttribute = function setAttributeWithComputedDiff(
          this: Element,
          name: string,
          value: string
        ): void {
          const shouldSample = name === 'style' || name === 'class';
          const beforeSample = shouldSample ? sampleTrackedComputedStyle(this) : null;

          nativeSetAttribute.call(this, name, value);

          const activeActivationToken = getActiveActivationToken();
          if (!shouldSample || !beforeSample || !activeActivationToken) {
            return;
          }

          const afterSample = sampleTrackedComputedStyle(this);
          emitComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(
              this,
              name === 'style' ? 'style-attribute' : 'class-change',
              beforeSample,
              afterSample
            )
          );
        };

        nativeElement.prototype.removeAttribute = function removeAttributeWithComputedDiff(
          this: Element,
          name: string
        ): void {
          const shouldSample = name === 'style' || name === 'class';
          const beforeSample = shouldSample ? sampleTrackedComputedStyle(this) : null;

          nativeRemoveAttribute.call(this, name);

          const activeActivationToken = getActiveActivationToken();
          if (!shouldSample || !beforeSample || !activeActivationToken) {
            return;
          }

          const afterSample = sampleTrackedComputedStyle(this);
          emitComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(
              this,
              name === 'style' ? 'style-attribute' : 'class-change',
              beforeSample,
              afterSample
            )
          );
        };
      }

      const resolveClassNameSetterPrototype = (sample: Element): object | null => {
        let prototype = Object.getPrototypeOf(sample);

        while (prototype) {
          const descriptor = Object.getOwnPropertyDescriptor(prototype, 'className');
          if (descriptor?.get && descriptor.set) {
            return prototype;
          }

          prototype = Object.getPrototypeOf(prototype);
        }

        return null;
      };

      const classNameSetterPrototypes = Array.from(
        new Set(
          [
            resolveClassNameSetterPrototype(targetWindow.document.createElement('div')),
            typeof targetWindow.document.createElementNS === 'function'
              ? resolveClassNameSetterPrototype(
                  targetWindow.document.createElementNS('http://www.w3.org/2000/svg', 'g')
                )
              : null,
          ].filter((prototype): prototype is object => Boolean(prototype))
        )
      );

      classNameSetterPrototypes.forEach((prototype) => {
        const classNameDescriptor = Object.getOwnPropertyDescriptor(prototype, 'className');
        if (!classNameDescriptor?.set || !classNameDescriptor.get) {
          return;
        }

        restoreCallbacks.push(() => {
          Object.defineProperty(prototype, 'className', classNameDescriptor);
        });

        Object.defineProperty(prototype, 'className', {
          configurable: true,
          enumerable: classNameDescriptor.enumerable ?? true,
          get: classNameDescriptor.get,
          set(this: Element, value: string): void {
            const target = this instanceof Element ? this : null;
            const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

            classNameDescriptor.set!.call(this, value);

            const activeActivationToken = getActiveActivationToken();
            if (!target || !beforeSample || !activeActivationToken) {
              return;
            }

            const afterSample = sampleTrackedComputedStyle(target);
            emitComputedStyleDiffs(
              activeActivationToken,
              createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
            );
          },
        });
      });

      if (nativeDomTokenList) {
        const nativeAdd = nativeDomTokenList.prototype.add;
        const nativeRemove = nativeDomTokenList.prototype.remove;
        const nativeToggle = nativeDomTokenList.prototype.toggle;
        const nativeReplace = nativeDomTokenList.prototype.replace;

        restoreCallbacks.push(() => {
          nativeDomTokenList.prototype.add = nativeAdd;
          nativeDomTokenList.prototype.remove = nativeRemove;
          nativeDomTokenList.prototype.toggle = nativeToggle;
          nativeDomTokenList.prototype.replace = nativeReplace;
        });

        nativeDomTokenList.prototype.add = function addWithComputedDiff(
          this: DOMTokenList,
          ...tokens: string[]
        ): void {
          const target = observedScope.findClassListTarget(this);
          const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

          nativeAdd.call(this, ...tokens);

          const activeActivationToken = getActiveActivationToken();
          if (!target || !beforeSample || !activeActivationToken) {
            return;
          }

          const afterSample = sampleTrackedComputedStyle(target);
          emitComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
          );
        };

        nativeDomTokenList.prototype.remove = function removeWithComputedDiff(
          this: DOMTokenList,
          ...tokens: string[]
        ): void {
          const target = observedScope.findClassListTarget(this);
          const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

          nativeRemove.call(this, ...tokens);

          const activeActivationToken = getActiveActivationToken();
          if (!target || !beforeSample || !activeActivationToken) {
            return;
          }

          const afterSample = sampleTrackedComputedStyle(target);
          emitComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
          );
        };

        nativeDomTokenList.prototype.toggle = function toggleWithComputedDiff(
          this: DOMTokenList,
          token: string,
          force?: boolean
        ): boolean {
          const target = observedScope.findClassListTarget(this);
          const beforeSample = target ? sampleTrackedComputedStyle(target) : null;
          const result = nativeToggle.call(this, token, force);

          const activeActivationToken = getActiveActivationToken();
          if (!target || !beforeSample || !activeActivationToken) {
            return result;
          }

          const afterSample = sampleTrackedComputedStyle(target);
          emitComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
          );

          return result;
        };

        nativeDomTokenList.prototype.replace = function replaceWithComputedDiff(
          this: DOMTokenList,
          token: string,
          newToken: string
        ): boolean {
          const target = observedScope.findClassListTarget(this);
          const beforeSample = target ? sampleTrackedComputedStyle(target) : null;
          const result = nativeReplace.call(this, token, newToken);

          const activeActivationToken = getActiveActivationToken();
          if (!target || !beforeSample || !activeActivationToken) {
            return result;
          }

          const afterSample = sampleTrackedComputedStyle(target);
          emitComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
          );

          return result;
        };
      }

      restorePatchedDomApis = (): void => {
        for (let index = restoreCallbacks.length - 1; index >= 0; index -= 1) {
          restoreCallbacks[index]?.();
        }
      };
    },

    installMutationObserver(root: Element, shadowRoots: ShadowRoot[]): void {
      activeMutationObserver?.disconnect();

      const observer = new MutationObserver((records) => {
        const activeActivationToken = getActiveActivationToken();
        if (!activeActivationToken) {
          return;
        }

        const mutationEntries = records
          .map((record) => toMutationDraft(record))
          .filter(
            (
              draft
            ): draft is {
              flowActivationToken: string | null;
              mutation: MutationDraft;
            } => draft !== null
          );
        const styleChanges = records.flatMap((record) => toStyleChangeDrafts(record));

        onMutations?.(mutationEntries);
        emitter.emitMutations(
          activeActivationToken,
          mutationEntries.map((entry) => entry.mutation)
        );
        emitStyleChanges(activeActivationToken, styleChanges);
        pendingInlineStyleMutationSkips.clear();
      });

      observer.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
        attributeOldValue: true,
        characterDataOldValue: true,
      });

      shadowRoots.forEach((shadowRoot) => {
        observer.observe(shadowRoot, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
          attributeOldValue: true,
          characterDataOldValue: true,
        });
      });

      activeMutationObserver = observer;
    },

    stopMutationObserver(): void {
      activeMutationObserver?.disconnect();
      activeMutationObserver = null;
    },

    uninstall(): void {
      activeMutationObserver?.disconnect();
      activeMutationObserver = null;
      detachedStylesheetBackings.forEach(({ backingStyle, originalSheetDescriptor }, node) => {
        backingStyle.remove();
        if (originalSheetDescriptor) {
          Object.defineProperty(node, 'sheet', originalSheetDescriptor);
        } else {
          const styleNode = node as { sheet?: CSSStyleSheet | null };
          delete styleNode.sheet;
        }
      });
      detachedStylesheetBackings.clear();
      restorePatchedDomApis?.();
      restorePatchedDomApis = null;
    },
  };
}
