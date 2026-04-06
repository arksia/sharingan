import { describe, expect, it, vi } from 'vitest';
import {
  createComputedStyleProbe,
  type ComputedStyleEvidence,
} from './computed-style-probe';

describe('createComputedStyleProbe', () => {
  it('normalizes computed diffs into before/after evidence for the runtime', () => {
    const recordComputedStyleEvidence = vi.fn();
    const probe = createComputedStyleProbe({
      runtime: {
        recordComputedStyleEvidence,
      },
    });

    probe.handleComputedStyleDiffs('activation-1', [
      {
        timestamp: 320,
        targetNodeKey: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-4',
        source: 'class-change',
        property: 'height',
        oldValue: '0px',
        newValue: '320px',
      },
      {
        timestamp: 321,
        targetNodeKey: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-4',
        source: 'class-change',
        property: 'opacity',
        oldValue: '0',
        newValue: '1',
      },
    ]);

    expect(recordComputedStyleEvidence).toHaveBeenNthCalledWith(
      1,
      'activation-1',
      {
        kind: 'computed-style',
        timestamp: 320,
        targetNodeId: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-4',
        source: 'class-change',
        property: 'height',
        beforeValue: '0px',
        afterValue: '320px',
        batchId: 'computed-batch-1',
      } satisfies ComputedStyleEvidence,
      {
        finalizeBatch: false,
      }
    );
    expect(recordComputedStyleEvidence).toHaveBeenNthCalledWith(
      2,
      'activation-1',
      {
        kind: 'computed-style',
        timestamp: 321,
        targetNodeId: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-4',
        source: 'class-change',
        property: 'opacity',
        beforeValue: '0',
        afterValue: '1',
        batchId: 'computed-batch-1',
      } satisfies ComputedStyleEvidence,
      {
        finalizeBatch: true,
      }
    );
    expect(recordComputedStyleEvidence.mock.calls[0]?.[1]).not.toHaveProperty('summary');
  });
});
