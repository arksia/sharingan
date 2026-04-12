import { describe, expect, it, vi } from 'vitest';
import { persistRecordingWindowUpdate } from './recording-window';
import type { SessionRecord } from '@/shared/types';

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

describe('persistRecordingWindowUpdate', () => {
  it('appends flow nodes into the active recording window for the matching activation token', async () => {
    const appendWindowNodes = vi.fn().mockResolvedValue(undefined);

    const handled = await persistRecordingWindowUpdate({
      payload: {
        activationToken: 'token-1',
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
      },
      session: createRecordingSession(),
      sessionStore: {
        appendWindowNodes,
      },
    });

    expect(appendWindowNodes).toHaveBeenCalledWith(
      'window-1',
      [
        expect.objectContaining({
          id: 'event-1',
          kind: 'event',
        }),
      ],
      [
        expect.objectContaining({
          sourceId: 'event-1',
          targetId: 'task-1',
        }),
      ],
      undefined
    );
    expect(handled).toBe(true);
  });

  it('ignores window updates from a stale activation token', async () => {
    const appendWindowNodes = vi.fn().mockResolvedValue(undefined);

    const handled = await persistRecordingWindowUpdate({
      payload: {
        activationToken: 'token-stale',
        nodes: [
          {
            id: 'event-1',
            kind: 'event',
            timestamp: 101,
          },
        ],
        edges: [],
      },
      session: createRecordingSession(),
      sessionStore: {
        appendWindowNodes,
      },
    });

    expect(appendWindowNodes).not.toHaveBeenCalled();
    expect(handled).toBe(false);
  });
});
