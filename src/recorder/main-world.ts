import type {
  ComputedStyleDiffDraft,
  ExecutionContextDraft,
  MutationDraft,
  ObservedRootDraft,
  RootEventDraft,
  StyleChangeDraft,
  StylesheetRuleChangeDraft,
} from '@/shared/types';
export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT } from '@/shared/recorder-protocol';

type AsyncContextKind = Exclude<ExecutionContextDraft['kind'], 'event-sync'>;
type MutationAttributionState = {
  activationToken: string;
  rootEventId: string;
  contextId: string;
};

function countNodes(root: Node): number {
  let count = 1;
  root.childNodes.forEach((child) => {
    if (child instanceof Element && child.shadowRoot) {
      count += countNodes(child.shadowRoot);
    }

    if (child.hasChildNodes()) {
      count += countNodes(child);
    }
  });

  return count;
}

function formatElementLabel(element: Element): string {
  let label = element.tagName.toLowerCase();
  if (element.id) {
    label += `#${element.id}`;
  }

  return label;
}

export function collectObservedRoots(root: Element): ObservedRootDraft[] {
  const observedRoots: ObservedRootDraft[] = [
    {
      kind: 'selected-root',
      label: formatElementLabel(root),
      nodeCount: countNodes(root),
      rootNodeKey: 'selected-root',
    },
  ];

  const queue: Element[] = [root];
  let shadowRootIndex = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current.shadowRoot) {
      shadowRootIndex += 1;
      // Only open shadow roots are observable here.
      observedRoots.push({
        kind: 'shadow-root',
        label: `${current.tagName.toLowerCase()}#shadow-root(open)`,
        nodeCount: countNodes(current.shadowRoot),
        rootNodeKey: `shadow-root-${shadowRootIndex}`,
        hostNodeKey: `shadow-host-${shadowRootIndex}`,
      });

      Array.from(current.shadowRoot.children).forEach((element) => {
        queue.push(element);
      });
    }

    Array.from(current.children).forEach((element) => {
      queue.push(element);
    });
  }

  return observedRoots;
}

