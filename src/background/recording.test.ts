import { describe, expect, it } from 'vitest';
import type {
  ExecutionContextDraft,
  ObservedRootDraft,
  RootEventDraft,
} from '@/shared/types';
import * as recording from './recording';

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
    const records = recording.createObservedRootRecords('session-7', drafts, (prefix) => `${prefix}-${++id}`);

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

describe('recording normalization helpers', () => {
  it('normalizes root event drafts into RootEventRecord entries', () => {
    const drafts: RootEventDraft[] = [
      {
        eventId: 'event-1',
        type: 'click',
        timestamp: 400,
        targetNodeKey: 'node-1',
        targetLabel: 'button#save',
      },
      {
        eventId: 'event-2',
        type: 'input',
        timestamp: 401,
        targetNodeKey: 'node-2',
        targetLabel: 'input#name',
      },
    ];

    const records = recording.createRootEventRecords('session-7', drafts);

    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      eventId: 'event-1',
      sessionId: 'session-7',
      type: 'click',
      targetNodeId: 'node-1',
      targetLabel: 'button#save',
      timestamp: 400,
    });
    expect(records[1]).toMatchObject({
      eventId: 'event-2',
      sessionId: 'session-7',
      type: 'input',
      targetNodeId: 'node-2',
      targetLabel: 'input#name',
    });
    expect(records[0].timestamp!).toBeLessThan(records[1].timestamp!);
  });

  it('normalizes execution context drafts into ExecutionContextRecord entries', () => {
    const drafts: ExecutionContextDraft[] = [
      {
        rootEventId: 'event-1',
        kind: 'event-sync',
        startedAt: 401,
      },
      {
        rootEventId: 'event-2',
        kind: 'event-sync',
        parentContextId: 'context-1',
        startedAt: 402,
        scheduledAt: 400,
      },
    ];

    let id = 0;
    const records = recording.createExecutionContextRecords('session-7', drafts, (prefix) => `${prefix}-${++id}`);

    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      contextId: 'context-1',
      sessionId: 'session-7',
      rootEventId: 'event-1',
      kind: 'event-sync',
      startedAt: 401,
    });
    expect(records[1]).toMatchObject({
      contextId: 'context-2',
      sessionId: 'session-7',
      rootEventId: 'event-2',
      kind: 'event-sync',
      parentContextId: 'context-1',
      scheduledAt: 400,
    });
    expect(records[1].startedAt).toBeGreaterThan(records[0].startedAt);
  });
});
