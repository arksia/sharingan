import type { ExecutionContextDraft } from '@/shared/types';
import type { RecorderAttributionState } from './attribution-engine';

export interface RuntimeScheduleState extends RecorderAttributionState {
  parentContextId: string;
}

export interface RuntimeContextTracker {
  getActiveScheduleState(): RuntimeScheduleState | null;
  getCurrentMutationAttribution(): RecorderAttributionState | null;
  getCurrentStyleAttribution(): RecorderAttributionState | null;
  reset(): void;
  retainMutationAttribution(state: RecorderAttributionState): void;
  runRootEventContext(state: RecorderAttributionState): void;
  runWithContext<Args extends unknown[], ReturnValue>(
    state: RuntimeScheduleState,
    kind: ExecutionContextDraft['kind'],
    contextId: string,
    callback: (...args: Args) => ReturnValue,
    thisValue: unknown,
    args: Args,
    scheduledAt?: number,
    onContext?: (activationToken: string, context: ExecutionContextDraft) => void
  ): ReturnValue;
}

export function createRuntimeContextTracker({
  emitContexts,
  now = () => Date.now(),
  queueMicrotask,
  setTimeout,
}: {
  emitContexts: (activationToken: string, contexts: ExecutionContextDraft[]) => void;
  now?: () => number;
  queueMicrotask: Window['queueMicrotask'];
  setTimeout: Window['setTimeout'];
}): RuntimeContextTracker {
  let activeContextActivationToken: string | null = null;
  let activeRootEventId: string | null = null;
  let activeContextId: string | null = null;
  let activeContextKind: ExecutionContextDraft['kind'] | null = null;
  let retainedMutationAttribution: RecorderAttributionState | null = null;

  const retainMutationAttribution = (state: RecorderAttributionState): void => {
    const retainedState = { ...state };
    retainedMutationAttribution = retainedState;

    setTimeout(() => {
      if (retainedMutationAttribution === retainedState) {
        retainedMutationAttribution = null;
      }
    }, 0);
  };

  const getCurrentAttribution = (): RecorderAttributionState | null => {
    if (activeContextActivationToken && activeRootEventId && activeContextId) {
      return {
        activationToken: activeContextActivationToken,
        rootEventId: activeRootEventId,
        contextId: activeContextId,
      };
    }

    return retainedMutationAttribution;
  };

  const runWithContext = <Args extends unknown[], ReturnValue>(
    state: RuntimeScheduleState,
    kind: ExecutionContextDraft['kind'],
    contextId: string,
    callback: (...args: Args) => ReturnValue,
    thisValue: unknown,
    args: Args,
    scheduledAt?: number,
    onContext?: (activationToken: string, context: ExecutionContextDraft) => void
  ): ReturnValue => {
    const context: ExecutionContextDraft = {
      contextId,
      rootEventId: state.rootEventId,
      parentContextId: state.parentContextId,
      kind,
      scheduledAt,
      startedAt: now(),
    };

    emitContexts(state.activationToken, [context]);
    onContext?.(state.activationToken, context);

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
      return callback.apply(thisValue, args);
    } finally {
      queueMicrotask(() => {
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

  return {
    getActiveScheduleState(): RuntimeScheduleState | null {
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
        contextId: activeContextId,
        parentContextId: activeContextId,
      };
    },

    getCurrentMutationAttribution(): RecorderAttributionState | null {
      return getCurrentAttribution();
    },

    getCurrentStyleAttribution(): RecorderAttributionState | null {
      return getCurrentAttribution();
    },

    reset(): void {
      retainedMutationAttribution = null;
    },

    retainMutationAttribution,

    runRootEventContext(state: RecorderAttributionState): void {
      const previousRootEventId = activeRootEventId;
      const previousContextId = activeContextId;
      const previousActivationToken = activeContextActivationToken;
      const previousContextKind = activeContextKind;
      const shouldRetainAttribution =
        !previousActivationToken && !previousRootEventId && !previousContextId;

      activeContextActivationToken = state.activationToken;
      activeRootEventId = state.rootEventId;
      activeContextId = state.contextId;
      activeContextKind = 'event-sync';

      queueMicrotask(() => {
        if (activeRootEventId === state.rootEventId && activeContextId === state.contextId) {
          if (shouldRetainAttribution) {
            retainMutationAttribution(state);
          }

          activeContextActivationToken = previousActivationToken;
          activeRootEventId = previousRootEventId;
          activeContextId = previousContextId;
          activeContextKind = previousContextKind;
        }
      });
    },

    runWithContext,
  };
}

export const RUNTIME_CONTEXT_RUNTIME_SOURCE = createRuntimeContextTracker.toString();
