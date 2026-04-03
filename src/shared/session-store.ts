import { generateId } from './messaging';
import type {
  RootSelectionPayload,
  SessionRecord,
  SessionStatus,
  SessionStatusSnapshot,
} from './types';

const PHASE_LABEL = 'Phase 0 cleanup shell';

let currentSession: SessionRecord | null = null;

function buildSession(
  tabId: number,
  status: SessionStatus,
  overrides: Partial<SessionRecord> = {}
): SessionRecord {
  return {
    sessionId: generateId('session'),
    tabId,
    status,
    startedAt: Date.now(),
    instrumentationHealth: 'selection-only',
    ...overrides,
  };
}

export const sessionStore = {
  async beginSelection(tabId: number): Promise<SessionRecord> {
    currentSession = buildSession(tabId, 'selecting');
    return currentSession;
  },

  async setSelectedRoot(selection: RootSelectionPayload): Promise<SessionRecord | null> {
    if (!currentSession) {
      return null;
    }

    currentSession = {
      ...currentSession,
      status: 'recording',
      targetRootLabel: selection.label,
      targetRootSelectorPreview: selection.selectorPreview,
      instrumentationHealth: 'planned',
    };

    return currentSession;
  },

  async stopCurrent(): Promise<SessionRecord | null> {
    if (!currentSession) {
      return null;
    }

    currentSession = {
      ...currentSession,
      status: 'stopped',
      stoppedAt: Date.now(),
    };

    return currentSession;
  },

  async getCurrent(): Promise<SessionRecord | null> {
    return currentSession;
  },

  async getSnapshot(): Promise<SessionStatusSnapshot> {
    return {
      session: currentSession,
      phaseLabel: PHASE_LABEL,
    };
  },
};
