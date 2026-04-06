import { describe, expect, it, vi } from 'vitest';
import { createInlineStyleProbe, type InlineStyleEvidence } from './inline-style-probe';

describe('createInlineStyleProbe', () => {
  it('normalizes class and inline style drafts into style evidence for the runtime', () => {
    const recordStyleChangeEvidence = vi.fn();
    const probe = createInlineStyleProbe({
      runtime: {
        recordStyleChangeEvidence,
      },
    });

    probe.handleStyleChanges('activation-1', [
      {
        timestamp: 130,
        targetNodeKey: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-2',
        source: 'class-change',
        property: 'class',
        oldValue: 'panel',
        newValue: 'panel is-open',
      },
      {
        timestamp: 131,
        targetNodeKey: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-2',
        source: 'style-attribute',
        property: 'style',
        oldValue: 'opacity: 0;',
        newValue: 'opacity: 1;',
      },
    ]);

    expect(recordStyleChangeEvidence).toHaveBeenNthCalledWith(
      1,
      'activation-1',
      {
        kind: 'style-change',
        timestamp: 130,
        targetNodeId: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-2',
        source: 'class-change',
        property: 'class',
        oldValue: 'panel',
        newValue: 'panel is-open',
      } satisfies InlineStyleEvidence
    );
    expect(recordStyleChangeEvidence).toHaveBeenNthCalledWith(
      2,
      'activation-1',
      {
        kind: 'style-change',
        timestamp: 131,
        targetNodeId: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-2',
        source: 'style-attribute',
        property: 'style',
        oldValue: 'opacity: 0;',
        newValue: 'opacity: 1;',
      } satisfies InlineStyleEvidence
    );
    expect(recordStyleChangeEvidence.mock.calls[0]?.[1]).not.toHaveProperty('summary');
  });
});
