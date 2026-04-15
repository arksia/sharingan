import { generateId } from './messaging';
import { createRecordingWindowStore } from './recording-window-store';
import { RECORDER_WORKSPACE_PHASE } from './session-phase';
import type {
  DomNodeSnapshot,
  AsyncContextKind,
  ComputedStyleDiffLog,
  FlowEdge,
  FlowNode,
  ExecutionContextRecord,
  MutationRecordLog,
  ObservedRootRecord,
  RecordingWindowFrame,
  RecorderSummary,
  RootEventRecord,
  RootSelectionPayload,
  SessionRecord,
  SessionStatus,
  SessionStatusSnapshot,
  StyleChangeLog,
  StylesheetRuleChangeLog,
} from './types';

const PHASE_LABEL = RECORDER_WORKSPACE_PHASE;
const TRANSIENT_SESSION_TIMEOUT_MS = 15_000;

const CURRENT_SESSION_KEY = 'sharingan.current-session';
const CURRENT_RECORDER_KEY = 'sharingan.current-recorder-summary';

export interface SessionStoreAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

interface SessionStoreOptions {
  adapter: SessionStoreAdapter;
  now?: () => number;
  createId?: (prefix: string) => string;
}

function createChromeStorageAdapter(): SessionStoreAdapter {
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const result = await chrome.storage.local.get(key);
      return result[key] as T | undefined;
    },
    async set<T>(key: string, value: T): Promise<void> {
      await chrome.storage.local.set({ [key]: value });
    },
    async remove(key: string): Promise<void> {
      await chrome.storage.local.remove(key);
    },
  };
}

function buildSession(
  tabId: number,
  status: SessionStatus,
  now: () => number,
  createId: (prefix: string) => string,
  overrides: Partial<SessionRecord> = {}
): SessionRecord {
  return {
    sessionId: createId('session'),
    tabId,
    status,
    startedAt: now(),
    instrumentationHealth: 'selection-only',
    ...overrides,
  };
}

function createEmptyRecorderSummary(): RecorderSummary {
  return {
    bootstrapped: false,
    observedRootCount: 0,
    observedNodeCount: 0,
    rootEventCount: 0,
    contextCount: 0,
    asyncContextCount: 0,
    mutationCount: 0,
    styleChangeCount: 0,
    computedStyleDiffCount: 0,
    stylesheetRuleChangeCount: 0,
    recentAsyncContextKinds: [],
    recentRootEvents: [],
    recentMutations: [],
    recentStyleChanges: [],
    recentComputedStyleDiffs: [],
    recentStylesheetRuleChanges: [],
  };
}

function observedRootsKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.observed-roots`;
}

function rootEventsKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.root-events`;
}

function executionContextsKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.execution-contexts`;
}

function mutationsKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.mutations`;
}

function styleChangesKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.style-changes`;
}

function computedStyleDiffsKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.computed-style-diffs`;
}

function stylesheetRuleChangesKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.stylesheet-rule-changes`;
}

function sessionCollectionKeys(sessionId: string): string[] {
  return [
    observedRootsKey(sessionId),
    rootEventsKey(sessionId),
    executionContextsKey(sessionId),
    mutationsKey(sessionId),
    styleChangesKey(sessionId),
    computedStyleDiffsKey(sessionId),
    stylesheetRuleChangesKey(sessionId),
  ];
}

function buildRecentRootEvents(rootEvents: RootEventRecord[]): RecorderSummary['recentRootEvents'] {
  return rootEvents
    .slice()
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 20)
    .map((event) => ({
      eventId: event.eventId,
      type: event.type,
      timestamp: event.timestamp,
      targetLabel: event.targetLabel,
    }));
}

function buildRecentAsyncContextKinds(
  contexts: ExecutionContextRecord[]
): RecorderSummary['recentAsyncContextKinds'] {
  return contexts
    .filter(
      (context): context is ExecutionContextRecord & { kind: AsyncContextKind } =>
        context.kind !== 'event-sync'
    )
    .slice()
    .sort((left, right) => right.startedAt - left.startedAt)
    .slice(0, 20)
    .map((context) => context.kind);
}

function buildRecentMutations(
  mutations: MutationRecordLog[]
): RecorderSummary['recentMutations'] {
  return mutations
    .slice()
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 20)
    .map((mutation) => ({
      mutationId: mutation.mutationId,
      type: mutation.type,
      timestamp: mutation.timestamp,
      targetLabel: mutation.targetNodeId,
      hasAttribution: Boolean(mutation.rootEventId || mutation.contextId),
    }));
}

function buildRecentStyleChanges(
  styleChanges: StyleChangeLog[]
): RecorderSummary['recentStyleChanges'] {
  return styleChanges
    .slice()
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 20)
    .map((styleChange) => ({
      styleChangeId: styleChange.styleChangeId,
      source: styleChange.source,
      property: styleChange.property,
      timestamp: styleChange.timestamp,
      targetLabel: styleChange.targetNodeId,
      hasAttribution: Boolean(styleChange.rootEventId || styleChange.contextId),
    }));
}

function buildRecentComputedStyleDiffs(
  diffs: ComputedStyleDiffLog[]
): RecorderSummary['recentComputedStyleDiffs'] {
  return diffs
    .slice()
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 20)
    .map((diff) => ({
      computedStyleDiffId: diff.computedStyleDiffId,
      source: diff.source,
      property: diff.property,
      oldValue: diff.oldValue,
      newValue: diff.newValue,
      timestamp: diff.timestamp,
      targetLabel: diff.targetNodeId,
      hasAttribution: Boolean(diff.rootEventId || diff.contextId),
    }));
}

function buildRecentStylesheetRuleChanges(
  changes: StylesheetRuleChangeLog[]
): RecorderSummary['recentStylesheetRuleChanges'] {
  return changes
    .slice()
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 20)
    .map((change) => ({
      stylesheetRuleChangeId: change.stylesheetRuleChangeId,
      source: change.source,
      selectorText: change.selectorText,
      property: change.property,
      timestamp: change.timestamp,
      hasAttribution: Boolean(change.rootEventId || change.contextId),
    }));
}

export function createSessionStore({
  adapter,
  now = () => Date.now(),
  createId = (prefix: string) => generateId(prefix),
}: SessionStoreOptions) {
  let pending = Promise.resolve();
  const recordingWindowStore = createRecordingWindowStore({
    adapter,
    createId,
  });

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation, operation);
    pending = result.then(() => undefined, () => undefined);
    return result;
  }

  function isRecordingSession(session: SessionRecord | null): session is SessionRecord {
    return !!session && session.status === 'recording';
  }

  function recordsMatchSession<T extends { sessionId: string }>(
    records: T[],
    sessionId: string
  ): boolean {
    return records.every((record) => record.sessionId === sessionId);
  }

  async function getCurrentSession(): Promise<SessionRecord | null> {
    return (await adapter.get<SessionRecord>(CURRENT_SESSION_KEY)) ?? null;
  }

  async function setCurrentSession(session: SessionRecord | null): Promise<void> {
    if (!session) {
      await adapter.remove(CURRENT_SESSION_KEY);
      return;
    }

    await adapter.set(CURRENT_SESSION_KEY, session);
  }

  async function getRecorderSummary(): Promise<RecorderSummary> {
    const existing = await adapter.get<RecorderSummary>(CURRENT_RECORDER_KEY);
    if (!existing) {
      return createEmptyRecorderSummary();
    }
    return { ...createEmptyRecorderSummary(), ...existing };
  }

  function isExpiredTransientSession(
    session: SessionRecord,
    recorderSummary: RecorderSummary
  ): boolean {
    const elapsed = now() - session.startedAt;
    if (elapsed < TRANSIENT_SESSION_TIMEOUT_MS) {
      return false;
    }

    if (session.status === 'selecting-root' || session.status === 'root-selected') {
      return true;
    }

    return session.status === 'recording' && !recorderSummary.bootstrapped;
  }

  async function setRecorderSummary(summary: RecorderSummary): Promise<void> {
    await adapter.set(CURRENT_RECORDER_KEY, summary);
  }

  async function removeSessionCollections(sessionId: string): Promise<void> {
    await Promise.all(sessionCollectionKeys(sessionId).map((key) => adapter.remove(key)));
  }

  async function clearTransientSession(session: SessionRecord): Promise<void> {
    if (session.recordingWindowId) {
      await recordingWindowStore.finishWindow(session.recordingWindowId, now());
    }

    await setCurrentSession(null);
    await setRecorderSummary(createEmptyRecorderSummary());
    await removeSessionCollections(session.sessionId);
  }

  async function getResolvedSnapshotState(): Promise<{
    session: SessionRecord | null;
    recorder: RecorderSummary;
  }> {
    const [session, recorder] = await Promise.all([getCurrentSession(), getRecorderSummary()]);
    if (!session) {
      return {
        session: null,
        recorder,
      };
    }

    if (!isExpiredTransientSession(session, recorder)) {
      return {
        session,
        recorder,
      };
    }

    await clearTransientSession(session);
    return {
      session: null,
      recorder: createEmptyRecorderSummary(),
    };
  }

  async function getResolvedCurrentSession(): Promise<SessionRecord | null> {
    return (await getResolvedSnapshotState()).session;
  }

  return {
    async beginSelection(tabId: number): Promise<SessionRecord> {
      return enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (currentSession?.recordingWindowId && currentSession.status !== 'stopped') {
          await recordingWindowStore.finishWindow(
            currentSession.recordingWindowId,
            currentSession.stoppedAt ?? now()
          );
        }

        if (currentSession) {
          await removeSessionCollections(currentSession.sessionId);
        }

        const session = buildSession(tabId, 'selecting-root', now, createId);
        await setCurrentSession(session);
        await setRecorderSummary(createEmptyRecorderSummary());
        // Seed append-only storage for this session.
        await adapter.set(observedRootsKey(session.sessionId), [] as ObservedRootRecord[]);
        await adapter.set(rootEventsKey(session.sessionId), [] as RootEventRecord[]);
        await adapter.set(executionContextsKey(session.sessionId), [] as ExecutionContextRecord[]);
        await adapter.set(mutationsKey(session.sessionId), [] as MutationRecordLog[]);
        await adapter.set(styleChangesKey(session.sessionId), [] as StyleChangeLog[]);
        await adapter.set(computedStyleDiffsKey(session.sessionId), [] as ComputedStyleDiffLog[]);
        await adapter.set(stylesheetRuleChangesKey(session.sessionId), [] as StylesheetRuleChangeLog[]);
        return session;
      });
    },

    async setSelectedRoot(selection: RootSelectionPayload): Promise<SessionRecord | null> {
      return enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!currentSession) {
          return null;
        }

        if (currentSession.status !== 'selecting-root') {
          return null;
        }

        const nextSession: SessionRecord = {
          ...currentSession,
          status: 'root-selected',
          activationToken: selection.activationToken,
          targetRootNodeId: createId('node'),
          targetRootLabel: selection.label,
          targetRootSelectorPreview: selection.selectorPreview,
          instrumentationHealth: 'planned',
        };

        await setCurrentSession(nextSession);
        return nextSession;
      });
    },

    async startRecording(): Promise<SessionRecord | null> {
      return enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!currentSession || currentSession.status !== 'root-selected') {
          return currentSession;
        }

        const nextSession: SessionRecord = {
          ...currentSession,
          status: 'recording',
          stoppedAt: undefined,
        };

        if (
          !nextSession.recordingWindowId &&
          nextSession.targetRootNodeId &&
          nextSession.targetRootLabel &&
          nextSession.targetRootSelectorPreview
        ) {
          const recordingWindow = await recordingWindowStore.beginWindow({
            sessionId: nextSession.sessionId,
            rootNodeId: nextSession.targetRootNodeId,
            rootLabel: nextSession.targetRootLabel,
            selectorPreview: nextSession.targetRootSelectorPreview,
            startedAt: now(),
          });
          nextSession.recordingWindowId = recordingWindow.windowId;
        }

        await setCurrentSession(nextSession);
        return nextSession;
      });
    },

    async markRecorderBootstrapped(activationToken?: string): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession)) {
          return;
        }

        if (activationToken && currentSession.activationToken !== activationToken) {
          return;
        }

        const summary = await getRecorderSummary();
        await setRecorderSummary({
          ...summary,
          bootstrapped: true,
        });
      });
    },

    async appendObservedRoots(observedRoots: ObservedRootRecord[]): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || observedRoots.length === 0) {
          return;
        }

        if (!recordsMatchSession(observedRoots, currentSession.sessionId)) {
          return;
        }

        const key = observedRootsKey(currentSession.sessionId);
        const existing = (await adapter.get<ObservedRootRecord[]>(key)) ?? [];
        const next = existing.concat(observedRoots);
        const summary = await getRecorderSummary();
        const selectedRoot = observedRoots.find((root) => root.kind === 'selected-root');
        let activeSession = currentSession;

        if (
          selectedRoot &&
          currentSession.recordingWindowId &&
          currentSession.targetRootNodeId !== selectedRoot.rootNodeId
        ) {
          activeSession = {
            ...currentSession,
            targetRootNodeId: selectedRoot.rootNodeId,
            targetRootLabel: selectedRoot.label,
          };
          await recordingWindowStore.updateRoot(
            currentSession.recordingWindowId,
            selectedRoot.rootNodeId,
            selectedRoot.label
          );
          await setCurrentSession(activeSession);
        }

        await adapter.set(key, next);
        // Store derived metrics so UI reads stay cheap.
        await setRecorderSummary({
          ...summary,
          observedRootCount: next.length,
          observedNodeCount: next.reduce((total, root) => total + root.nodeCount, 0),
        });
      });
    },

    async appendRootEvents(rootEvents: RootEventRecord[]): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || rootEvents.length === 0) {
          return;
        }

        if (!recordsMatchSession(rootEvents, currentSession.sessionId)) {
          return;
        }

        const key = rootEventsKey(currentSession.sessionId);
        const existing = (await adapter.get<RootEventRecord[]>(key)) ?? [];
        const next = existing.concat(rootEvents);
        const summary = await getRecorderSummary();

        await adapter.set(key, next);
        await setRecorderSummary({
          ...summary,
          rootEventCount: next.length,
          recentRootEvents: buildRecentRootEvents(next),
        });
      });
    },

    async appendExecutionContexts(contexts: ExecutionContextRecord[]): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || contexts.length === 0) {
          return;
        }

        if (!recordsMatchSession(contexts, currentSession.sessionId)) {
          return;
        }

        const key = executionContextsKey(currentSession.sessionId);
        const existing = (await adapter.get<ExecutionContextRecord[]>(key)) ?? [];
        const next = existing.concat(contexts);
        const summary = await getRecorderSummary();

        await adapter.set(key, next);
        await setRecorderSummary({
          ...summary,
          contextCount: next.length,
          asyncContextCount: next.filter((context) => context.kind !== 'event-sync').length,
          recentAsyncContextKinds: buildRecentAsyncContextKinds(next),
        });
      });
    },

    async appendMutations(mutations: MutationRecordLog[]): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || mutations.length === 0) {
          return;
        }

        if (!recordsMatchSession(mutations, currentSession.sessionId)) {
          return;
        }

        const key = mutationsKey(currentSession.sessionId);
        const existing = (await adapter.get<MutationRecordLog[]>(key)) ?? [];
        const next = existing.concat(mutations);
        const summary = await getRecorderSummary();

        await adapter.set(key, next);
        await setRecorderSummary({
          ...summary,
          mutationCount: next.length,
          recentMutations: buildRecentMutations(next),
        });
      });
    },

    async appendStyleChanges(styleChanges: StyleChangeLog[]): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || styleChanges.length === 0) {
          return;
        }

        if (!recordsMatchSession(styleChanges, currentSession.sessionId)) {
          return;
        }

        const key = styleChangesKey(currentSession.sessionId);
        const existing = (await adapter.get<StyleChangeLog[]>(key)) ?? [];
        const next = existing.concat(styleChanges);
        const summary = await getRecorderSummary();

        await adapter.set(key, next);
        await setRecorderSummary({
          ...summary,
          styleChangeCount: next.length,
          recentStyleChanges: buildRecentStyleChanges(next),
        });
      });
    },

    async appendStylesheetRuleChanges(
      stylesheetRuleChanges: StylesheetRuleChangeLog[]
    ): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || stylesheetRuleChanges.length === 0) {
          return;
        }

        if (!recordsMatchSession(stylesheetRuleChanges, currentSession.sessionId)) {
          return;
        }

        const key = stylesheetRuleChangesKey(currentSession.sessionId);
        const existing = (await adapter.get<StylesheetRuleChangeLog[]>(key)) ?? [];
        const next = existing.concat(stylesheetRuleChanges);
        const summary = await getRecorderSummary();

        await adapter.set(key, next);
        await setRecorderSummary({
          ...summary,
          stylesheetRuleChangeCount: next.length,
          recentStylesheetRuleChanges: buildRecentStylesheetRuleChanges(next),
        });
      });
    },

    async appendComputedStyleDiffs(diffs: ComputedStyleDiffLog[]): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!isRecordingSession(currentSession) || diffs.length === 0) {
          return;
        }

        if (!recordsMatchSession(diffs, currentSession.sessionId)) {
          return;
        }

        const key = computedStyleDiffsKey(currentSession.sessionId);
        const existing = (await adapter.get<ComputedStyleDiffLog[]>(key)) ?? [];
        const next = existing.concat(diffs);
        const summary = await getRecorderSummary();

        await adapter.set(key, next);
        await setRecorderSummary({
          ...summary,
          computedStyleDiffCount: next.length,
          recentComputedStyleDiffs: buildRecentComputedStyleDiffs(next),
        });
      });
    },

    async stopCurrent(): Promise<SessionRecord | null> {
      return enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (!currentSession) {
          return null;
        }

        if (currentSession.status === 'stopped') {
          return currentSession;
        }

        const nextSession: SessionRecord = {
          ...currentSession,
          status: 'stopped',
          stoppedAt: now(),
        };

        if (nextSession.recordingWindowId && nextSession.stoppedAt) {
          await recordingWindowStore.finishWindow(nextSession.recordingWindowId, nextSession.stoppedAt);
        }

        await setCurrentSession(nextSession);
        return nextSession;
      });
    },

    async appendWindowNodes(
      windowId: string,
      nodes: FlowNode[],
      edges: FlowEdge[],
      domTree?: DomNodeSnapshot
    ): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (
          !isRecordingSession(currentSession) ||
          !currentSession.recordingWindowId ||
          currentSession.recordingWindowId !== windowId
        ) {
          return;
        }

        await recordingWindowStore.appendNodes(windowId, nodes, edges, domTree);
      });
    },

    async appendWindowFrames(
      windowId: string,
      frames: RecordingWindowFrame[]
    ): Promise<void> {
      await enqueue(async () => {
        const currentSession = await getResolvedCurrentSession();
        if (
          !isRecordingSession(currentSession) ||
          !currentSession.recordingWindowId ||
          currentSession.recordingWindowId !== windowId
        ) {
          return;
        }

        await recordingWindowStore.appendFrames(windowId, frames);
      });
    },

    async getCurrent(): Promise<SessionRecord | null> {
      return (await getResolvedSnapshotState()).session;
    },

    async getCurrentWindow() {
      const session = await getResolvedCurrentSession();
      const recordingWindow = await recordingWindowStore.getCurrentWindow();
      if (!session?.recordingWindowId || recordingWindow?.windowId !== session.recordingWindowId) {
        return null;
      }

      return recordingWindow;
    },

    async getSnapshot(): Promise<SessionStatusSnapshot> {
      const { session, recorder } = await getResolvedSnapshotState();
      const recordingWindow = await recordingWindowStore.getCurrentWindow();

      return {
        session,
        phaseLabel: PHASE_LABEL,
        recorder,
        recordingWindow:
          session?.recordingWindowId && recordingWindow?.windowId === session.recordingWindowId
            ? recordingWindow
            : null,
      };
    },
  };
}

export const sessionStore = createSessionStore({
  adapter: createChromeStorageAdapter(),
});
