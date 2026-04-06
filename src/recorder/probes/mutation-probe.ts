import type {
  ComputedStyleDiffDraft,
  MutationDraft,
  StyleChangeDraft,
  StylesheetRuleChangeDraft,
} from '@/shared/types';
import { createDomInstrumentation } from '../core/dom-instrumentation';
import type { RecorderEmitter } from '../core/emitter';
import type { NodeRegistry } from '../core/node-registry';
import type { ObservedScope } from '../core/observed-scope';
import type { RuntimeContextTracker } from '../core/runtime-context';

export interface DomChangeEvidence {
  kind: 'dom-change';
  mutationType: MutationDraft['type'];
  timestamp: number;
  targetNodeId: string;
  rootEventId?: string;
  contextId?: string;
  addedNodeIds: string[];
  removedNodeIds: string[];
  attributeName?: string;
  oldValue?: string | null;
  newValue?: string | null;
}

export interface MutationProbeRuntime {
  recordDomChangeEvidence(activationToken: string, evidence: DomChangeEvidence): void;
}

export interface MutationProbe {
  hydrateDetachedStylesheets(): void;
  install(): void;
  installMutationObserver(root: Element, shadowRoots: ShadowRoot[]): void;
}

export function toDomChangeEvidence(mutation: MutationDraft): DomChangeEvidence {
  return {
    kind: 'dom-change',
    mutationType: mutation.type,
    timestamp: mutation.timestamp,
    targetNodeId: mutation.targetNodeKey,
    rootEventId: mutation.rootEventId,
    contextId: mutation.contextId,
    addedNodeIds: mutation.addedNodeKeys ?? [],
    removedNodeIds: mutation.removedNodeKeys ?? [],
    attributeName: mutation.attributeName,
    oldValue: mutation.oldValue,
    newValue: mutation.newValue,
  };
}

export function createMutationProbe(
  {
    activationTokenAttribute,
    emitter,
    getActiveActivationToken,
    nativeCssStyleDeclaration,
    nativeCssStyleSheet,
    nativeDomTokenList,
    nativeElement,
    nodeRegistry,
    onComputedStyleDiffs,
    onStyleChanges,
    onStylesheetRuleChanges,
    observedScope,
    runtime,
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
    onComputedStyleDiffs?: (activationToken: string, diffs: ComputedStyleDiffDraft[]) => void;
    onStyleChanges?: (activationToken: string, styleChanges: StyleChangeDraft[]) => void;
    onStylesheetRuleChanges?: (
      activationToken: string,
      stylesheetRuleChanges: StylesheetRuleChangeDraft[]
    ) => void;
    observedScope: ObservedScope;
    runtime: MutationProbeRuntime;
    runtimeContextTracker: RuntimeContextTracker;
    targetWindow: Window;
  },
  {
    createDomInstrumentation: createDomInstrumentationImpl = createDomInstrumentation,
  }: {
    createDomInstrumentation?: typeof createDomInstrumentation;
  } = {}
): MutationProbe {
  return createDomInstrumentationImpl({
    activationTokenAttribute,
    emitter,
    getActiveActivationToken,
    nativeCssStyleDeclaration,
    nativeCssStyleSheet,
    nativeDomTokenList,
    nativeElement,
    nodeRegistry,
    onComputedStyleDiffs,
    onStyleChanges,
    onStylesheetRuleChanges,
    observedScope,
    onMutations(mutations): void {
      mutations.forEach(({ flowActivationToken, mutation }) => {
        if (!flowActivationToken) {
          return;
        }
        runtime.recordDomChangeEvidence(flowActivationToken, toDomChangeEvidence(mutation));
      });
    },
    runtimeContextTracker,
    targetWindow,
  });
}

export const MUTATION_PROBE_RUNTIME_SOURCE = [
  toDomChangeEvidence.toString(),
  `
function createMutationProbe(
  {
    activationTokenAttribute,
    emitter,
    getActiveActivationToken,
    nativeCssStyleDeclaration,
    nativeCssStyleSheet,
    nativeDomTokenList,
    nativeElement,
    nodeRegistry,
    onComputedStyleDiffs,
    onStyleChanges,
    onStylesheetRuleChanges,
    observedScope,
    runtime,
    runtimeContextTracker,
    targetWindow,
  },
  dependencies = {}
) {
  const {
    createDomInstrumentation: createDomInstrumentationImpl = createDomInstrumentation,
  } = dependencies;
  return createDomInstrumentationImpl({
    activationTokenAttribute,
    emitter,
    getActiveActivationToken,
    nativeCssStyleDeclaration,
    nativeCssStyleSheet,
    nativeDomTokenList,
    nativeElement,
    nodeRegistry,
    onComputedStyleDiffs,
    onStyleChanges,
    onStylesheetRuleChanges,
    observedScope,
    onMutations(mutations) {
      mutations.forEach(({ flowActivationToken, mutation }) => {
        if (!flowActivationToken) {
          return;
        }
        runtime.recordDomChangeEvidence(flowActivationToken, toDomChangeEvidence(mutation));
      });
    },
    runtimeContextTracker,
    targetWindow,
  });
}
`,
].join('\n');
