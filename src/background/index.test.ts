import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RECORDER_WORKSPACE_PHASE } from '@/shared/session-phase';
import type {
  ExecutionContextRecord,
  MutationDraft,
  MutationRecordLog,
  ObservedRootDraft,
  RecorderContextsPayload,
  RecorderMutationsPayload,
  RecorderRootEventsPayload,
  RecorderStyleChangesPayload,
  RootEventRecord,
  SessionRecord,
  SessionStatusSnapshot,
  StyleChangeLog,
} from '@/shared/types';

const onMessageMock = vi.fn();
const sendToTabMock = vi.fn();
const createObservedRootRecordsMock = vi.fn();
const createRootEventRecordsMock = vi.fn();
const createExecutionContextRecordsMock = vi.fn();
const createMutationRecordsMock = vi.fn();
const createStyleChangeRecordsMock = vi.fn();
const createComputedStyleDiffRecordsMock = vi.fn();
const createStylesheetRuleChangeRecordsMock = vi.fn();

const sessionStore = {
  beginSelection: vi.fn(),
  setSelectedRoot: vi.fn(),
  startRecording: vi.fn(),
  markRecorderBootstrapped: vi.fn(),
  appendWindowNodes: vi.fn(),
  appendWindowFrames: vi.fn(),
  appendObservedRoots: vi.fn(),
  appendRootEvents: vi.fn(),
  appendExecutionContexts: vi.fn(),
  appendMutations: vi.fn(),
  appendStyleChanges: vi.fn(),
  appendComputedStyleDiffs: vi.fn(),
  appendStylesheetRuleChanges: vi.fn(),
  stopCurrent: vi.fn(),
  getCurrent: vi.fn(),
  getSnapshot: vi.fn(),
};

let registeredHandler:
  | ((
      message: { type: string; payload?: unknown },
      sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void
    ) => unknown)
  | undefined;

vi.mock('@/shared/messaging', () => ({
  onMessage: onMessageMock,
  sendToTab: sendToTabMock,
}));

vi.mock('./recording', () => ({
  createObservedRootRecords: createObservedRootRecordsMock,
  createRootEventRecords: createRootEventRecordsMock,
  createExecutionContextRecords: createExecutionContextRecordsMock,
  createMutationRecords: createMutationRecordsMock,
  createStyleChangeRecords: createStyleChangeRecordsMock,
  createComputedStyleDiffRecords: createComputedStyleDiffRecordsMock,
  createStylesheetRuleChangeRecords: createStylesheetRuleChangeRecordsMock,
}));

vi.mock('@/shared/session-store', () => ({
  sessionStore,
}));

vi.mock('./main-world-injection', () => ({
  ensureMainWorldRecorder: vi.fn().mockResolvedValue(undefined),
}));

function createRecordingSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    sessionId: 'session-1',
    tabId: 7,
    status: 'recording',
    startedAt: 100,
    activationToken: 'token-1',
    recordingWindowId: 'window-1',
    instrumentationHealth: 'planned',
    ...overrides,
  };
}

function createSnapshot(): SessionStatusSnapshot {
  return {
    session: null,
    phaseLabel: RECORDER_WORKSPACE_PHASE,
    recorder: {
      bootstrapped: false,
      observedRootCount: 0,
      observedNodeCount: 0,
      rootEventCount: 0,
      contextCount: 0,
      asyncContextCount: 0,
      mutationCount: 0,
      styleChangeCount: 0,
      computedStyleDiffCount: 0,
      recentAsyncContextKinds: [],
      recentRootEvents: [],
      recentMutations: [],
      recentStyleChanges: [],
      recentComputedStyleDiffs: [],
    },
  };
}

