import { describe, expect, it, vi } from 'vitest';
import { createAsyncProbe, type TaskEvidence } from './async-probe';

describe('createAsyncProbe', () => {
  it('normalizes async contexts into task evidence with cause ids', () => {
    const recordTaskEvidence = vi.fn();

    const probe = createAsyncProbe(
      {
        getNextContextId: () => 'context-1',
        nativeMessagePort: null,
        nativePromiseCatch: Promise.prototype.catch,
        nativePromiseFinally: Promise.prototype.finally,
        nativePromiseThen: Promise.prototype.then,
        nativeQueueMicrotask: queueMicrotask.bind(globalThis),
        nativeRequestAnimationFrame: null,
        nativeSetTimeout: setTimeout.bind(globalThis),
        runtime: {
          recordTaskEvidence,
        },
        schedulerTarget: {
          queueMicrotask: queueMicrotask.bind(globalThis),
          setTimeout: setTimeout.bind(globalThis),
        },
      },
      {
        installSchedulerInstrumentation: ({ onContext }) => {
          onContext?.('activation-1', {
            contextId: 'context-1',
            rootEventId: 'event-1',
            parentContextId: 'event-context-1',
            kind: 'timeout',
            scheduledAt: 110,
            startedAt: 120,
          });

          return vi.fn();
        },
      }
    );

    probe.install({
      emitter: {
        emitContexts: vi.fn(),
      } as never,
      runtimeContextTracker: {} as never,
    });

    expect(recordTaskEvidence).toHaveBeenCalledWith(
      'activation-1',
      {
        kind: 'task',
        contextId: 'context-1',
        taskKind: 'timeout',
        timestamp: 120,
        rootEventId: 'event-1',
        parentContextId: 'event-context-1',
        causeIds: ['event-context-1'],
      } satisfies TaskEvidence
    );
    expect(recordTaskEvidence.mock.calls[0]?.[1]).not.toHaveProperty('summary');
  });
});
