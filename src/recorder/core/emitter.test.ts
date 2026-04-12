import { describe, expect, it, vi } from 'vitest';
import { createRecorderEmitter } from './emitter';

describe('createRecorderEmitter', () => {
  it('posts ready messages with the configured source', () => {
    const targetWindow = {
      postMessage: vi.fn(),
    } as unknown as Window;
    const emitter = createRecorderEmitter(targetWindow, 'sharingan:main-world');

    emitter.emitReady('activation-1');

    expect(targetWindow.postMessage).toHaveBeenCalledWith(
      {
        source: 'sharingan:main-world',
        type: 'RECORDER_READY',
        payload: { activationToken: 'activation-1' },
      },
      '*'
    );
  });

  it('does not post empty mutation batches', () => {
    const targetWindow = {
      postMessage: vi.fn(),
    } as unknown as Window;
    const emitter = createRecorderEmitter(targetWindow, 'sharingan:main-world');

    emitter.emitMutations('activation-1', []);

    expect(targetWindow.postMessage).not.toHaveBeenCalled();
  });

  it('posts recording window updates with incremental nodes and edges', () => {
    const targetWindow = {
      postMessage: vi.fn(),
    } as unknown as Window;
    const emitter = createRecorderEmitter(targetWindow, 'sharingan:main-world');

    emitter.emitWindowUpdate('activation-1', [
      {
        id: 'event-1',
        kind: 'event',
        timestamp: 101,
        targetNodeId: 'node-1',
      },
    ], [
      {
        sourceId: 'event-1',
        targetId: 'task-1',
        kind: 'causal',
      },
    ], {
      nodeId: 'node-1',
      label: 'section#app',
      markers: [],
      children: [],
    });

    expect(targetWindow.postMessage).toHaveBeenCalledWith(
      {
        source: 'sharingan:main-world',
        type: 'RECORDER_WINDOW_UPDATE',
        payload: {
          activationToken: 'activation-1',
          domTree: expect.objectContaining({
            nodeId: 'node-1',
            label: 'section#app',
          }),
          nodes: [
            expect.objectContaining({
              id: 'event-1',
              kind: 'event',
            }),
          ],
          edges: [
            expect.objectContaining({
              sourceId: 'event-1',
              targetId: 'task-1',
            }),
          ],
        },
      },
      '*'
    );
  });
});
