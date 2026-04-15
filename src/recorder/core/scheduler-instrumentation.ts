import type { ExecutionContextDraft } from '@/shared/types';
import type { RecorderEmitter } from './emitter';
import type { RuntimeContextTracker, RuntimeScheduleState } from './runtime-context';

type AsyncContextKind = Exclude<ExecutionContextDraft['kind'], 'event-sync'>;

export interface SchedulerTarget {
  setTimeout: Window['setTimeout'];
  queueMicrotask: Window['queueMicrotask'];
  requestAnimationFrame?: Window['requestAnimationFrame'];
}

export type SchedulerInstrumentationRestore = () => void;

export function installSchedulerInstrumentation({
  emitter,
  getNextContextId,
  nativeMessagePort,
  nativePromiseCatch,
  nativePromiseFinally,
  nativePromiseThen,
  nativeQueueMicrotask,
  nativeRequestAnimationFrame,
  nativeSetTimeout,
  onContext,
  runtimeContextTracker,
  schedulerTarget,
}: {
  emitter: RecorderEmitter;
  getNextContextId: () => string;
  nativeMessagePort: typeof MessagePort | null;
  nativePromiseCatch: typeof Promise.prototype.catch;
  nativePromiseFinally: typeof Promise.prototype.finally;
  nativePromiseThen: typeof Promise.prototype.then;
  nativeQueueMicrotask: Window['queueMicrotask'];
  nativeRequestAnimationFrame: Window['requestAnimationFrame'] | null;
  nativeSetTimeout: Window['setTimeout'];
  onContext?: (activationToken: string, context: ExecutionContextDraft) => void;
  runtimeContextTracker: RuntimeContextTracker;
  schedulerTarget: SchedulerTarget;
}): SchedulerInstrumentationRestore {
  const previousSetTimeout = schedulerTarget.setTimeout;
  const previousQueueMicrotask = schedulerTarget.queueMicrotask;
  const previousRequestAnimationFrame = schedulerTarget.requestAnimationFrame;
  const previousPromiseThen = Promise.prototype.then;
  const previousPromiseCatch = Promise.prototype.catch;
  const previousPromiseFinally = Promise.prototype.finally;

  const wrapScheduledCallback = <Args extends unknown[], ReturnValue>(
    callback: (...args: Args) => ReturnValue,
    kind: AsyncContextKind,
    state: RuntimeScheduleState
  ): ((...args: Args) => ReturnValue) => {
    const contextId = getNextContextId();
    const scheduledAt = Date.now();

    return function wrappedCallback(this: unknown, ...args: Args): ReturnValue {
      return runtimeContextTracker.runWithContext(
        state,
        kind,
        contextId,
        callback,
        this,
        args,
        scheduledAt,
        onContext
      );
    };
  };

  schedulerTarget.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]): number => {
    const state = runtimeContextTracker.getActiveScheduleState();
    if (!state || typeof handler !== 'function') {
      return nativeSetTimeout(handler, timeout, ...args);
    }

    const wrappedHandler = wrapScheduledCallback(
      handler as (...callbackArgs: unknown[]) => unknown,
      'timeout',
      state
    );
    return nativeSetTimeout(wrappedHandler as TimerHandler, timeout, ...args);
  }) as Window['setTimeout'];

  schedulerTarget.queueMicrotask = ((callback: VoidFunction): void => {
    const state = runtimeContextTracker.getActiveScheduleState();
    if (!state) {
      nativeQueueMicrotask(callback);
      return;
    }

    const wrappedCallback = wrapScheduledCallback(callback as () => void, 'microtask', state);
    nativeQueueMicrotask(wrappedCallback as VoidFunction);
  }) as Window['queueMicrotask'];

  if (nativeRequestAnimationFrame) {
    schedulerTarget.requestAnimationFrame = ((callback: FrameRequestCallback): number => {
      const state = runtimeContextTracker.getActiveScheduleState();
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

  Promise.prototype.then = (function <TResult1 = unknown, TResult2 = never>(
    this: Promise<unknown>,
    onFulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    const state = runtimeContextTracker.getActiveScheduleState();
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
    const state = runtimeContextTracker.getActiveScheduleState();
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
    const state = runtimeContextTracker.getActiveScheduleState();
    if (!state) {
      return nativePromiseFinally.call(this, onFinally);
    }

    const wrappedFinally =
      typeof onFinally === 'function'
        ? (wrapScheduledCallback(onFinally as () => void, 'promise-finally', state) as typeof onFinally)
        : onFinally;

    return nativePromiseFinally.call(this, wrappedFinally);
  }) as typeof Promise.prototype.finally;

  void nativeMessagePort;
  void emitter;

  return (): void => {
    schedulerTarget.setTimeout = previousSetTimeout;
    schedulerTarget.queueMicrotask = previousQueueMicrotask;
    schedulerTarget.requestAnimationFrame = previousRequestAnimationFrame;
    Promise.prototype.then = previousPromiseThen;
    Promise.prototype.catch = previousPromiseCatch;
    Promise.prototype.finally = previousPromiseFinally;
  };
}
