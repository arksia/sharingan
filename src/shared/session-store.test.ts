import { describe, expect, it } from 'vitest';
import { createSessionStore, type SessionStoreAdapter } from './session-store';
import type {
  FlowEdge,
  FlowNode,
  ExecutionContextRecord,
  MutationRecordLog,
  ObservedRootRecord,
  RootEventRecord,
  StyleChangeLog,
  StylesheetRuleChangeLog,
} from './types';

class MemoryAdapter implements SessionStoreAdapter {
  private readonly data = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.data.get(key) as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.data.delete(key);
  }
}

function createDeferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function getSessionCollectionKeys(sessionId: string) {
  return [
    `sharingan.session.${sessionId}.observed-roots`,
    `sharingan.session.${sessionId}.root-events`,
    `sharingan.session.${sessionId}.execution-contexts`,
    `sharingan.session.${sessionId}.mutations`,
    `sharingan.session.${sessionId}.style-changes`,
    `sharingan.session.${sessionId}.computed-style-diffs`,
    `sharingan.session.${sessionId}.stylesheet-rule-changes`,
  ];
}

describe('createSessionStore', () => {
  it('persists selection flow and recorder observation summary across store instances', async () => {
    const adapter = new MemoryAdapter();
    let now = 100;
    let id = 0;
    const createStore = () =>
      createSessionStore({
        adapter,
        now: () => ++now,
        createId: (prefix) => `${prefix}-${++id}`,
      });

    const store = createStore();
    const session = await store.beginSelection(12);
    expect(session.status).toBe('selecting-root');

    const selected = await store.setSelectedRoot({
      label: 'section#app',
      selectorPreview: 'body > section#app',
      activationToken: 'token-1',
    });

    expect(selected?.status).toBe('root-selected');
    expect(selected?.targetRootLabel).toBe('section#app');

    const recording = await store.startRecording();
    expect(recording?.status).toBe('recording');

    await store.markRecorderBootstrapped();

    const observedRoots: ObservedRootRecord[] = [
      {
        rootId: 'root-1',
        sessionId: session.sessionId,
        kind: 'selected-root',
        rootNodeId: 'node-1',
        label: 'section#app',
        nodeCount: 3,
      },
      {
        rootId: 'root-2',
        sessionId: session.sessionId,
        kind: 'shadow-root',
        rootNodeId: 'shadow-root-1',
        hostNodeId: 'node-2',
        label: 'card-panel#shadow-root(open)',
        nodeCount: 2,
      },
    ];

    await store.appendObservedRoots(observedRoots);

    const reloadedStore = createStore();
    const snapshot = await reloadedStore.getSnapshot();

    expect(snapshot.session?.sessionId).toBe(session.sessionId);
    expect(snapshot.session?.status).toBe('recording');
    expect(snapshot.recorder.bootstrapped).toBe(true);
    expect(snapshot.recorder.observedRootCount).toBe(2);
    expect(snapshot.recorder.observedNodeCount).toBe(5);

    const stopped = await reloadedStore.stopCurrent();
    expect(stopped?.status).toBe('stopped');

    const stoppedSnapshot = await reloadedStore.getSnapshot();
    expect(stoppedSnapshot.session?.status).toBe('stopped');
    expect(stoppedSnapshot.recorder.observedRootCount).toBe(2);
  });

  it('moves to root-selected after setSelectedRoot', async () => {
    const store = createSessionStore({
      adapter: new MemoryAdapter(),
      now: () => 100,
      createId: (prefix) => `${prefix}-1`,
    });

    await store.beginSelection(7);
    const session = await store.setSelectedRoot({
      label: '<div.hero>',
      selectorPreview: 'div.hero',
      activationToken: 'activation-1',
    });

    expect(session?.status).toBe('root-selected');
  });

  it('moves to recording only after startRecording', async () => {
    const store = createSessionStore({
      adapter: new MemoryAdapter(),
      now: () => 100,
      createId: (prefix) => `${prefix}-1`,
    });

    await store.beginSelection(7);
    const notRecording = await store.startRecording();
    expect(notRecording?.status).toBe('selecting-root');

    await store.setSelectedRoot({
      label: '<div.hero>',
      selectorPreview: 'div.hero',
      activationToken: 'activation-1',
    });

    const session = await store.startRecording();
    expect(session?.status).toBe('recording');
  });

  it('clears expired selection-only sessions from the current snapshot', async () => {
    const adapter = new MemoryAdapter();
    let now = 100;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(12);
    now += 15_001;

    const snapshot = await store.getSnapshot();

    expect(snapshot.session).toBeNull();
    expect(snapshot.recorder.bootstrapped).toBe(false);
    expect(snapshot.recorder.observedRootCount).toBe(0);
  });

  it('clears expired awaiting-recorder sessions from the current snapshot', async () => {
    const adapter = new MemoryAdapter();
    let now = 200;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(13);
    await store.setSelectedRoot({
      label: 'section#stale-root',
      selectorPreview: 'body > section#stale-root',
      activationToken: 'token-stale',
    });
    now += 15_001;

    const snapshot = await store.getSnapshot();

    expect(snapshot.session).toBeNull();
    expect(snapshot.recorder.bootstrapped).toBe(false);
    expect(snapshot.recordingWindow).toBeNull();
  });

  it('keeps bootstrapped recording sessions available after the transient timeout', async () => {
    const adapter = new MemoryAdapter();
    let now = 300;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(14);
    await store.setSelectedRoot({
      label: 'section#stable-root',
      selectorPreview: 'body > section#stable-root',
      activationToken: 'token-stable',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();
    now += 15_001;

    const snapshot = await store.getSnapshot();

    expect(snapshot.session?.sessionId).toBe(session.sessionId);
    expect(snapshot.session?.status).toBe('recording');
    expect(snapshot.recorder.bootstrapped).toBe(true);
  });

  it('rejects writes and hides the current window for expired unbootstrapped recording sessions', async () => {
    const adapter = new MemoryAdapter();
    let now = 350;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(15);
    await store.setSelectedRoot({
      label: 'section#expired-recording',
      selectorPreview: 'body > section#expired-recording',
      activationToken: 'token-expired-recording',
    });
    await store.startRecording();
    now += 15_001;

    await store.appendRootEvents([
      {
        eventId: 'event-expired',
        sessionId: session.sessionId,
        type: 'click',
        timestamp: now,
        targetNodeId: 'node-expired',
        targetLabel: 'button#expired',
      },
    ]);

    const currentWindow = await (
      store as unknown as { getCurrentWindow: () => Promise<{ windowId: string } | null> }
    ).getCurrentWindow();
    const persistedRootEvents = await adapter.get<RootEventRecord[]>(
      `sharingan.session.${session.sessionId}.root-events`
    );

    expect(currentWindow).toBeNull();
    expect(persistedRootEvents).toBeUndefined();
  });

  it('removes prior session collections when a new selection replaces the old session', async () => {
    const adapter = new MemoryAdapter();
    let now = 360;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const firstSession = await store.beginSelection(16);
    await store.setSelectedRoot({
      label: 'section#first-session',
      selectorPreview: 'body > section#first-session',
      activationToken: 'token-first-session',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();
    await store.appendRootEvents([
      {
        eventId: 'event-first-session',
        sessionId: firstSession.sessionId,
        type: 'click',
        timestamp: now,
        targetNodeId: 'node-first-session',
        targetLabel: 'button#first-session',
      },
    ]);

    expect(
      await adapter.get<RootEventRecord[]>(
        `sharingan.session.${firstSession.sessionId}.root-events`
      )
    ).toHaveLength(1);

    await store.beginSelection(17);

    await Promise.all(
      getSessionCollectionKeys(firstSession.sessionId).map(async (key) => {
        expect(await adapter.get(key)).toBeUndefined();
      })
    );
  });

  it('tracks root event and execution context metrics in the recorder summary', async () => {
    const adapter = new MemoryAdapter();
    let now = 200;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(7);
    await store.setSelectedRoot({
      label: 'section#panel',
      selectorPreview: 'body > section#panel',
      activationToken: 'token-2',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const rootEvents: RootEventRecord[] = [
      {
        eventId: 'event-1',
        sessionId: session.sessionId,
        type: 'click',
        timestamp: now,
        targetNodeId: 'node-1',
        targetLabel: 'button#save',
      },
      {
        eventId: 'event-2',
        sessionId: session.sessionId,
        type: 'input',
        timestamp: now + 1,
        targetNodeId: 'node-2',
        targetLabel: 'input#name',
      },
    ];

    const contexts: ExecutionContextRecord[] = [
      {
        contextId: 'context-1',
        sessionId: session.sessionId,
        rootEventId: rootEvents[0].eventId,
        kind: 'event-sync',
        startedAt: now,
      },
    ];

    await store.appendRootEvents(rootEvents);
    await store.appendExecutionContexts(contexts);

    const snapshot = await store.getSnapshot();
    const recorder = snapshot.recorder;

    expect(recorder.rootEventCount).toBe(rootEvents.length);
    expect(recorder.contextCount).toBe(contexts.length);
    expect(recorder.recentRootEvents).toBeDefined();
    expect(recorder.recentRootEvents?.[0]).toMatchObject({
      type: 'input',
      targetLabel: 'input#name',
    });
    expect(recorder.asyncContextCount).toBe(0);
    expect(recorder.recentAsyncContextKinds).toEqual([]);
  });

  it('tracks recent mutation diagnostics from persisted mutation logs', async () => {
    const adapter = new MemoryAdapter();
    let now = 230;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(13);
    await store.setSelectedRoot({
      label: 'section#mutations',
      selectorPreview: 'body > section#mutations',
      activationToken: 'token-mutation',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const mutations: MutationRecordLog[] = Array.from({ length: 24 }, (_, index) => ({
      mutationId: `mutation-${index + 1}`,
      sessionId: session.sessionId,
      timestamp: now + index,
      type: index % 2 === 0 ? 'childList' : 'attributes',
      targetNodeId: `node-${index + 1}`,
      rootEventId: index % 3 === 0 ? `event-${index + 1}` : undefined,
      contextId: index % 3 === 0 ? `context-${index + 1}` : undefined,
      attributeName: index % 2 === 0 ? undefined : 'data-state',
      newValue: index % 2 === 0 ? undefined : 'active',
      oldValue: index % 2 === 0 ? undefined : 'idle',
      addedNodeIds: index % 2 === 0 ? [`node-added-${index + 1}`] : undefined,
    }));

    await store.appendMutations(mutations);

    const snapshot = await store.getSnapshot();

    expect(snapshot.recorder.mutationCount).toBe(24);
    expect(snapshot.recorder.recentMutations).toHaveLength(20);
    expect(snapshot.recorder.recentMutations?.[0]).toMatchObject({
      mutationId: 'mutation-24',
      type: 'attributes',
      targetLabel: 'node-24',
      hasAttribution: false,
    });
    expect(snapshot.recorder.recentMutations?.[1]?.timestamp).toBeGreaterThan(
      snapshot.recorder.recentMutations?.[2]?.timestamp ?? 0
    );
  });

  it('tracks recent style diagnostics from persisted style logs', async () => {
    const adapter = new MemoryAdapter();
    let now = 235;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(14);
    await store.setSelectedRoot({
      label: 'section#styles',
      selectorPreview: 'body > section#styles',
      activationToken: 'token-style',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const styleChanges: StyleChangeLog[] = Array.from({ length: 24 }, (_, index) => ({
      styleChangeId: `style-change-${index + 1}`,
      sessionId: session.sessionId,
      timestamp: now + index,
      targetNodeId: `node-${index + 1}`,
      rootEventId: index % 3 === 0 ? `event-${index + 1}` : undefined,
      contextId: index % 3 === 0 ? `context-${index + 1}` : undefined,
      source: index % 2 === 0 ? 'style-attribute' : 'cssom-set-property',
      property: index % 2 === 0 ? 'display' : 'color',
      oldValue: '',
      newValue: index % 2 === 0 ? 'none' : 'red',
    }));

    await store.appendStyleChanges(styleChanges);

    const snapshot = await store.getSnapshot();

    expect(snapshot.recorder.styleChangeCount).toBe(24);
    expect(snapshot.recorder.recentStyleChanges).toHaveLength(20);
    expect(snapshot.recorder.recentStyleChanges?.[0]).toMatchObject({
      styleChangeId: 'style-change-24',
      source: 'cssom-set-property',
      targetLabel: 'node-24',
      hasAttribution: false,
    });
  });

  it('tracks recent stylesheet rule diagnostics from persisted rule logs', async () => {
    const adapter = new MemoryAdapter();
    let now = 245;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(15);
    await store.setSelectedRoot({
      label: 'section#rules',
      selectorPreview: 'body > section#rules',
      activationToken: 'token-rules',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const stylesheetRuleChangeLogs: StylesheetRuleChangeLog[] = Array.from(
      { length: 24 },
      (_, index) => ({
        stylesheetRuleChangeId: `rule-change-${index + 1}`,
        sessionId: session.sessionId,
        timestamp: now + index,
        selectorText: `.rule-${index + 1}`,
        ruleIndex: index,
        source: index % 2 === 0 ? 'insert-rule' : 'rule-style-set-property',
        property: 'color',
        oldValue: index % 2 === 0 ? '' : 'blue',
        newValue: index % 2 === 0 ? 'red' : 'blue',
        rootEventId: index % 3 === 0 ? `event-${index + 1}` : undefined,
        contextId: index % 3 === 0 ? `context-${index + 1}` : undefined,
      })
    );

    await store.appendStylesheetRuleChanges(stylesheetRuleChangeLogs);

    const snapshot = await store.getSnapshot();
    const recorder = snapshot.recorder;

    expect(recorder.stylesheetRuleChangeCount).toBe(24);
    expect(recorder.recentStylesheetRuleChanges).toHaveLength(20);
    expect(recorder.recentStylesheetRuleChanges?.[0]).toMatchObject({
      stylesheetRuleChangeId: 'rule-change-24',
      source: 'rule-style-set-property',
      selectorText: '.rule-24',
      hasAttribution: false,
    });
    expect(recorder.recentStylesheetRuleChanges?.[0]?.timestamp).toBeGreaterThan(
      recorder.recentStylesheetRuleChanges?.[1]?.timestamp ?? 0
    );
  });

  it('rejects stylesheet rule appends when session is stale or stopped', async () => {
    const adapter = new MemoryAdapter();
    let now = 270;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(19);
    await store.setSelectedRoot({
      label: 'section#rules-boundary',
      selectorPreview: 'body > section#rules-boundary',
      activationToken: 'token-rule-boundary',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    await store.appendStylesheetRuleChanges([
      {
        stylesheetRuleChangeId: 'rule-change-stale',
        sessionId: 'session-999',
        timestamp: now,
        selectorText: '.rule-stale',
        ruleIndex: 0,
        source: 'insert-rule',
        property: 'color',
        oldValue: '',
        newValue: 'red',
      },
    ]);

    let snapshot = await store.getSnapshot();
    expect(snapshot.recorder.stylesheetRuleChangeCount).toBe(0);
    expect(snapshot.recorder.recentStylesheetRuleChanges).toEqual([]);

    await store.stopCurrent();

    await store.appendStylesheetRuleChanges([
      {
        stylesheetRuleChangeId: 'rule-change-stopped',
        sessionId: session.sessionId,
        timestamp: now + 1,
        selectorText: '.rule-stopped',
        ruleIndex: 1,
        source: 'rule-style-set-property',
        property: 'color',
        oldValue: 'red',
        newValue: 'blue',
      },
    ]);

    snapshot = await store.getSnapshot();
    expect(snapshot.recorder.stylesheetRuleChangeCount).toBe(0);
    expect(snapshot.recorder.recentStylesheetRuleChanges).toEqual([]);
  });

  it('tracks recent computed style diffs from persisted logs', async () => {
    const adapter = new MemoryAdapter();
    let now = 238;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(16);
    await store.setSelectedRoot({
      label: 'section#computed',
      selectorPreview: 'body > section#computed',
      activationToken: 'token-computed',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const computedDiffs = Array.from({ length: 24 }, (_, index) => ({
      computedStyleDiffId: `computed-diff-${index + 1}`,
      sessionId: session.sessionId,
      timestamp: now + index,
      targetNodeId: `node-${index + 1}`,
      rootEventId: index % 3 === 0 ? `event-${index + 1}` : undefined,
      contextId: index % 3 === 0 ? `context-${index + 1}` : undefined,
      source: index % 2 === 0 ? 'style-attribute' : 'cssom-set-property',
      property: index % 2 === 0 ? 'display' : 'opacity',
      oldValue: index % 2 === 0 ? '' : '1',
      newValue: index % 2 === 0 ? 'none' : '0',
    }));

    await (
      store as unknown as {
        appendComputedStyleDiffs: (diffs: typeof computedDiffs) => Promise<void>;
      }
    ).appendComputedStyleDiffs(computedDiffs);

    const snapshot = await store.getSnapshot();

    expect(snapshot.recorder.computedStyleDiffCount).toBe(24);
    expect(snapshot.recorder.recentComputedStyleDiffs).toHaveLength(20);
    expect(snapshot.recorder.recentComputedStyleDiffs?.[0]).toMatchObject({
      computedStyleDiffId: 'computed-diff-24',
      source: 'cssom-set-property',
      targetLabel: 'node-24',
      hasAttribution: false,
    });
  });

  it('derives async context summary from persisted execution contexts', async () => {
    const adapter = new MemoryAdapter();
    let now = 240;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(8);
    await store.setSelectedRoot({
      label: 'section#panel',
      selectorPreview: 'body > section#panel',
      activationToken: 'token-async',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const contexts: ExecutionContextRecord[] = [
      {
        contextId: 'context-sync-1',
        sessionId: session.sessionId,
        rootEventId: 'event-1',
        kind: 'event-sync',
        startedAt: now,
      },
      {
        contextId: 'context-timeout-1',
        sessionId: session.sessionId,
        rootEventId: 'event-1',
        parentContextId: 'context-sync-1',
        kind: 'timeout',
        startedAt: now + 2,
      },
      {
        contextId: 'context-microtask-1',
        sessionId: session.sessionId,
        rootEventId: 'event-1',
        parentContextId: 'context-sync-1',
        kind: 'microtask',
        startedAt: now + 1,
      },
      {
        contextId: 'context-promise-1',
        sessionId: session.sessionId,
        rootEventId: 'event-1',
        parentContextId: 'context-sync-1',
        kind: 'promise-then',
        startedAt: now + 3,
      },
    ];

    await store.appendExecutionContexts(contexts);

    const snapshot = await store.getSnapshot();

    expect(snapshot.recorder.contextCount).toBe(4);
    expect(snapshot.recorder.asyncContextCount).toBe(3);
    expect(snapshot.recorder.recentAsyncContextKinds).toEqual([
      'promise-then',
      'timeout',
      'microtask',
    ]);
  });

  it('keeps up to 20 recent async context kinds for diagnostics', async () => {
    const adapter = new MemoryAdapter();
    let now = 260;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(11);
    await store.setSelectedRoot({
      label: 'section#panel',
      selectorPreview: 'body > section#panel',
      activationToken: 'token-diagnostics',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const asyncKinds = [
      'timeout',
      'microtask',
      'promise-then',
      'raf',
      'promise-finally',
      'promise-catch',
    ] as const;

    const contexts: ExecutionContextRecord[] = Array.from({ length: 24 }, (_, index) => ({
      contextId: `context-${index + 1}`,
      sessionId: session.sessionId,
      rootEventId: 'event-1',
      parentContextId: 'context-sync-1',
      kind: asyncKinds[index % asyncKinds.length],
      startedAt: now + index,
    }));

    await store.appendExecutionContexts(contexts);

    const snapshot = await store.getSnapshot();

    expect(snapshot.recorder.asyncContextCount).toBe(24);
    expect(snapshot.recorder.recentAsyncContextKinds).toHaveLength(20);
  });

  it('rejects root event and context appends when session is stale or mismatched', async () => {
    const adapter = new MemoryAdapter();
    let now = 300;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(9);
    await store.setSelectedRoot({
      label: 'section#root',
      selectorPreview: 'body > section#root',
      activationToken: 'token-3',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const rootEvents: RootEventRecord[] = [
      {
        eventId: 'event-9',
        sessionId: 'session-999',
        type: 'click',
        timestamp: now,
        targetNodeId: 'node-9',
        targetLabel: 'button#noop',
      },
    ];

    const contexts: ExecutionContextRecord[] = [
      {
        contextId: 'context-9',
        sessionId: 'session-999',
        rootEventId: 'event-9',
        kind: 'event-sync',
        startedAt: now,
      },
    ];

    await store.appendRootEvents(rootEvents);
    await store.appendExecutionContexts(contexts);

    const mismatchSnapshot = await store.getSnapshot();
    expect(mismatchSnapshot.recorder.rootEventCount).toBe(0);
    expect(mismatchSnapshot.recorder.contextCount).toBe(0);

    await store.stopCurrent();

    const stoppedRootEvents: RootEventRecord[] = [
      {
        eventId: 'event-10',
        sessionId: session.sessionId,
        type: 'click',
        timestamp: now + 1,
        targetNodeId: 'node-10',
        targetLabel: 'button#stop',
      },
    ];

    const stoppedContexts: ExecutionContextRecord[] = [
      {
        contextId: 'context-10',
        sessionId: session.sessionId,
        rootEventId: 'event-10',
        kind: 'event-sync',
        startedAt: now + 1,
      },
    ];

    await store.appendRootEvents(stoppedRootEvents);
    await store.appendExecutionContexts(stoppedContexts);

    const stoppedSnapshot = await store.getSnapshot();
    expect(stoppedSnapshot.recorder.rootEventCount).toBe(0);
    expect(stoppedSnapshot.recorder.contextCount).toBe(0);
  });

  it('rejects observed root appends when session is stale or mismatched', async () => {
    const adapter = new MemoryAdapter();
    let now = 320;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(10);
    await store.setSelectedRoot({
      label: 'section#root',
      selectorPreview: 'body > section#root',
      activationToken: 'token-5',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    const observedRoots: ObservedRootRecord[] = [
      {
        rootId: 'root-9',
        sessionId: 'session-999',
        kind: 'selected-root',
        rootNodeId: 'node-9',
        label: 'section#noop',
        nodeCount: 2,
      },
    ];

    await store.appendObservedRoots(observedRoots);

    const mismatchSnapshot = await store.getSnapshot();
    expect(mismatchSnapshot.recorder.observedRootCount).toBe(0);
    expect(mismatchSnapshot.recorder.observedNodeCount).toBe(0);

    await store.stopCurrent();

    const stoppedRoots: ObservedRootRecord[] = [
      {
        rootId: 'root-10',
        sessionId: session.sessionId,
        kind: 'selected-root',
        rootNodeId: 'node-10',
        label: 'section#stop',
        nodeCount: 3,
      },
    ];

    await store.appendObservedRoots(stoppedRoots);

    const stoppedSnapshot = await store.getSnapshot();
    expect(stoppedSnapshot.recorder.observedRootCount).toBe(0);
    expect(stoppedSnapshot.recorder.observedNodeCount).toBe(0);
  });

  it('rejects mutation appends when session is stale or stopped', async () => {
    const adapter = new MemoryAdapter();
    let now = 340;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(12);
    await store.setSelectedRoot({
      label: 'section#root',
      selectorPreview: 'body > section#root',
      activationToken: 'token-6',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    await store.appendMutations([
      {
        mutationId: 'mutation-stale',
        sessionId: 'session-999',
        timestamp: now,
        type: 'childList',
        targetNodeId: 'node-9',
        addedNodeIds: ['node-10'],
      },
    ]);

    let snapshot = await store.getSnapshot();
    expect(snapshot.recorder.mutationCount).toBe(0);
    expect(snapshot.recorder.recentMutations).toEqual([]);

    await store.stopCurrent();

    await store.appendMutations([
      {
        mutationId: 'mutation-stopped',
        sessionId: session.sessionId,
        timestamp: now + 1,
        type: 'attributes',
        targetNodeId: 'node-11',
        attributeName: 'data-state',
        oldValue: 'idle',
        newValue: 'busy',
      },
    ]);

    snapshot = await store.getSnapshot();
    expect(snapshot.recorder.mutationCount).toBe(0);
    expect(snapshot.recorder.recentMutations).toEqual([]);
  });

  it('rejects style appends when session is stale or stopped', async () => {
    const adapter = new MemoryAdapter();
    let now = 345;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(15);
    await store.setSelectedRoot({
      label: 'section#root',
      selectorPreview: 'body > section#root',
      activationToken: 'token-7',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    await store.appendStyleChanges([
      {
        styleChangeId: 'style-stale',
        sessionId: 'session-999',
        timestamp: now,
        targetNodeId: 'node-9',
        source: 'style-attribute',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
    ]);

    let snapshot = await store.getSnapshot();
    expect(snapshot.recorder.styleChangeCount).toBe(0);
    expect(snapshot.recorder.recentStyleChanges).toEqual([]);

    await store.stopCurrent();

    await store.appendStyleChanges([
      {
        styleChangeId: 'style-stopped',
        sessionId: session.sessionId,
        timestamp: now + 1,
        targetNodeId: 'node-10',
        source: 'cssom-set-property',
        property: 'color',
        oldValue: '',
        newValue: 'red',
      },
    ]);

    snapshot = await store.getSnapshot();
    expect(snapshot.recorder.styleChangeCount).toBe(0);
    expect(snapshot.recorder.recentStyleChanges).toEqual([]);
  });

  it('rejects computed diff appends when session is stale or stopped', async () => {
    const adapter = new MemoryAdapter();
    let now = 350;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(17);
    await store.setSelectedRoot({
      label: 'section#root',
      selectorPreview: 'body > section#root',
      activationToken: 'token-8',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    await (
      store as unknown as {
        appendComputedStyleDiffs: (diffs: unknown[]) => Promise<void>;
      }
    ).appendComputedStyleDiffs([
      {
        computedStyleDiffId: 'computed-stale',
        sessionId: 'session-999',
        timestamp: now,
        targetNodeId: 'node-9',
        source: 'style-attribute',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
    ]);

    let snapshot = await store.getSnapshot();
    expect(snapshot.recorder.computedStyleDiffCount).toBe(0);
    expect(snapshot.recorder.recentComputedStyleDiffs).toEqual([]);

    await store.stopCurrent();

    await (
      store as unknown as {
        appendComputedStyleDiffs: (diffs: unknown[]) => Promise<void>;
      }
    ).appendComputedStyleDiffs([
      {
        computedStyleDiffId: 'computed-stopped',
        sessionId: session.sessionId,
        timestamp: now + 1,
        targetNodeId: 'node-10',
        source: 'cssom-set-property',
        property: 'opacity',
        oldValue: '1',
        newValue: '0',
      },
    ]);

    snapshot = await store.getSnapshot();
    expect(snapshot.recorder.computedStyleDiffCount).toBe(0);
    expect(snapshot.recorder.recentComputedStyleDiffs).toEqual([]);
  });

  it('serializes recorder summary updates to avoid clobbering', async () => {
    const summaryKey = 'sharingan.current-recorder-summary';
    const adapter = new MemoryAdapter();
    const gate = createDeferred();
    let summarySetCalls = 0;
    let gateEnabled = false;

    const originalSet = adapter.set.bind(adapter);
    adapter.set = async (key: string, value: unknown) => {
      if (key === summaryKey && gateEnabled) {
        summarySetCalls += 1;
        if (summarySetCalls === 1) {
          await gate.promise;
        }
      }
      await originalSet(key, value);
    };

    let now = 400;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(11);
    await store.setSelectedRoot({
      label: 'section#timeline',
      selectorPreview: 'body > section#timeline',
      activationToken: 'token-4',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();
    gateEnabled = true;

    const rootEvents: RootEventRecord[] = [
      {
        eventId: 'event-20',
        sessionId: session.sessionId,
        type: 'click',
        timestamp: now,
        targetNodeId: 'node-20',
        targetLabel: 'button#save',
      },
    ];

    const contexts: ExecutionContextRecord[] = [
      {
        contextId: 'context-20',
        sessionId: session.sessionId,
        rootEventId: 'event-20',
        kind: 'event-sync',
        startedAt: now,
      },
    ];

    const rootPromise = store.appendRootEvents(rootEvents);
    const contextPromise = store.appendExecutionContexts(contexts);

    await Promise.resolve();
    gate.resolve();

    await Promise.all([rootPromise, contextPromise]);

    const snapshot = await store.getSnapshot();
    expect(snapshot.recorder.rootEventCount).toBe(1);
    expect(snapshot.recorder.contextCount).toBe(1);
  });

  it('avoids rollover summary clobbering from prior queued writes', async () => {
    const summaryKey = 'sharingan.current-recorder-summary';
    const adapter = new MemoryAdapter();
    const gate = createDeferred();
    let gateEnabled = false;

    const originalSet = adapter.set.bind(adapter);
    adapter.set = async (key: string, value: unknown) => {
      if (key === summaryKey && gateEnabled) {
        await gate.promise;
      }
      await originalSet(key, value);
    };

    let now = 500;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const sessionA = await store.beginSelection(20);
    await store.setSelectedRoot({
      label: 'section#a',
      selectorPreview: 'body > section#a',
      activationToken: 'token-6',
    });
    await store.startRecording();
    await store.markRecorderBootstrapped();

    gateEnabled = true;
    const appendPromise = store.appendRootEvents([
      {
        eventId: 'event-a',
        sessionId: sessionA.sessionId,
        type: 'click',
        timestamp: now,
        targetNodeId: 'node-a',
        targetLabel: 'button#a',
      },
    ]);

    await Promise.resolve();

    const beginPromise = store.beginSelection(21);

    gate.resolve();
    await appendPromise;
    const sessionB = await beginPromise;

    const snapshot = await store.getSnapshot();
    expect(snapshot.session?.sessionId).toBe(sessionB.sessionId);
    expect(snapshot.recorder.rootEventCount).toBe(0);
    expect(snapshot.recorder.observedRootCount).toBe(0);
  });

  it('rejects stale selection completion for a stopped session', async () => {
    const adapter = new MemoryAdapter();
    let now = 600;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(30);
    await store.stopCurrent();

    const selected = await store.setSelectedRoot({
      label: 'section#noop',
      selectorPreview: 'body > section#noop',
      activationToken: 'token-7',
    });

    expect(selected).toBeNull();

    const snapshot = await store.getSnapshot();
    expect(snapshot.session?.status).toBe('stopped');
    expect(snapshot.session?.sessionId).toBe(session.sessionId);
  });

  it('only marks recorder bootstrapped for the active recording session', async () => {
    const adapter = new MemoryAdapter();
    let now = 700;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(40);
    await store.markRecorderBootstrapped();

    let snapshot = await store.getSnapshot();
    expect(snapshot.recorder.bootstrapped).toBe(false);

    await store.setSelectedRoot({
      label: 'section#ready',
      selectorPreview: 'body > section#ready',
      activationToken: 'token-8',
    });
    await store.startRecording();

    await store.markRecorderBootstrapped('wrong-token');
    snapshot = await store.getSnapshot();
    expect(snapshot.recorder.bootstrapped).toBe(false);

    await store.markRecorderBootstrapped('token-8');
    snapshot = await store.getSnapshot();
    expect(snapshot.recorder.bootstrapped).toBe(true);
  });

  it('creates and associates a recording window when recording starts', async () => {
    const adapter = new MemoryAdapter();
    let now = 800;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(50);
    await store.setSelectedRoot({
      label: 'section#flow',
      selectorPreview: 'body > section#flow',
      activationToken: 'token-flow',
    });
    await store.startRecording();

    const snapshot = await store.getSnapshot();

    expect(snapshot.session?.recordingWindowId).toBeDefined();
    expect(snapshot.recordingWindow).toMatchObject({
      sessionId: snapshot.session?.sessionId,
      scope: {
        rootLabel: 'section#flow',
        selectorPreview: 'body > section#flow',
      },
      nodes: [],
      edges: [],
    });
    expect(snapshot.recordingWindow?.windowId).toBe(snapshot.session?.recordingWindowId);
  });

  it('marks the active recording window as ended when the session stops', async () => {
    const adapter = new MemoryAdapter();
    let now = 900;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(51);
    await store.setSelectedRoot({
      label: 'section#flow-stop',
      selectorPreview: 'body > section#flow-stop',
      activationToken: 'token-flow-stop',
    });
    await store.startRecording();

    const stopped = await store.stopCurrent();
    const stoppedSnapshot = await store.getSnapshot();
    const currentWindow = await (
      store as unknown as { getCurrentWindow: () => Promise<{ endedAt?: number } | null> }
    ).getCurrentWindow();

    expect(stopped?.stoppedAt).toBeDefined();
    expect(currentWindow?.endedAt).toBe(stopped?.stoppedAt);
    expect(stoppedSnapshot.recordingWindow?.windowId).toBe(stopped?.recordingWindowId);
    expect(stoppedSnapshot.recordingWindow?.endedAt).toBe(stopped?.stoppedAt);
  });

  it('ignores stale recording window node appends', async () => {
    const adapter = new MemoryAdapter();
    let now = 1000;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(52);
    await store.setSelectedRoot({
      label: 'section#flow-stale',
      selectorPreview: 'body > section#flow-stale',
      activationToken: 'token-flow-stale',
    });
    await store.startRecording();

    const currentWindow = await (
      store as unknown as {
        getCurrentWindow: () => Promise<{ nodes: FlowNode[]; edges: FlowEdge[] } | null>;
      }
    ).getCurrentWindow();

    await (
      store as unknown as {
        appendWindowNodes: (windowId: string, nodes: FlowNode[], edges: FlowEdge[]) => Promise<void>;
      }
    ).appendWindowNodes(
      'window-stale',
      [
        {
          id: 'flow-node-stale',
          kind: 'event',
          timestamp: now,
        },
      ],
      [
        {
          sourceId: 'flow-node-stale',
          targetId: 'flow-node-next',
          kind: 'causal',
        },
      ]
    );

    const unchangedWindow = await (
      store as unknown as {
        getCurrentWindow: () => Promise<{ nodes: FlowNode[]; edges: FlowEdge[] } | null>;
      }
    ).getCurrentWindow();

    expect(currentWindow?.nodes).toEqual([]);
    expect(currentWindow?.edges).toEqual([]);
    expect(unchangedWindow?.nodes).toEqual([]);
    expect(unchangedWindow?.edges).toEqual([]);
  });

  it('appends window updates into the active recording window', async () => {
    const adapter = new MemoryAdapter();
    let now = 1100;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(53);
    await store.setSelectedRoot({
      label: 'section#flow-projection',
      selectorPreview: 'body > section#flow-projection',
      activationToken: 'token-flow-projection',
    });
    await store.startRecording();

    const currentWindow = await (
      store as unknown as {
        getCurrentWindow: () => Promise<{ windowId: string } | null>;
      }
    ).getCurrentWindow();

    await (
      store as unknown as {
        appendWindowNodes: (windowId: string, nodes: FlowNode[], edges: FlowEdge[]) => Promise<void>;
      }
    ).appendWindowNodes(
      currentWindow!.windowId,
      [
        {
          id: 'event-1',
          kind: 'event',
          timestamp: 1101,
          targetNodeId: 'node-1',
        },
        {
          id: 'effect-1',
          kind: 'effect',
          timestamp: 1104,
          targetNodeId: 'node-1',
        },
      ],
      [
        {
          sourceId: 'event-1',
          targetId: 'effect-1',
          kind: 'causal',
        },
      ]
    );

    const snapshot = await store.getSnapshot();

    expect(snapshot.recordingWindow?.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'event-1',
          kind: 'event',
          targetNodeId: 'node-1',
          timestamp: 1101,
        }),
        expect.objectContaining({
          id: 'effect-1',
          kind: 'effect',
          targetNodeId: 'node-1',
          timestamp: 1104,
        }),
      ])
    );
    expect(snapshot.recordingWindow?.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceId: 'event-1',
          targetId: 'effect-1',
          kind: 'causal',
        }),
      ])
    );
  });

  it('reconciles the recording window root when the selected root is observed', async () => {
    const adapter = new MemoryAdapter();
    let now = 1200;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const session = await store.beginSelection(54);
    await store.setSelectedRoot({
      label: 'section#flow-root',
      selectorPreview: 'body > section#flow-root',
      activationToken: 'token-flow-root',
    });
    await store.startRecording();

    await store.appendObservedRoots([
      {
        rootId: 'root-selected',
        sessionId: session.sessionId,
        kind: 'selected-root',
        rootNodeId: 'node-real-root',
        label: 'section#flow-root',
        nodeCount: 4,
      },
    ]);

    const snapshot = await store.getSnapshot();

    expect(snapshot.session?.targetRootNodeId).toBe('node-real-root');
    expect(snapshot.recordingWindow?.scope.rootNodeId).toBe('node-real-root');
    expect(snapshot.recordingWindow?.domTree.nodeId).toBe('node-real-root');
  });

  it('finishes the previous recording window before starting a new selection', async () => {
    const adapter = new MemoryAdapter();
    let now = 1300;
    let id = 0;
    const store = createSessionStore({
      adapter,
      now: () => ++now,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginSelection(55);
    await store.setSelectedRoot({
      label: 'section#first',
      selectorPreview: 'body > section#first',
      activationToken: 'token-first',
    });
    await store.startRecording();

    const firstWindow = await (
      store as unknown as {
        getCurrentWindow: () => Promise<{ windowId: string; endedAt?: number } | null>;
      }
    ).getCurrentWindow();

    await store.beginSelection(56);

    const persistedWindow = await adapter.get<{
      windowId: string;
      endedAt?: number;
    }>('sharingan.current-recording-window');

    expect(persistedWindow?.windowId).toBe(firstWindow?.windowId);
    expect(persistedWindow?.endedAt).toBeDefined();
  });
});
