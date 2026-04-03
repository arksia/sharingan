import { describe, expect, it } from 'vitest';
import type { ObservedRootDraft } from '@/shared/types';
import { createObservedRootRecords } from './recording';

describe('createObservedRootRecords', () => {
  it('normalizes recorder drafts into persisted observed root records', () => {
    const drafts: ObservedRootDraft[] = [
      {
        kind: 'selected-root',
        label: 'section#app',
        nodeCount: 5,
        rootNodeKey: 'selected-root',
      },
      {
        kind: 'shadow-root',
        label: 'card-panel#shadow-root(open)',
        nodeCount: 2,
        rootNodeKey: 'shadow-root-1',
        hostNodeKey: 'card-panel-host-1',
      },
    ];

    let id = 0;
    const records = createObservedRootRecords('session-7', drafts, (prefix) => `${prefix}-${++id}`);

    expect(records).toEqual([
      {
        rootId: 'root-1',
        sessionId: 'session-7',
        kind: 'selected-root',
        rootNodeId: 'selected-root',
        label: 'section#app',
        nodeCount: 5,
      },
      {
        rootId: 'root-2',
        sessionId: 'session-7',
        kind: 'shadow-root',
        rootNodeId: 'shadow-root-1',
        hostNodeId: 'card-panel-host-1',
        label: 'card-panel#shadow-root(open)',
        nodeCount: 2,
      },
    ]);
  });
});