export function installMainWorldRecorder(targetWindow: Window = window): void {
  const mainWorldMessageSource = 'sharingan:main-world';
  const rootCaptureActivateEvent = 'sharingan:activate-root-capture';
  const activationTokenAttribute = 'data-sharingan-activation-token';
  const rootEventTypes = [
    'click',
    'input',
    'change',
    'keydown',
    'keyup',
    'submit',
    'focusin',
    'focusout',
  ] as const;
  const schedulerHost = globalThis as typeof globalThis & {
    setTimeout: Window['setTimeout'];
    queueMicrotask?: Window['queueMicrotask'];
    requestAnimationFrame?: Window['requestAnimationFrame'];
  };
  const nativeSetTimeout = schedulerHost.setTimeout.bind(schedulerHost);
  const nativeMessagePort =
    typeof globalThis.MessagePort === 'function' ? globalThis.MessagePort : null;
  const nativeCssStyleDeclaration =
    typeof globalThis.CSSStyleDeclaration === 'function' ? globalThis.CSSStyleDeclaration : null;
  const nativeCssStyleSheet =
    typeof globalThis.CSSStyleSheet === 'function'
      ? globalThis.CSSStyleSheet
      : document.defaultView?.CSSStyleSheet ?? null;
  const nativeElement = typeof globalThis.Element === 'function' ? globalThis.Element : null;
  const nativeDomTokenList =
    typeof globalThis.DOMTokenList === 'function' ? globalThis.DOMTokenList : null;
  const nativeRequestAnimationFrame =
    typeof schedulerHost.requestAnimationFrame === 'function'
      ? schedulerHost.requestAnimationFrame.bind(schedulerHost)
      : null;
  const nativePromiseThen = Promise.prototype.then;
  const nativePromiseCatch = Promise.prototype.catch;
  const nativePromiseFinally = Promise.prototype.finally;
  const nativeQueueMicrotask: Window['queueMicrotask'] =
    typeof schedulerHost.queueMicrotask === 'function'
      ? schedulerHost.queueMicrotask.bind(schedulerHost)
      : (callback: VoidFunction): void => {
          nativePromiseThen.call(Promise.resolve(), callback);
        };

  const formatNodeLabelInPage = (node: Node): string => {
    if (node instanceof Element) {
      let label = node.tagName.toLowerCase();
      if (node.id) {
        label += `#${node.id}`;
      }
      return label;
    }

    if (node instanceof ShadowRoot) {
      return `${node.host.tagName.toLowerCase()}#shadow-root(open)`;
    }

    if (node.nodeType === Node.DOCUMENT_NODE) {
      return 'document';
    }

    if (node.nodeType === Node.TEXT_NODE) {
      return '#text';
    }

    return 'node';
  };

  const recorderWindow = targetWindow as Window & {
    __SHARINGAN_MAIN_WORLD_RECORDER__?: {
      installed: boolean;
      document?: Document;
    };
  };

  const existingRecorder = recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__;
  if (existingRecorder?.installed && existingRecorder.document === targetWindow.document) {
    return;
  }

  // Keep repeated injections idempotent.
  recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__ = {
    installed: true,
    document: targetWindow.document,
  };

  const nodeIds = new WeakMap<Node, string>();
  let nodeIdIndex = 0;
  let rootEventIndex = 0;
  let contextIndex = 0;
  let activeRoot: Element | null = null;
  let activeActivationToken: string | null = null;
  let activeContextActivationToken: string | null = null;
  let activeRootEventId: string | null = null;
  let activeContextId: string | null = null;
  let activeContextKind: ExecutionContextDraft['kind'] | null = null;
  let retainedMutationAttribution: MutationAttributionState | null = null;
  let activeMutationObserver: MutationObserver | null = null;
  let schedulerInstalled = false;
  const observedShadowRoots = new Set<ShadowRoot>();
  const installedShadowRootListeners = new WeakSet<ShadowRoot>();
  const detachedStylesheetBackings = new WeakMap<HTMLStyleElement, HTMLStyleElement>();
  let rootEventListenersInstalled = false;
  const handledEvents = new WeakSet<Event>();

  const schedulerTarget =
    typeof targetWindow.setTimeout === 'function' && typeof targetWindow.queueMicrotask === 'function'
      ? (targetWindow as Window & typeof globalThis)
      : schedulerHost;

  const getNextContextId = (): string => {
    contextIndex += 1;
    return `context-${contextIndex}`;
  };

  const emitRecorderContexts = (activationToken: string, contexts: ExecutionContextDraft[]): void => {
    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_CONTEXTS',
        payload: {
          activationToken,
          contexts,
        },
      },
      '*'
    );
  };

  const runWithContext = <Args extends unknown[], ReturnValue>(
    state: { activationToken: string; rootEventId: string; parentContextId: string },
    kind: ExecutionContextDraft['kind'],
    contextId: string,
    callback: (...args: Args) => ReturnValue,
    thisValue: unknown,
    args: Args,
    scheduledAt?: number
  ): ReturnValue => {
    const context: ExecutionContextDraft = {
      contextId,
      rootEventId: state.rootEventId,
      parentContextId: state.parentContextId,
      kind,
      scheduledAt,
      startedAt: Date.now(),
    };

    emitRecorderContexts(state.activationToken, [context]);

    const previousRootEventId = activeRootEventId;
    const previousContextId = activeContextId;
    const previousActivationToken = activeContextActivationToken;
    const previousContextKind = activeContextKind;
    const shouldRetainAttribution =
      !previousActivationToken && !previousRootEventId && !previousContextId;
    activeContextActivationToken = state.activationToken;
    activeRootEventId = state.rootEventId;
    activeContextId = contextId;
    activeContextKind = kind;

    try {
      // Keep the current async callback active for mutation attribution only.
      return callback.apply(thisValue, args);
    } finally {
      nativeQueueMicrotask(() => {
        if (activeRootEventId === state.rootEventId && activeContextId === contextId) {
          if (shouldRetainAttribution) {
            retainMutationAttribution({
              activationToken: state.activationToken,
              rootEventId: state.rootEventId,
              contextId,
            });
          }
          activeContextActivationToken = previousActivationToken;
          activeRootEventId = previousRootEventId;
          activeContextId = previousContextId;
          activeContextKind = previousContextKind;
        }
      });
    }
  };

  const emitRecorderMutations = (activationToken: string, mutations: MutationDraft[]): void => {
    if (mutations.length === 0) {
      return;
    }

    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_MUTATIONS',
        payload: {
          activationToken,
          mutations,
        },
      },
      '*'
    );
  };

  const emitRecorderStyleChanges = (
    activationToken: string,
    styleChanges: StyleChangeDraft[]
  ): void => {
    if (styleChanges.length === 0) {
      return;
    }

    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_STYLE_CHANGES',
        payload: {
          activationToken,
          styleChanges,
        },
      },
      '*'
    );
  };

  const emitRecorderComputedStyleDiffs = (
    activationToken: string,
    diffs: ComputedStyleDiffDraft[]
  ): void => {
    if (diffs.length === 0) {
      return;
    }

    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_COMPUTED_STYLE_DIFFS',
        payload: {
          activationToken,
          diffs,
        },
      },
      '*'
    );
  };

  const emitRecorderStylesheetRuleChanges = (
    activationToken: string,
    stylesheetRuleChanges: StylesheetRuleChangeDraft[]
  ): void => {
    if (stylesheetRuleChanges.length === 0) {
      return;
    }

    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_STYLESHEET_RULE_CHANGES',
        payload: {
          activationToken,
          stylesheetRuleChanges,
        },
      },
      '*'
    );
  };

  const retainMutationAttribution = (state: MutationAttributionState): void => {
    const retainedState = { ...state };
    retainedMutationAttribution = retainedState;

    nativeSetTimeout(() => {
      if (retainedMutationAttribution === retainedState) {
        retainedMutationAttribution = null;
      }
    }, 0);
  };

  const getCurrentMutationAttribution = (): MutationAttributionState | null => {
    if (activeContextActivationToken && activeRootEventId && activeContextId) {
      return {
        activationToken: activeContextActivationToken,
        rootEventId: activeRootEventId,
        contextId: activeContextId,
      };
    }

    return retainedMutationAttribution;
  };

  const getCurrentStyleAttribution = (): MutationAttributionState | null => {
    return getCurrentMutationAttribution();
  };

  const trackedComputedStyleProperties = [
    'display',
    'visibility',
    'opacity',
    'color',
    'background-color',
    'width',
    'height',
    'transform',
  ] as const;

  const getActiveScheduleState = (): { activationToken: string; rootEventId: string; parentContextId: string } | null => {
    if (
      !activeContextActivationToken ||
      !activeRootEventId ||
      !activeContextId ||
      activeContextKind !== 'event-sync'
    ) {
      return null;
    }

    return {
      activationToken: activeContextActivationToken,
      rootEventId: activeRootEventId,
      parentContextId: activeContextId,
    };
  };

  const wrapScheduledCallback = <Args extends unknown[], ReturnValue>(
    callback: (...args: Args) => ReturnValue,
    kind: AsyncContextKind,
    state: { activationToken: string; rootEventId: string; parentContextId: string }
  ): ((...args: Args) => ReturnValue) => {
    const contextId = getNextContextId();
    const scheduledAt = Date.now();

    return function wrappedCallback(this: unknown, ...args: Args): ReturnValue {
      return runWithContext(state, kind, contextId, callback, this, args, scheduledAt);
    };
  };

  const installSchedulerWrappers = (): void => {
    if (schedulerInstalled) {
      return;
    }

    schedulerInstalled = true;

    schedulerTarget.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]): number => {
      const state = getActiveScheduleState();
      if (!state || typeof handler !== 'function') {
        return nativeSetTimeout(handler, timeout, ...args);
      }

      const wrappedHandler = wrapScheduledCallback(handler as (...callbackArgs: unknown[]) => unknown, 'timeout', state);
      return nativeSetTimeout(wrappedHandler as TimerHandler, timeout, ...args);
    }) as Window['setTimeout'];

    schedulerTarget.queueMicrotask = ((callback: VoidFunction): void => {
      const state = getActiveScheduleState();
      if (!state) {
        nativeQueueMicrotask(callback);
        return;
      }

      const wrappedCallback = wrapScheduledCallback(callback as () => void, 'microtask', state);
      nativeQueueMicrotask(wrappedCallback as VoidFunction);
    }) as Window['queueMicrotask'];

    if (nativeRequestAnimationFrame) {
      schedulerTarget.requestAnimationFrame = ((callback: FrameRequestCallback): number => {
        const state = getActiveScheduleState();
        if (!state) {
          return nativeRequestAnimationFrame(callback);
        }

        const wrappedCallback = wrapScheduledCallback(
          callback as (timestamp: DOMHighResTimeStamp) => void,
          'raf',
          state
        );
        return nativeRequestAnimationFrame(wrappedCallback as FrameRequestCallback);
      }) as Window['requestAnimationFrame'];
    }

    Promise.prototype.then = (function <
      TResult1 = unknown,
      TResult2 = never
    >(
      this: Promise<unknown>,
      onFulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
      onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ): Promise<TResult1 | TResult2> {
      const state = getActiveScheduleState();
      if (!state) {
        return nativePromiseThen.call(this, onFulfilled, onRejected) as Promise<TResult1 | TResult2>;
      }

      const wrappedFulfilled =
        typeof onFulfilled === 'function'
          ? (wrapScheduledCallback(
              onFulfilled as (value: unknown) => TResult1 | PromiseLike<TResult1>,
              'promise-then',
              state
            ) as typeof onFulfilled)
          : onFulfilled;
      const wrappedRejected =
        typeof onRejected === 'function'
          ? (wrapScheduledCallback(
              onRejected as (reason: unknown) => TResult2 | PromiseLike<TResult2>,
              'promise-catch',
              state
            ) as typeof onRejected)
          : onRejected;

      return nativePromiseThen.call(this, wrappedFulfilled, wrappedRejected) as Promise<
        TResult1 | TResult2
      >;
    }) as typeof Promise.prototype.then;

    Promise.prototype.catch = (function <TResult = never>(
      this: Promise<unknown>,
      onRejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null
    ): Promise<unknown | TResult> {
      const state = getActiveScheduleState();
      if (!state) {
        return nativePromiseCatch.call(this, onRejected);
      }

      const wrappedRejected =
        typeof onRejected === 'function'
          ? (wrapScheduledCallback(
              onRejected as (reason: unknown) => TResult | PromiseLike<TResult>,
              'promise-catch',
              state
            ) as typeof onRejected)
          : onRejected;

      return nativePromiseCatch.call(this, wrappedRejected);
    }) as typeof Promise.prototype.catch;

    Promise.prototype.finally = (function (
      this: Promise<unknown>,
      onFinally?: (() => void) | null
    ): Promise<unknown> {
      const state = getActiveScheduleState();
      if (!state) {
        return nativePromiseFinally.call(this, onFinally);
      }

      const wrappedFinally =
        typeof onFinally === 'function'
          ? (wrapScheduledCallback(onFinally as () => void, 'promise-finally', state) as typeof onFinally)
          : onFinally;

      return nativePromiseFinally.call(this, wrappedFinally);
    }) as typeof Promise.prototype.finally;

    if (nativeMessagePort) {
      const nativePortPostMessage = nativeMessagePort.prototype.postMessage;

      nativeMessagePort.prototype.postMessage = function postMessageWithAttribution(
        this: MessagePort,
        message: unknown,
        options?: StructuredSerializeOptions | Transferable[]
      ): void {
        const state = getActiveScheduleState();
        if (state) {
          const contextId = getNextContextId();
          const timestamp = Date.now();

          emitRecorderContexts(state.activationToken, [
            {
              contextId,
              rootEventId: state.rootEventId,
              parentContextId: state.parentContextId,
              kind: 'message-channel',
              scheduledAt: timestamp,
              startedAt: timestamp,
            },
          ]);

          retainMutationAttribution({
            activationToken: state.activationToken,
            rootEventId: state.rootEventId,
            contextId,
          });
        }

        (nativePortPostMessage as (message: unknown, options?: unknown) => void).call(
          this,
          message,
          options
        );
      };
    }

    if (nativeCssStyleDeclaration) {
      const nativeSetProperty = nativeCssStyleDeclaration.prototype.setProperty;
      const nativeRemoveProperty = nativeCssStyleDeclaration.prototype.removeProperty;

      nativeCssStyleDeclaration.prototype.setProperty = function setPropertyWithAttribution(
        this: CSSStyleDeclaration,
        property: string,
        value: string | null,
        priority?: string
      ): void {
        const target = findStyleDeclarationTarget(this);
        const ownerRule = target ? null : findStylesheetRuleOwner(this);
        const oldValue = this.getPropertyValue(property);
        const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

        nativeSetProperty.call(this, property, value, priority);

        if (target && activeActivationToken) {
          const attribution = getCurrentStyleAttribution();
          emitRecorderStyleChanges(activeActivationToken, [
            {
              timestamp: Date.now(),
              targetNodeKey: getNodeId(target),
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
              newValue: this.getPropertyValue(property),
            },
          ]);
          const afterSample = sampleTrackedComputedStyle(target);
          emitRecorderComputedStyleDiffs(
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
          emitRecorderStylesheetRuleChanges(activeActivationToken, [draft]);
        }
      };

      nativeCssStyleDeclaration.prototype.removeProperty = function removePropertyWithAttribution(
        this: CSSStyleDeclaration,
        property: string
      ): string {
        const target = findStyleDeclarationTarget(this);
        const ownerRule = target ? null : findStylesheetRuleOwner(this);
        const oldValue = this.getPropertyValue(property);
        const beforeSample = target ? sampleTrackedComputedStyle(target) : null;
        const removedValue = nativeRemoveProperty.call(this, property);

        if (target && activeActivationToken) {
          const attribution = getCurrentStyleAttribution();
          emitRecorderStyleChanges(activeActivationToken, [
            {
              timestamp: Date.now(),
              targetNodeKey: getNodeId(target),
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
              newValue: this.getPropertyValue(property),
            },
          ]);
          const afterSample = sampleTrackedComputedStyle(target);
          emitRecorderComputedStyleDiffs(
            activeActivationToken,
            createComputedStyleDiffDrafts(target, 'cssom-remove-property', beforeSample, afterSample)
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
              emitRecorderStylesheetRuleChanges(activeActivationToken, [draft]);
            }
          }
        }

        return removedValue;
      };
    }

    if (nativeCssStyleSheet) {
      const nativeInsertRule = nativeCssStyleSheet.prototype.insertRule;
      const nativeDeleteRule = nativeCssStyleSheet.prototype.deleteRule;

      nativeCssStyleSheet.prototype.insertRule = function insertRuleWithAttribution(
        this: CSSStyleSheet,
        rule: string,
        index?: number
      ): number {
        const ruleIndex = nativeInsertRule.call(this, rule, index);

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
          emitRecorderStylesheetRuleChanges(activeActivationToken, [draft]);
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

        if (draft && activeActivationToken) {
          emitRecorderStylesheetRuleChanges(activeActivationToken, [draft]);
        }
      };
    }

    if (nativeElement) {
      const nativeSetAttribute = nativeElement.prototype.setAttribute;
      const nativeRemoveAttribute = nativeElement.prototype.removeAttribute;

      nativeElement.prototype.setAttribute = function setAttributeWithComputedDiff(
        this: Element,
        name: string,
        value: string
      ): void {
        const shouldSample = name === 'style' || name === 'class';
        const beforeSample = shouldSample ? sampleTrackedComputedStyle(this) : null;

        nativeSetAttribute.call(this, name, value);

        if (!shouldSample || !beforeSample || !activeActivationToken) {
          return;
        }

        const afterSample = sampleTrackedComputedStyle(this);
        emitRecorderComputedStyleDiffs(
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

        if (!shouldSample || !beforeSample || !activeActivationToken) {
          return;
        }

        const afterSample = sampleTrackedComputedStyle(this);
        emitRecorderComputedStyleDiffs(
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

    if (nativeDomTokenList) {
      const nativeAdd = nativeDomTokenList.prototype.add;
      const nativeRemove = nativeDomTokenList.prototype.remove;
      const nativeToggle = nativeDomTokenList.prototype.toggle;
      const nativeReplace = nativeDomTokenList.prototype.replace;

      nativeDomTokenList.prototype.add = function addWithComputedDiff(
        this: DOMTokenList,
        ...tokens: string[]
      ): void {
        const target = findClassListTarget(this);
        const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

        nativeAdd.call(this, ...tokens);

        if (!target || !beforeSample || !activeActivationToken) {
          return;
        }

        const afterSample = sampleTrackedComputedStyle(target);
        emitRecorderComputedStyleDiffs(
          activeActivationToken,
          createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
        );
      };

      nativeDomTokenList.prototype.remove = function removeWithComputedDiff(
        this: DOMTokenList,
        ...tokens: string[]
      ): void {
        const target = findClassListTarget(this);
        const beforeSample = target ? sampleTrackedComputedStyle(target) : null;

        nativeRemove.call(this, ...tokens);

        if (!target || !beforeSample || !activeActivationToken) {
          return;
        }

        const afterSample = sampleTrackedComputedStyle(target);
        emitRecorderComputedStyleDiffs(
          activeActivationToken,
          createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
        );
      };

      nativeDomTokenList.prototype.toggle = function toggleWithComputedDiff(
        this: DOMTokenList,
        token: string,
        force?: boolean
      ): boolean {
        const target = findClassListTarget(this);
        const beforeSample = target ? sampleTrackedComputedStyle(target) : null;
        const result = nativeToggle.call(this, token, force);

        if (!target || !beforeSample || !activeActivationToken) {
          return result;
        }

        const afterSample = sampleTrackedComputedStyle(target);
        emitRecorderComputedStyleDiffs(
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
        const target = findClassListTarget(this);
        const beforeSample = target ? sampleTrackedComputedStyle(target) : null;
        const result = nativeReplace.call(this, token, newToken);

        if (!target || !beforeSample || !activeActivationToken) {
          return result;
        }

        const afterSample = sampleTrackedComputedStyle(target);
        emitRecorderComputedStyleDiffs(
          activeActivationToken,
          createComputedStyleDiffDrafts(target, 'class-change', beforeSample, afterSample)
        );

        return result;
      };
    }
  };

  const hydrateDetachedStylesheets = (): void => {
    if (targetWindow.document === document || !document.head) {
      return;
    }

    // Bridge detached test documents to a live stylesheet host so CSSOM hooks still run.
    targetWindow.document.querySelectorAll('style').forEach((node) => {
      if (!(node instanceof HTMLStyleElement) || node.sheet || detachedStylesheetBackings.has(node)) {
        return;
      }

      const backingStyle = document.createElement('style');
      backingStyle.textContent = node.textContent;
      document.head.appendChild(backingStyle);
      detachedStylesheetBackings.set(node, backingStyle);

      Object.defineProperty(node, 'sheet', {
        configurable: true,
        get: () => backingStyle.sheet,
      });
    });
  };

  installSchedulerWrappers();
  hydrateDetachedStylesheets();

  const getNodeId = (node: Node): string => {
    const existing = nodeIds.get(node);
    if (existing) {
      return existing;
    }

    nodeIdIndex += 1;
    const next = `node-${nodeIdIndex}`;
    nodeIds.set(node, next);
    return next;
  };

  const collectOpenShadowRootsInPage = (root: Element): ShadowRoot[] => {
    const shadowRoots: ShadowRoot[] = [];
    const queue: Element[] = [root];

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) {
        continue;
      }

      if (current.shadowRoot) {
        shadowRoots.push(current.shadowRoot);
        Array.from(current.shadowRoot.children).forEach((element) => {
          queue.push(element);
        });
      }

      Array.from(current.children).forEach((element) => {
        queue.push(element);
      });
    }

    return shadowRoots;
  };

  const isEventInScope = (event: Event): boolean => {
    if (!activeRoot) {
      return false;
    }

    if (event.target instanceof Node && activeRoot.contains(event.target)) {
      return true;
    }

    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    for (const shadowRoot of observedShadowRoots) {
      if (path.includes(shadowRoot) || path.includes(shadowRoot.host)) {
        return true;
      }
    }

    return false;
  };

  const handleRootEvent = (event: Event): void => {
    if (!activeRoot || !activeActivationToken) {
      return;
    }

    if (handledEvents.has(event)) {
      return;
    }

    if (!isEventInScope(event)) {
      return;
    }

    if (!(event.target instanceof Node)) {
      return;
    }

    handledEvents.add(event);

    const timestamp = Date.now();
    rootEventIndex += 1;
    const eventId = `root-event-${rootEventIndex}`;
    const rootEvent: RootEventDraft = {
      eventId,
      type: event.type,
      timestamp,
      targetNodeKey: getNodeId(event.target),
      targetLabel: formatNodeLabelInPage(event.target),
    };
    const contextId = getNextContextId();
    const context: ExecutionContextDraft = {
      contextId,
      rootEventId: eventId,
      kind: 'event-sync',
      startedAt: timestamp,
    };

    targetWindow.postMessage(
          {
            source: mainWorldMessageSource,
            type: 'RECORDER_ROOT_EVENTS',
            payload: {
              activationToken: activeActivationToken,
          rootEvents: [rootEvent],
          contexts: [context],
        },
      },
      '*'
    );

    const previousRootEventId = activeRootEventId;
    const previousContextId = activeContextId;
    const previousActivationToken = activeContextActivationToken;
    const previousContextKind = activeContextKind;
    const shouldRetainAttribution =
      !previousActivationToken && !previousRootEventId && !previousContextId;
    const eventActivationToken = activeActivationToken;
    activeContextActivationToken = eventActivationToken;
    activeRootEventId = eventId;
    activeContextId = contextId;
    activeContextKind = 'event-sync';
    // Clear event-sync state after the current dispatch completes, even if propagation is stopped.
    nativeQueueMicrotask(() => {
      if (activeRootEventId === eventId && activeContextId === contextId) {
        if (shouldRetainAttribution) {
          retainMutationAttribution({
            activationToken: eventActivationToken,
            rootEventId: eventId,
            contextId,
          });
        }
        activeContextActivationToken = previousActivationToken;
        activeRootEventId = previousRootEventId;
        activeContextId = previousContextId;
        activeContextKind = previousContextKind;
      }
    });
  };

  const isNodeInObservedScope = (node: Node): boolean => {
    if (!activeRoot) {
      return false;
    }

    if (node instanceof ShadowRoot) {
      return observedShadowRoots.has(node);
    }

    if (activeRoot.contains(node)) {
      return true;
    }

    const root = node.getRootNode();
    return root instanceof ShadowRoot && observedShadowRoots.has(root);
  };

  const createStyleChangeDraft = (
    target: Element,
    source: StyleChangeDraft['source'],
    property: string,
    oldValue: string,
    newValue: string
  ): StyleChangeDraft | null => {
    if (!activeActivationToken || !isNodeInObservedScope(target)) {
      return null;
    }

    const attribution = getCurrentStyleAttribution();

    return {
      timestamp: Date.now(),
      targetNodeKey: getNodeId(target),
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
    return Boolean(
      rule &&
        typeof rule === 'object' &&
        'selectorText' in rule &&
        'style' in rule
    );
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
    if (!activeActivationToken) {
      return null;
    }

    const attribution = getCurrentStyleAttribution();

    return {
      timestamp: Date.now(),
      selectorText,
      ruleIndex,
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
    if (!beforeSample || !activeActivationToken || !isNodeInObservedScope(target)) {
      return [];
    }

    const attribution = getCurrentStyleAttribution();

    return trackedComputedStyleProperties
      .filter((property) => beforeSample[property] !== afterSample[property])
      .map((property) => ({
        timestamp: Date.now(),
        targetNodeKey: getNodeId(target),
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

  const collectObservedElements = (): Element[] => {
    if (!activeRoot) {
      return [];
    }

    const elements: Element[] = [];
    const queue: Array<Element | ShadowRoot> = [activeRoot, ...observedShadowRoots];

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) {
        continue;
      }

      if (current instanceof Element) {
        elements.push(current);
      }

      Array.from(current.children).forEach((child) => {
        queue.push(child);
        if (child.shadowRoot && observedShadowRoots.has(child.shadowRoot)) {
          queue.push(child.shadowRoot);
        }
      });
    }

    return elements;
  };

  const findStyleDeclarationTarget = (declaration: CSSStyleDeclaration): Element | null => {
    const candidates = collectObservedElements();

    for (const element of candidates) {
      const styleOwner = element as Element & { style?: CSSStyleDeclaration };
      if (styleOwner.style === declaration) {
        return element;
      }
    }

    return null;
  };

  const findClassListTarget = (tokenList: DOMTokenList): Element | null => {
    const candidates = collectObservedElements();

    for (const element of candidates) {
      if (element.classList === tokenList) {
        return element;
      }
    }

    return null;
  };

  const toMutationDraft = (record: MutationRecord): MutationDraft | null => {
    if (!activeRoot || !activeActivationToken || !isNodeInObservedScope(record.target)) {
      return null;
    }

    if (record.type === 'attributes' && record.attributeName === activationTokenAttribute) {
      return null;
    }

    const attribution = getCurrentMutationAttribution();

    const draft: MutationDraft = {
      type: record.type,
      timestamp: Date.now(),
      targetNodeKey: getNodeId(record.target),
      rootEventId:
        attribution?.activationToken === activeActivationToken ? attribution.rootEventId : undefined,
      contextId:
        attribution?.activationToken === activeActivationToken ? attribution.contextId : undefined,
    };

    if (record.type === 'childList') {
      draft.addedNodeKeys = Array.from(record.addedNodes).map((node) => getNodeId(node));
      draft.removedNodeKeys = Array.from(record.removedNodes).map((node) => getNodeId(node));
      return draft;
    }

    if (record.type === 'attributes') {
      draft.attributeName = record.attributeName ?? undefined;
      draft.oldValue = record.oldValue;
      draft.newValue =
        record.target instanceof Element && record.attributeName
          ? record.target.getAttribute(record.attributeName)
          : null;
      return draft;
    }

    draft.oldValue = record.oldValue;
    draft.newValue = record.target.nodeValue;
    return draft;
  };

  const toStyleChangeDrafts = (record: MutationRecord): StyleChangeDraft[] => {
    if (record.type !== 'attributes' || !(record.target instanceof Element) || !record.attributeName) {
      return [];
    }

    if (record.attributeName === activationTokenAttribute) {
      return [];
    }

    if (record.attributeName === 'style') {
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

  const installMutationObserver = (root: Element, shadowRoots: ShadowRoot[]): void => {
    activeMutationObserver?.disconnect();

    const observer = new MutationObserver((records) => {
      if (!activeActivationToken) {
        return;
      }

      const mutations = records
        .map((record) => toMutationDraft(record))
        .filter((draft): draft is MutationDraft => draft !== null);
      const styleChanges = records.flatMap((record) => toStyleChangeDrafts(record));

      emitRecorderMutations(activeActivationToken, mutations);
      emitRecorderStyleChanges(activeActivationToken, styleChanges);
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
  };

  const installRootEventListeners = (target: Document | ShadowRoot): void => {
    rootEventTypes.forEach((type) => {
      target.addEventListener(type, handleRootEvent, true);
    });
  };

  targetWindow.document.addEventListener(
    rootCaptureActivateEvent,
    (event) => {
      const countNodesInPage = (root: Node): number => {
        let count = 1;
        root.childNodes.forEach((child) => {
          if (child instanceof Element && child.shadowRoot) {
            count += countNodesInPage(child.shadowRoot);
          }

          if (child.hasChildNodes()) {
            count += countNodesInPage(child);
          }
        });

        return count;
      };

      const formatElementLabelInPage = (element: Element): string => {
        let label = element.tagName.toLowerCase();
        if (element.id) {
          label += `#${element.id}`;
        }

        return label;
      };

      const collectObservedRootsInPage = (root: Element): ObservedRootDraft[] => {
        const observedRoots: ObservedRootDraft[] = [
          {
            kind: 'selected-root',
            label: formatElementLabelInPage(root),
            nodeCount: countNodesInPage(root),
            rootNodeKey: getNodeId(root),
          },
        ];

        const queue: Element[] = [root];
        while (queue.length > 0) {
          const current = queue.shift();
          if (!current) {
            continue;
          }

          if (current.shadowRoot) {
            observedRoots.push({
              kind: 'shadow-root',
              label: `${current.tagName.toLowerCase()}#shadow-root(open)`,
              nodeCount: countNodesInPage(current.shadowRoot),
              rootNodeKey: getNodeId(current.shadowRoot),
              hostNodeKey: getNodeId(current),
            });

            Array.from(current.shadowRoot.children).forEach((element) => {
              queue.push(element);
            });
          }

          Array.from(current.children).forEach((element) => {
            queue.push(element);
          });
        }

        return observedRoots;
      };

      const activatedRoot = event.target;
      if (!(activatedRoot instanceof Element)) {
        return;
      }

      const detail = (event as CustomEvent<{ activationToken?: string } | string>).detail;
      const activationToken =
        (typeof detail === 'string' ? detail : detail?.activationToken) ??
        activatedRoot.getAttribute(activationTokenAttribute);
      if (!activationToken) {
        return;
      }

      hydrateDetachedStylesheets();

      activeRoot = activatedRoot;
      activeActivationToken = activationToken;
      retainedMutationAttribution = null;
      getNodeId(activatedRoot);

      observedShadowRoots.clear();
      const shadowRoots = collectOpenShadowRootsInPage(activatedRoot);
      shadowRoots.forEach((shadowRoot) => {
        observedShadowRoots.add(shadowRoot);
        getNodeId(shadowRoot);
        getNodeId(shadowRoot.host);
        if (!installedShadowRootListeners.has(shadowRoot)) {
          installRootEventListeners(shadowRoot);
          installedShadowRootListeners.add(shadowRoot);
        }
      });

      installMutationObserver(activatedRoot, shadowRoots);

      if (!rootEventListenersInstalled) {
        installRootEventListeners(targetWindow.document);
        rootEventListenersInstalled = true;
      }

      // READY confirms boot; OBSERVED_ROOTS carries the first scope snapshot.
      targetWindow.postMessage(
        {
          source: mainWorldMessageSource,
          type: 'RECORDER_READY',
          payload: {
            activationToken,
          },
        },
        '*'
      );

      targetWindow.postMessage(
        {
          source: mainWorldMessageSource,
          type: 'RECORDER_OBSERVED_ROOTS',
          payload: {
            activationToken,
            observedRoots: collectObservedRootsInPage(activatedRoot),
          },
        },
        '*'
      );
    },
    true
  );
}