async function dispatchMessage(type: string, payload?: unknown): Promise<unknown> {
  if (!registeredHandler) {
    throw new Error('Expected background message handler to be registered.');
  }

  return registeredHandler(
    { type, payload },
    {} as chrome.runtime.MessageSender,
    vi.fn()
  );
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('background message handling', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    registeredHandler = undefined;

    onMessageMock.mockImplementation((handler) => {
      registeredHandler = handler;
      return vi.fn();
    });

    sessionStore.getSnapshot.mockResolvedValue(createSnapshot());
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession());

    Object.assign(globalThis, {
      chrome: {
        runtime: {
          sendMessage: vi.fn().mockResolvedValue(undefined),
          onMessage: {
            addListener: vi.fn(),
            removeListener: vi.fn(),
          },
        },
        tabs: {
          query: vi.fn().mockResolvedValue([]),
          sendMessage: vi.fn().mockResolvedValue(undefined),
          captureVisibleTab: vi.fn().mockResolvedValue('data:image/jpeg;base64,captured'),
        },
        scripting: {
          executeScript: vi.fn().mockResolvedValue(undefined),
        },
      },
    });

    await import('./index');
  });

  it('persists recorder root events for the active activation token', async () => {
    const payload: RecorderRootEventsPayload = {
      activationToken: 'token-1',
      rootEvents: [
        {
          eventId: 'event-1',
          type: 'click',
          timestamp: 101,
          targetNodeKey: 'node-1',
          targetLabel: 'button#save',
        },
      ],
      contexts: [
        {
          contextId: 'context-1',
          rootEventId: 'event-1',
          kind: 'event-sync',
          startedAt: 101,
        },
      ],
    };

    const rootEventRecords: RootEventRecord[] = [
      {
        eventId: 'event-1',
        sessionId: 'session-1',
        type: 'click',
        timestamp: 101,
        targetNodeId: 'node-1',
        targetLabel: 'button#save',
      },
    ];
    const executionContextRecords: ExecutionContextRecord[] = [
      {
        contextId: 'context-1',
        sessionId: 'session-1',
        rootEventId: 'event-1',
        kind: 'event-sync',
        startedAt: 101,
      },
    ];

    createRootEventRecordsMock.mockReturnValue(rootEventRecords);
    createExecutionContextRecordsMock.mockReturnValue(executionContextRecords);

    const response = await dispatchMessage('RECORDER_ROOT_EVENTS', payload);

    expect(createRootEventRecordsMock).toHaveBeenCalledWith('session-1', payload.rootEvents);
    expect(createExecutionContextRecordsMock).toHaveBeenCalledWith('session-1', payload.contexts);
    expect(sessionStore.appendRootEvents).toHaveBeenCalledWith(rootEventRecords);
    expect(sessionStore.appendExecutionContexts).toHaveBeenCalledWith(executionContextRecords);
    expect(response).toEqual({ success: true });
  });

  it('does not start recording before a root is selected', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ status: 'idle' }));

    const response = await dispatchMessage('START_RECORDING');

    expect(sessionStore.startRecording).not.toHaveBeenCalled();
    expect(sendToTabMock).not.toHaveBeenCalled();
    expect(response).toEqual({
      success: false,
      error: 'No selected target is ready for recording.',
    });
  });

  it('starts recording from a root-selected session and activates root capture', async () => {
    sessionStore.startRecording.mockResolvedValue(
      createRecordingSession({
        status: 'recording',
        targetRootLabel: 'section#app',
        targetRootSelectorPreview: 'body > section#app',
      })
    );
    sessionStore.getCurrent.mockResolvedValue(
      createRecordingSession({
        status: 'root-selected',
        targetRootLabel: 'section#app',
        targetRootSelectorPreview: 'body > section#app',
      })
    );

    const response = await dispatchMessage('START_RECORDING');

    expect(sessionStore.startRecording).toHaveBeenCalled();
    expect(sendToTabMock).toHaveBeenCalledWith(
      7,
      'ACTIVATE_ROOT_CAPTURE',
      {
        activationToken: 'token-1',
      }
    );
    expect(sessionStore.appendWindowFrames).toHaveBeenCalledWith(
      'window-1',
      [
        expect.objectContaining({
          imageUrl: 'data:image/jpeg;base64,captured',
        }),
      ]
    );
    expect(response).toEqual({
      success: true,
      session: expect.objectContaining({
        status: 'recording',
      }),
    });
  });

  it('persists recorder window updates for the active activation token', async () => {
    const payload = {
      activationToken: 'token-1',
      domTree: {
        nodeId: 'node-1',
        label: 'section#app',
        markers: [],
        children: [
          {
            nodeId: 'node-2',
            label: 'button#save',
            markers: [],
            children: [],
          },
        ],
      },
      nodes: [
        {
          id: 'event-1',
          kind: 'event',
          timestamp: 101,
          targetNodeId: 'node-1',
        },
      ],
      edges: [
        {
          sourceId: 'event-1',
          targetId: 'task-1',
          kind: 'causal',
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_WINDOW_UPDATE', payload);
    await flushMicrotasks();

    expect(sessionStore.appendWindowNodes).toHaveBeenCalledWith(
      'window-1',
      payload.nodes,
      payload.edges,
      payload.domTree
    );
    expect(sessionStore.appendWindowFrames).toHaveBeenCalledWith(
      'window-1',
      [
        expect.objectContaining({
          sourceNodeId: 'event-1',
          imageUrl: 'data:image/jpeg;base64,captured',
        }),
      ]
    );
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
    expect(response).toEqual({ success: true });
  });

  it('stores the selected target without activating capture immediately', async () => {
    sessionStore.setSelectedRoot.mockResolvedValue(
      createRecordingSession({
        status: 'root-selected',
        targetRootLabel: 'section#app',
        targetRootSelectorPreview: 'body > section#app',
      })
    );

    const response = await dispatchMessage('TARGET_SELECTED', {
      label: 'section#app',
      selectorPreview: 'body > section#app',
      activationToken: 'token-1',
    });

    expect(sendToTabMock).not.toHaveBeenCalled();
    expect(response).toEqual({
      success: true,
      session: expect.objectContaining({
        status: 'root-selected',
      }),
    });
  });

  it('stops the session when start recording cannot activate the selected root', async () => {
    sessionStore.getCurrent.mockResolvedValue(
      createRecordingSession({
        status: 'root-selected',
        targetRootLabel: 'section#app',
        targetRootSelectorPreview: 'body > section#app',
      })
    );
    sessionStore.stopCurrent.mockResolvedValue(createRecordingSession({ status: 'stopped' }));
    sendToTabMock.mockResolvedValue({
      success: false,
      error: 'No activatable target root is available on this page.',
    });

    const response = await dispatchMessage('START_RECORDING');

    expect(sessionStore.stopCurrent).toHaveBeenCalledTimes(1);
    expect(response).toEqual({
      success: false,
      error: 'No activatable target root is available on this page.',
    });
  });

  it('does not broadcast recorder window updates when the activation token is stale', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const response = await dispatchMessage('RECORDER_WINDOW_UPDATE', {
      activationToken: 'token-stale',
      nodes: [
        {
          id: 'event-1',
          kind: 'event',
          timestamp: 101,
          targetNodeId: 'node-1',
        },
      ],
      edges: [],
    });
    await flushMicrotasks();

    expect(sessionStore.appendWindowNodes).not.toHaveBeenCalled();
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('coalesces recorder window broadcasts within the same microtask turn', async () => {
    const payload = {
      activationToken: 'token-1',
      nodes: [
        {
          id: 'event-1',
          kind: 'event',
          timestamp: 101,
          targetNodeId: 'node-1',
        },
      ],
      edges: [],
    };

    const firstResponse = dispatchMessage('RECORDER_WINDOW_UPDATE', payload);
    const secondResponse = dispatchMessage('RECORDER_WINDOW_UPDATE', {
      ...payload,
      nodes: [
        {
          id: 'event-2',
          kind: 'task',
          timestamp: 102,
          label: 'setTimeout',
        },
      ],
    });

    await Promise.all([firstResponse, secondResponse]);
    await flushMicrotasks();

    expect(sessionStore.appendWindowNodes).toHaveBeenCalledTimes(2);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('ignores recorder root events from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const payload: RecorderRootEventsPayload = {
      activationToken: 'token-stale',
      rootEvents: [
        {
          eventId: 'event-1',
          type: 'click',
          timestamp: 101,
          targetNodeKey: 'node-1',
          targetLabel: 'button#save',
        },
      ],
      contexts: [
        {
          contextId: 'context-1',
          rootEventId: 'event-1',
          kind: 'event-sync',
          startedAt: 101,
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_ROOT_EVENTS', payload);

    expect(createRootEventRecordsMock).not.toHaveBeenCalled();
    expect(createExecutionContextRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendRootEvents).not.toHaveBeenCalled();
    expect(sessionStore.appendExecutionContexts).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores recorder root events after the session stops', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ status: 'stopped' }));

    const payload: RecorderRootEventsPayload = {
      activationToken: 'token-1',
      rootEvents: [
        {
          eventId: 'event-1',
          type: 'click',
          timestamp: 101,
          targetNodeKey: 'node-1',
          targetLabel: 'button#save',
        },
      ],
      contexts: [
        {
          contextId: 'context-1',
          rootEventId: 'event-1',
          kind: 'event-sync',
          startedAt: 101,
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_ROOT_EVENTS', payload);

    expect(createRootEventRecordsMock).not.toHaveBeenCalled();
    expect(createExecutionContextRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendRootEvents).not.toHaveBeenCalled();
    expect(sessionStore.appendExecutionContexts).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('persists recorder contexts for the active activation token', async () => {
    const payload: RecorderContextsPayload = {
      activationToken: 'token-1',
      contexts: [
        {
          contextId: 'context-1',
          rootEventId: 'event-1',
          kind: 'timeout',
          scheduledAt: 100,
          startedAt: 101,
        },
      ],
    };

    const executionContextRecords: ExecutionContextRecord[] = [
      {
        contextId: 'context-1',
        sessionId: 'session-1',
        rootEventId: 'event-1',
        kind: 'timeout',
        scheduledAt: 100,
        startedAt: 101,
      },
    ];

    createExecutionContextRecordsMock.mockReturnValue(executionContextRecords);

    const response = await dispatchMessage('RECORDER_CONTEXTS', payload);

    expect(createExecutionContextRecordsMock).toHaveBeenCalledWith('session-1', payload.contexts);
    expect(sessionStore.appendExecutionContexts).toHaveBeenCalledWith(executionContextRecords);
    expect(response).toEqual({ success: true });
  });

  it('persists recorder mutations for the active activation token', async () => {
    const payload: RecorderMutationsPayload = {
      activationToken: 'token-1',
      mutations: [
        {
          type: 'attributes',
          timestamp: 102,
          targetNodeKey: 'node-2',
          rootEventId: 'event-1',
          contextId: 'context-1',
          attributeName: 'data-state',
          oldValue: 'idle',
          newValue: 'busy',
        } satisfies MutationDraft,
      ],
    };

    const mutationRecords: MutationRecordLog[] = [
      {
        mutationId: 'mutation-1',
        sessionId: 'session-1',
        type: 'attributes',
        timestamp: 102,
        targetNodeId: 'node-2',
        rootEventId: 'event-1',
        contextId: 'context-1',
        attributeName: 'data-state',
        oldValue: 'idle',
        newValue: 'busy',
      },
    ];

    createMutationRecordsMock.mockReturnValue(mutationRecords);

    const response = await dispatchMessage('RECORDER_MUTATIONS', payload);

    expect(createMutationRecordsMock).toHaveBeenCalledWith('session-1', payload.mutations);
    expect(sessionStore.appendMutations).toHaveBeenCalledWith(mutationRecords);
    expect(response).toEqual({ success: true });
  });

  it('persists recorder style changes for the active activation token', async () => {
    const payload: RecorderStyleChangesPayload = {
      activationToken: 'token-1',
      styleChanges: [
        {
          timestamp: 103,
          targetNodeKey: 'node-3',
          rootEventId: 'event-1',
          contextId: 'context-1',
          source: 'style-attribute',
          property: 'display',
          oldValue: '',
          newValue: 'none',
        },
      ],
    };

    const styleChangeRecords: StyleChangeLog[] = [
      {
        styleChangeId: 'style-change-1',
        sessionId: 'session-1',
        timestamp: 103,
        targetNodeId: 'node-3',
        rootEventId: 'event-1',
        contextId: 'context-1',
        source: 'style-attribute',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
    ];

    createStyleChangeRecordsMock.mockReturnValue(styleChangeRecords);

    const response = await dispatchMessage('RECORDER_STYLE_CHANGES', payload);

    expect(createStyleChangeRecordsMock).toHaveBeenCalledWith('session-1', payload.styleChanges);
    expect(sessionStore.appendStyleChanges).toHaveBeenCalledWith(styleChangeRecords);
    expect(response).toEqual({ success: true });
  });

  it('persists stylesheet rule changes for the active activation token', async () => {
    const payload = {
      activationToken: 'token-1',
      stylesheetRuleChanges: [
        {
          timestamp: 105,
          selectorText: '.rule-diagnostic',
          ruleIndex: 0,
          source: 'insert-rule',
          property: 'color',
          oldValue: '',
          newValue: 'red',
          rootEventId: 'event-1',
          contextId: 'context-1',
        },
      ],
    };

    const stylesheetRuleRecords = [
      {
        stylesheetRuleChangeId: 'stylesheet-rule-change-1',
        sessionId: 'session-1',
        timestamp: 105,
        selectorText: '.rule-diagnostic',
        ruleIndex: 0,
        source: 'insert-rule',
        property: 'color',
        oldValue: '',
        newValue: 'red',
        rootEventId: 'event-1',
        contextId: 'context-1',
      },
    ];

    createStylesheetRuleChangeRecordsMock.mockReturnValue(stylesheetRuleRecords);

    const response = await dispatchMessage('RECORDER_STYLESHEET_RULE_CHANGES', payload);

    expect(createStylesheetRuleChangeRecordsMock).toHaveBeenCalledWith(
      'session-1',
      payload.stylesheetRuleChanges
    );
    expect(sessionStore.appendStylesheetRuleChanges).toHaveBeenCalledWith(stylesheetRuleRecords);
    expect(response).toEqual({ success: true });
  });

  it('persists computed style diffs for the active activation token', async () => {
    const payload = {
      activationToken: 'token-1',
      diffs: [
        {
          timestamp: 104,
          targetNodeKey: 'node-4',
          rootEventId: 'event-1',
          contextId: 'context-1',
          source: 'cssom-set-property',
          property: 'display',
          oldValue: '',
          newValue: 'none',
        },
      ],
    };

    const computedStyleDiffRecords = [
      {
        computedStyleDiffId: 'computed-style-diff-1',
        sessionId: 'session-1',
        timestamp: 104,
        targetNodeId: 'node-4',
        rootEventId: 'event-1',
        contextId: 'context-1',
        source: 'cssom-set-property',
        property: 'display',
        oldValue: '',
        newValue: 'none',
      },
    ];

    createComputedStyleDiffRecordsMock.mockReturnValue(computedStyleDiffRecords);

    const response = await dispatchMessage('RECORDER_COMPUTED_STYLE_DIFFS', payload);

    expect(createComputedStyleDiffRecordsMock).toHaveBeenCalledWith('session-1', payload.diffs);
    expect(sessionStore.appendComputedStyleDiffs).toHaveBeenCalledWith(computedStyleDiffRecords);
    expect(response).toEqual({ success: true });
  });

  it('ignores recorder contexts from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const payload: RecorderContextsPayload = {
      activationToken: 'token-stale',
      contexts: [
        {
          contextId: 'context-1',
          rootEventId: 'event-1',
          kind: 'event-sync',
          startedAt: 101,
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_CONTEXTS', payload);

    expect(createExecutionContextRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendExecutionContexts).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores recorder contexts after the session stops', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ status: 'stopped' }));

    const payload: RecorderContextsPayload = {
      activationToken: 'token-1',
      contexts: [
        {
          contextId: 'context-1',
          rootEventId: 'event-1',
          kind: 'event-sync',
          startedAt: 101,
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_CONTEXTS', payload);

    expect(createExecutionContextRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendExecutionContexts).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores recorder mutations from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const payload: RecorderMutationsPayload = {
      activationToken: 'token-stale',
      mutations: [
        {
          type: 'childList',
          timestamp: 103,
          targetNodeKey: 'node-3',
          addedNodeKeys: ['node-4'],
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_MUTATIONS', payload);

    expect(createMutationRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendMutations).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores recorder style changes from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const payload: RecorderStyleChangesPayload = {
      activationToken: 'token-stale',
      styleChanges: [
        {
          timestamp: 104,
          targetNodeKey: 'node-4',
          source: 'cssom-set-property',
          property: 'color',
          oldValue: '',
          newValue: 'red',
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_STYLE_CHANGES', payload);

    expect(createStyleChangeRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendStyleChanges).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores stylesheet rule changes after the session stops', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ status: 'stopped' }));

    const payload = {
      activationToken: 'token-1',
      stylesheetRuleChanges: [
        {
          timestamp: 107,
          selectorText: '.rule-diagnostic',
          ruleIndex: 0,
          source: 'insert-rule',
          property: 'color',
          oldValue: '',
          newValue: 'red',
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_STYLESHEET_RULE_CHANGES', payload);

    expect(createStylesheetRuleChangeRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendStylesheetRuleChanges).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores stylesheet rule changes from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const payload = {
      activationToken: 'token-stale',
      stylesheetRuleChanges: [
        {
          timestamp: 106,
          selectorText: '.rule-diagnostic',
          ruleIndex: 0,
          source: 'insert-rule',
          property: 'color',
          oldValue: '',
          newValue: 'red',
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_STYLESHEET_RULE_CHANGES', payload);

    expect(createStylesheetRuleChangeRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendStylesheetRuleChanges).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores computed style diffs from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const payload = {
      activationToken: 'token-stale',
      diffs: [
        {
          timestamp: 105,
          targetNodeKey: 'node-5',
          source: 'class-change',
          property: 'display',
          oldValue: 'block',
          newValue: 'none',
        },
      ],
    };

    const response = await dispatchMessage('RECORDER_COMPUTED_STYLE_DIFFS', payload);

    expect(createComputedStyleDiffRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendComputedStyleDiffs).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });

  it('ignores observed roots from a stale activation token', async () => {
    sessionStore.getCurrent.mockResolvedValue(createRecordingSession({ activationToken: 'token-current' }));

    const observedRoots: ObservedRootDraft[] = [
      {
        kind: 'selected-root',
        label: 'section#app',
        nodeCount: 3,
        rootNodeKey: 'node-1',
      },
    ];

    const response = await dispatchMessage('RECORDER_OBSERVED_ROOTS', {
      activationToken: 'token-stale',
      observedRoots,
    });

    expect(createObservedRootRecordsMock).not.toHaveBeenCalled();
    expect(sessionStore.appendObservedRoots).not.toHaveBeenCalled();
    expect(response).toEqual({ success: true });
  });
});
