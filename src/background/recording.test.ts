import { describe, expect, it } from 'vitest';
import type {
  ExecutionContextDraft,
  MutationDraft,
  MutationRecordLog,
  ObservedRootDraft,
  RootEventDraft,
  StyleChangeDraft,
  StyleChangeLog,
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
        contextId: 'context-1',
        rootEventId: 'event-1',
        kind: 'event-sync',
        startedAt: 401,
      },
      {
        contextId: 'context-2',
        rootEventId: 'event-2',
        kind: 'event-sync',
        parentContextId: 'context-1',
        startedAt: 402,
        scheduledAt: 400,
      },
    ];

    const records = recording.createExecutionContextRecords('session-7', drafts);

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

  it('propagates provided execution context IDs and parent references', () => {
    const drafts: ExecutionContextDraft[] = [
      {
        contextId: 'draft-context-1',
        rootEventId: 'event-3',
        kind: 'timeout',
        startedAt: 450,
      },
      {
        contextId: 'draft-context-2',
        parentContextId: 'draft-context-1',
        rootEventId: 'event-3',
        kind: 'microtask',
        startedAt: 451,
      },
    ];

    const records = recording.createExecutionContextRecords('session-7', drafts);

    expect(records[0].contextId).toBe('draft-context-1');
    expect(records[1].contextId).toBe('draft-context-2');
    expect(records[1].parentContextId).toBe('draft-context-1');
  });

  it('normalizes mutation drafts into MutationRecordLog entries', () => {
    const drafts: MutationDraft[] = [
      {
        type: 'attributes',
        timestamp: 600,
        targetNodeKey: 'node-1',
        rootEventId: 'event-1',
        contextId: 'context-1',
        attributeName: 'aria-expanded',
        oldValue: 'false',
        newValue: 'true',
      },
      {
        type: 'childList',
        timestamp: 601,
        targetNodeKey: 'node-2',
        addedNodeKeys: ['node-3'],
        removedNodeKeys: ['node-4'],
      },
    ];

    let id = 0;
    const records = recording.createMutationRecords(
      'session-7',
      drafts,
      (prefix) => `${prefix}-${++id}`
    );

    expect(records).toEqual<MutationRecordLog[]>([
      {
        mutationId: 'mutation-1',
        sessionId: 'session-7',
        rootEventId: 'event-1',
        contextId: 'context-1',
        timestamp: 600,
        type: 'attributes',
        targetNodeId: 'node-1',
        attributeName: 'aria-expanded',
        oldValue: 'false',
        newValue: 'true',
      },
      {
        mutationId: 'mutation-2',
        sessionId: 'session-7',
        timestamp: 601,
        type: 'childList',
        targetNodeId: 'node-2',
        addedNodeIds: ['node-3'],
        removedNodeIds: ['node-4'],
      },
    ]);
  });

  it('normalizes style drafts into StyleChangeLog entries', () => {
    const drafts: StyleChangeDraft[] = [
      {
        timestamp: 700,
        targetNodeKey: 'node-1',
        rootEventId: 'event-1',
        contextId: 'context-1',
        source: 'style-attribute',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
      {
        timestamp: 701,
        targetNodeKey: 'node-2',
        source: 'cssom-set-property',
        property: 'color',
        oldValue: '',
        newValue: 'red',
      },
    ];

    let id = 0;
    const records = recording.createStyleChangeRecords(
      'session-7',
      drafts,
      (prefix) => `${prefix}-${++id}`
    );

    expect(records).toEqual<StyleChangeLog[]>([
      {
        styleChangeId: 'style-change-1',
        sessionId: 'session-7',
        rootEventId: 'event-1',
        contextId: 'context-1',
        timestamp: 700,
        targetNodeId: 'node-1',
        source: 'style-attribute',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
      {
        styleChangeId: 'style-change-2',
        sessionId: 'session-7',
        timestamp: 701,
        targetNodeId: 'node-2',
        source: 'cssom-set-property',
        property: 'color',
        oldValue: '',
        newValue: 'red',
      },
    ]);
  });

  it('normalizes stylesheet rule change drafts into persisted records', () => {
    type StylesheetRuleChangeDraft = {
      timestamp: number;
      selectorText: string;
      ruleIndex: number;
      source: string;
      property?: string;
      oldValue?: string;
      newValue?: string;
      rootEventId?: string;
      contextId?: string;
    };

    const drafts: StylesheetRuleChangeDraft[] = [
      {
        timestamp: 800,
        selectorText: '.rule-normalize',
        ruleIndex: 0,
        source: 'rule-style-set-property',
        property: 'color',
        oldValue: '',
        newValue: 'blue',
        rootEventId: 'event-1',
        contextId: 'context-1',
      },
      {
        timestamp: 801,
        selectorText: '.rule-normalize',
        ruleIndex: 0,
        source: 'rule-style-remove-property',
        property: 'color',
        oldValue: 'blue',
        newValue: '',
      },
    ];

    const createStylesheetRuleChangeRecords = (recording as unknown as {
      createStylesheetRuleChangeRecords: (
        sessionId: string,
        drafts: StylesheetRuleChangeDraft[],
        createId: (prefix: string) => string
      ) => unknown[];
    }).createStylesheetRuleChangeRecords;

    let id = 0;
    const records = createStylesheetRuleChangeRecords('session-7', drafts, (prefix) => `${prefix}-${++id}`);

    expect(records).toEqual([
      {
        stylesheetRuleChangeId: 'stylesheet-rule-change-1',
        sessionId: 'session-7',
        timestamp: 800,
        selectorText: '.rule-normalize',
        ruleIndex: 0,
        source: 'rule-style-set-property',
        property: 'color',
        oldValue: '',
        newValue: 'blue',
        rootEventId: 'event-1',
        contextId: 'context-1',
      },
      {
        stylesheetRuleChangeId: 'stylesheet-rule-change-2',
        sessionId: 'session-7',
        timestamp: 801,
        selectorText: '.rule-normalize',
        ruleIndex: 0,
        source: 'rule-style-remove-property',
        property: 'color',
        oldValue: 'blue',
        newValue: '',
      },
    ]);
  });

  it('normalizes computed style diff drafts into persisted records', () => {
    const drafts = [
      {
        timestamp: 900,
        targetNodeKey: 'node-1',
        rootEventId: 'event-1',
        contextId: 'context-1',
        source: 'cssom-set-property',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
    ];

    let id = 0;
    const createComputedStyleDiffRecords = (
      recording as unknown as {
        createComputedStyleDiffRecords: (
          sessionId: string,
          diffs: typeof drafts,
          createId: (prefix: string) => string
        ) => unknown[];
      }
    ).createComputedStyleDiffRecords;
    const records = createComputedStyleDiffRecords(
      'session-7',
      drafts,
      (prefix) => `${prefix}-${++id}`
    );

    expect(records).toEqual([
      {
        computedStyleDiffId: 'computed-style-diff-1',
        sessionId: 'session-7',
        rootEventId: 'event-1',
        contextId: 'context-1',
        timestamp: 900,
        targetNodeId: 'node-1',
        source: 'cssom-set-property',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
    ]);
  });
});
