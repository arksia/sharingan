import type {
  DomNodeSnapshot,
  ComputedStyleDiffDraft,
  ExecutionContextDraft,
  FlowEdge,
  FlowNode,
  MutationDraft,
  ObservedRootDraft,
  RootEventDraft,
  StyleChangeDraft,
  StylesheetRuleChangeDraft,
  RecorderWindowUpdatePayload,
} from '@/shared/types';

export interface RecorderEmitter {
  emitReady(activationToken: string): void;
  emitObservedRoots(activationToken: string, observedRoots: ObservedRootDraft[]): void;
  emitRootEvents(
    activationToken: string,
    rootEvents: RootEventDraft[],
    contexts: ExecutionContextDraft[]
  ): void;
  emitContexts(activationToken: string, contexts: ExecutionContextDraft[]): void;
  emitMutations(activationToken: string, mutations: MutationDraft[]): void;
  emitStyleChanges(activationToken: string, styleChanges: StyleChangeDraft[]): void;
  emitComputedStyleDiffs(activationToken: string, diffs: ComputedStyleDiffDraft[]): void;
  emitWindowUpdate(
    activationToken: string,
    nodes: FlowNode[],
    edges: FlowEdge[],
    domTree?: DomNodeSnapshot
  ): void;
  emitStylesheetRuleChanges(
    activationToken: string,
    stylesheetRuleChanges: StylesheetRuleChangeDraft[]
  ): void;
}

export function createRecorderEmitter(targetWindow: Window, source: string): RecorderEmitter {
  const post = (type: string, payload: Record<string, unknown>): void => {
    targetWindow.postMessage(
      {
        source,
        type,
        payload,
      },
      '*'
    );
  };

  return {
    emitReady(activationToken): void {
      post('RECORDER_READY', { activationToken });
    },

    emitObservedRoots(activationToken, observedRoots): void {
      post('RECORDER_OBSERVED_ROOTS', {
        activationToken,
        observedRoots,
      });
    },

    emitRootEvents(activationToken, rootEvents, contexts): void {
      if (rootEvents.length === 0 && contexts.length === 0) {
        return;
      }

      post('RECORDER_ROOT_EVENTS', {
        activationToken,
        rootEvents,
        contexts,
      });
    },

    emitContexts(activationToken, contexts): void {
      if (contexts.length === 0) {
        return;
      }

      post('RECORDER_CONTEXTS', {
        activationToken,
        contexts,
      });
    },

    emitMutations(activationToken, mutations): void {
      if (mutations.length === 0) {
        return;
      }

      post('RECORDER_MUTATIONS', {
        activationToken,
        mutations,
      });
    },

    emitStyleChanges(activationToken, styleChanges): void {
      if (styleChanges.length === 0) {
        return;
      }

      post('RECORDER_STYLE_CHANGES', {
        activationToken,
        styleChanges,
      });
    },

    emitComputedStyleDiffs(activationToken, diffs): void {
      if (diffs.length === 0) {
        return;
      }

      post('RECORDER_COMPUTED_STYLE_DIFFS', {
        activationToken,
        diffs,
      });
    },

    emitWindowUpdate(activationToken, nodes, edges, domTree): void {
      if (nodes.length === 0 && edges.length === 0 && !domTree) {
        return;
      }

      post('RECORDER_WINDOW_UPDATE', {
        activationToken,
        domTree,
        nodes,
        edges,
      } satisfies RecorderWindowUpdatePayload);
    },

    emitStylesheetRuleChanges(activationToken, stylesheetRuleChanges): void {
      if (stylesheetRuleChanges.length === 0) {
        return;
      }

      post('RECORDER_STYLESHEET_RULE_CHANGES', {
        activationToken,
        stylesheetRuleChanges,
      });
    },
  };
}
