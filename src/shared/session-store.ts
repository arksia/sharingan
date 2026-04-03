import { generateId } from './messaging';
import type {
  ObservedRootRecord,
  RecorderSummary,
  RootSelectionPayload,
  SessionRecord,
  SessionStatus,
  SessionStatusSnapshot,
} from './types';

const PHASE_LABEL = 'Milestone 1 capture skeleton';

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
  };
}

function observedRootsKey(sessionId: string): string {
  return `sharingan.session.${sessionId}.observed-roots`;
}

export function createSessionStore({
  adapter,
  now = () => Date.now(),
  createId = (prefix: string) => generateId(prefix),
}: SessionStoreOptions) {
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
    return (await adapter.get<RecorderSummary>(CURRENT_RECORDER_KEY)) ?? createEmptyRecorderSummary();
  }

  async function setRecorderSummary(summary: RecorderSummary): Promise<void> {
    await adapter.set(CURRENT_RECORDER_KEY, summary);
  }

  return {
    async beginSelection(tabId: number): Promise<SessionRecord> {
      const session = buildSession(tabId, 'selecting', now, createId);
      await setCurrentSession(session);
      await setRecorderSummary(createEmptyRecorderSummary());
      // Seed append-only storage for this session.
      await adapter.set(observedRootsKey(session.sessionId), [] as ObservedRootRecord[]);
      return session;
    },

    async setSelectedRoot(selection: RootSelectionPayload): Promise<SessionRecord | null> {
      const currentSession = await getCurrentSession();
      if (!currentSession) {
        return null;
      }

      const nextSession: SessionRecord = {
        ...currentSession,
        status: 'recording',
        targetRootLabel: selection.label,
        targetRootSelectorPreview: selection.selectorPreview,
        instrumentationHealth: 'planned',
      };

      await setCurrentSession(nextSession);
      return nextSession;
    },

    async markRecorderBootstrapped(): Promise<void> {
      const summary = await getRecorderSummary();
      await setRecorderSummary({
        ...summary,
        bootstrapped: true,
      });
    },

    async appendObservedRoots(observedRoots: ObservedRootRecord[]): Promise<void> {
      const currentSession = await getCurrentSession();
      if (!currentSession || observedRoots.length === 0) {
        return;
      }

      const key = observedRootsKey(currentSession.sessionId);
      const existing = (await adapter.get<ObservedRootRecord[]>(key)) ?? [];
      const next = existing.concat(observedRoots);

      await adapter.set(key, next);
      // Store derived metrics so UI reads stay cheap.
      await setRecorderSummary({
        bootstrapped: (await getRecorderSummary()).bootstrapped,
        observedRootCount: next.length,
        observedNodeCount: next.reduce((total, root) => total + root.nodeCount, 0),
      });
    },

    async stopCurrent(): Promise<SessionRecord | null> {
      const currentSession = await getCurrentSession();
      if (!currentSession) {
        return null;
      }

      const nextSession: SessionRecord = {
        ...currentSession,
        status: 'stopped',
        stoppedAt: now(),
      };

      await setCurrentSession(nextSession);
      return nextSession;
    },

    async getCurrent(): Promise<SessionRecord | null> {
      return getCurrentSession();
    },

    async getSnapshot(): Promise<SessionStatusSnapshot> {
      return {
        session: await getCurrentSession(),
        phaseLabel: PHASE_LABEL,
        recorder: await getRecorderSummary(),
      };
    },
  };
}

export const sessionStore = createSessionStore({
  adapter: createChromeStorageAdapter(),
});
