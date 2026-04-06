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
});
