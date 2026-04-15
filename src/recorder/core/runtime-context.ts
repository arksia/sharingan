import type { ExecutionContextDraft } from '@/shared/types';
import type { RecorderAttributionState } from './attribution-engine';

export interface RuntimeScheduleState extends RecorderAttributionState {
  activationEpoch: number;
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
  getCurrentActivationEpoch = () => 0,
  isActivationActive = () => true,
  now = () => Date.now(),
  queueMicrotask,
  setTimeout,
}: {
  emitContexts: (activationToken: string, contexts: ExecutionContextDraft[]) => void;
  getCurrentActivationEpoch?: () => number;
  isActivationActive?: (activationToken: string, activationEpoch: number) => boolean;
  now?: () => number;
  queueMicrotask: Window['queueMicrotask'];
  setTimeout: Window['setTimeout'];
}): RuntimeContextTracker {
  let activeContextActivationEpoch: number | null = null;
  let activeContextActivationToken: string | null = null;
  let activeRootEventId: string | null = null;
  let activeContextId: string | null = null;
  let activeContextKind: ExecutionContextDraft['kind'] | null = null;
  let retainedMutationAttribution: (RecorderAttributionState & { activationEpoch: number }) | null = null;

  const retainMutationAttribution = (state: RecorderAttributionState): void => {
    const activationEpoch = getCurrentActivationEpoch();
    if (!isActivationActive(state.activationToken, activationEpoch)) {
      return;
    }

    const retainedState = { ...state, activationEpoch };
    retainedMutationAttribution = retainedState;

    setTimeout(() => {
      if (retainedMutationAttribution === retainedState) {
        retainedMutationAttribution = null;
      }
    }, 0);
  };

  const getCurrentAttribution = (): RecorderAttributionState | null => {
    if (
      activeContextActivationToken &&
      activeContextActivationEpoch !== null &&
      activeRootEventId &&
      activeContextId
    ) {
      if (!isActivationActive(activeContextActivationToken, activeContextActivationEpoch)) {
        return null;
      }

      return {
        activationToken: activeContextActivationToken,
        rootEventId: activeRootEventId,
        contextId: activeContextId,
      };
    }

    if (
      retainedMutationAttribution &&
      !isActivationActive(
        retainedMutationAttribution.activationToken,
        retainedMutationAttribution.activationEpoch
      )
    ) {
      return null;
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
    if (!isActivationActive(state.activationToken, state.activationEpoch)) {
      return callback.apply(thisValue, args);
    }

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

    const previousActivationEpoch = activeContextActivationEpoch;
    const previousRootEventId = activeRootEventId;
    const previousContextId = activeContextId;
    const previousActivationToken = activeContextActivationToken;
    const previousContextKind = activeContextKind;
    const shouldRetainAttribution =
      !previousActivationToken && !previousRootEventId && !previousContextId;

    activeContextActivationEpoch = state.activationEpoch;
    activeContextActivationToken = state.activationToken;
    activeRootEventId = state.rootEventId;
    activeContextId = contextId;
    activeContextKind = kind;

    try {
      return callback.apply(thisValue, args);
    } finally {
      queueMicrotask(() => {
        if (
          activeContextActivationEpoch === state.activationEpoch &&
          activeRootEventId === state.rootEventId &&
          activeContextId === contextId
        ) {
          if (shouldRetainAttribution) {
            retainMutationAttribution({
              activationToken: state.activationToken,
              rootEventId: state.rootEventId,
              contextId,
            });
          }

          activeContextActivationEpoch = previousActivationEpoch;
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
        activeContextActivationEpoch === null ||
        !activeContextActivationToken ||
        !activeRootEventId ||
        !activeContextId ||
        activeContextKind !== 'event-sync' ||
        !isActivationActive(activeContextActivationToken, activeContextActivationEpoch)
      ) {
        return null;
      }

      return {
        activationEpoch: activeContextActivationEpoch,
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
      activeContextActivationToken = null;
      activeRootEventId = null;
      activeContextId = null;
      activeContextKind = null;
      activeContextActivationEpoch = null;
      retainedMutationAttribution = null;
    },

    retainMutationAttribution,

    runRootEventContext(state: RecorderAttributionState): void {
      const activationEpoch = getCurrentActivationEpoch();
      if (!isActivationActive(state.activationToken, activationEpoch)) {
        return;
      }

      const previousActivationEpoch = activeContextActivationEpoch;
      const previousRootEventId = activeRootEventId;
      const previousContextId = activeContextId;
      const previousActivationToken = activeContextActivationToken;
      const previousContextKind = activeContextKind;
      const shouldRetainAttribution =
        !previousActivationToken && !previousRootEventId && !previousContextId;

      activeContextActivationEpoch = activationEpoch;
      activeContextActivationToken = state.activationToken;
      activeRootEventId = state.rootEventId;
      activeContextId = state.contextId;
      activeContextKind = 'event-sync';

      queueMicrotask(() => {
        if (
          activeContextActivationEpoch === activationEpoch &&
          activeRootEventId === state.rootEventId &&
          activeContextId === state.contextId
        ) {
          if (shouldRetainAttribution) {
            retainMutationAttribution(state);
          }

          activeContextActivationEpoch = previousActivationEpoch;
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
