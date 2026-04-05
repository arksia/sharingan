import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ExecutionContextRecord,
  ObservedRootDraft,
  RecorderRootEventsPayload,
  RootEventRecord,
  SessionRecord,
  SessionStatusSnapshot,
} from '@/shared/types';

const onMessageMock = vi.fn();
const sendToTabMock = vi.fn();
const createObservedRootRecordsMock = vi.fn();
const createRootEventRecordsMock = vi.fn();
const createExecutionContextRecordsMock = vi.fn();

const sessionStore = {
  beginSelection: vi.fn(),
  setSelectedRoot: vi.fn(),
  markRecorderBootstrapped: vi.fn(),
  appendObservedRoots: vi.fn(),
  appendRootEvents: vi.fn(),
  appendExecutionContexts: vi.fn(),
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
}));

vi.mock('@/shared/session-store', () => ({
  sessionStore,
}));

vi.mock('@/recorder/main-world', () => ({
  installMainWorldRecorder: vi.fn(),
}));

function createRecordingSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    sessionId: 'session-1',
    tabId: 7,
    status: 'recording',
    startedAt: 100,
    activationToken: 'token-1',
    instrumentationHealth: 'planned',
    ...overrides,
  };
}

function createSnapshot(): SessionStatusSnapshot {
  return {
    session: null,
    phaseLabel: 'Milestone 2 root event foundation',
    recorder: {
      bootstrapped: false,
      observedRootCount: 0,
      observedNodeCount: 0,
      rootEventCount: 0,
      contextCount: 0,
      recentRootEvents: [],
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
