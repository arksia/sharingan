import type { AsyncContextKind, ExecutionContextDraft } from '@/shared/types';
import type { RecorderEmitter } from '../core/emitter';
import {
  installSchedulerInstrumentation,
  type SchedulerTarget,
} from '../core/scheduler-instrumentation';
import type { RuntimeContextTracker } from '../core/runtime-context';

export interface TaskEvidence {
  kind: 'task';
  contextId: string;
  taskKind: AsyncContextKind;
  timestamp: number;
  rootEventId: string;
  parentContextId?: string;
  causeIds: string[];
}

export interface AsyncProbeRuntime {
  recordTaskEvidence(activationToken: string, evidence: TaskEvidence): void;
}

export interface AsyncProbe {
  handleContext(activationToken: string, context: ExecutionContextDraft): void;
  install(input: {
    emitter: RecorderEmitter;
    runtimeContextTracker: RuntimeContextTracker;
  }): void;
}

export function toTaskEvidence(context: ExecutionContextDraft): TaskEvidence | null {
  if (context.kind === 'event-sync') {
    return null;
  }

  const causeId = context.parentContextId ?? context.rootEventId;

  return {
    kind: 'task',
    contextId: context.contextId,
    taskKind: context.kind as AsyncContextKind,
    timestamp: context.startedAt,
    rootEventId: context.rootEventId,
    parentContextId: context.parentContextId,
    causeIds: causeId ? [causeId] : [],
  };
}

export function createAsyncProbe(
  {
    getNextContextId,
    nativeMessagePort,
    nativePromiseCatch,
    nativePromiseFinally,
    nativePromiseThen,
    nativeQueueMicrotask,
    nativeRequestAnimationFrame,
    nativeSetTimeout,
    runtime,
    schedulerTarget,
  }: {
    getNextContextId: () => string;
    nativeMessagePort: typeof MessagePort | null;
    nativePromiseCatch: typeof Promise.prototype.catch;
    nativePromiseFinally: typeof Promise.prototype.finally;
    nativePromiseThen: typeof Promise.prototype.then;
    nativeQueueMicrotask: Window['queueMicrotask'];
    nativeRequestAnimationFrame: Window['requestAnimationFrame'] | null;
    nativeSetTimeout: Window['setTimeout'];
    runtime: AsyncProbeRuntime;
    schedulerTarget: SchedulerTarget;
  },
  {
    installSchedulerInstrumentation: installSchedulerInstrumentationImpl =
      installSchedulerInstrumentation,
  }: {
    installSchedulerInstrumentation?: typeof installSchedulerInstrumentation;
  } = {}
): AsyncProbe {
  const handleContext = (activationToken: string, context: ExecutionContextDraft): void => {
    const evidence = toTaskEvidence(context);
    if (evidence) {
      runtime.recordTaskEvidence(activationToken, evidence);
    }
  };

  return {
    handleContext,

    install({ emitter, runtimeContextTracker }): void {
      installSchedulerInstrumentationImpl({
        emitter,
        getNextContextId,
        nativeMessagePort,
        nativePromiseCatch,
        nativePromiseFinally,
        nativePromiseThen,
        nativeQueueMicrotask,
        nativeRequestAnimationFrame,
        nativeSetTimeout,
        onContext: handleContext,
        runtimeContextTracker,
        schedulerTarget,
      });
    },
  };
}

export const ASYNC_PROBE_RUNTIME_SOURCE = [
  toTaskEvidence.toString(),
  `
function createAsyncProbe(
  {
    getNextContextId,
    nativeMessagePort,
    nativePromiseCatch,
    nativePromiseFinally,
    nativePromiseThen,
    nativeQueueMicrotask,
    nativeRequestAnimationFrame,
    nativeSetTimeout,
    runtime,
    schedulerTarget,
  },
  dependencies = {}
) {
  const {
    installSchedulerInstrumentation: installSchedulerInstrumentationImpl =
      installSchedulerInstrumentation,
  } = dependencies;
  const handleContext = (activationToken, context) => {
    const evidence = toTaskEvidence(context);
    if (evidence) {
      runtime.recordTaskEvidence(activationToken, evidence);
    }
  };
  return {
    handleContext,
    install({ emitter, runtimeContextTracker }) {
      installSchedulerInstrumentationImpl({
        emitter,
        getNextContextId,
        nativeMessagePort,
        nativePromiseCatch,
        nativePromiseFinally,
        nativePromiseThen,
        nativeQueueMicrotask,
        nativeRequestAnimationFrame,
        nativeSetTimeout,
        onContext: handleContext,
        runtimeContextTracker,
        schedulerTarget,
      });
    },
  };
}
`,
].join('\n');
