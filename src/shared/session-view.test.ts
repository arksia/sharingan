import { describe, expect, it } from 'vitest';
import { buildSessionViewModel } from './session-view';
import type { SessionStatusSnapshot } from './types';

function createSnapshot(
  overrides: Partial<SessionStatusSnapshot> = {}
): SessionStatusSnapshot {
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
    ...overrides,
  };
}

describe('buildSessionViewModel', () => {
  it('describes waiting, recording, and captured states for the UI', () => {
    const idle = buildSessionViewModel(createSnapshot());
    expect(idle.stageLabel).toBe('Idle');
    expect(idle.stageTone).toBe('muted');

    const selecting = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 2,
          status: 'selecting',
          startedAt: 1,
          instrumentationHealth: 'selection-only',
        },
      })
    );
    expect(selecting.stageLabel).toBe('Selecting Root');
    expect(selecting.stageDescription).toContain('page target');

    const waitingRecorder = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 2,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
      })
    );
    expect(waitingRecorder.stageLabel).toBe('Awaiting Recorder');
    expect(waitingRecorder.scopeLabel).toBe('Target root only');

    const captured = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 2,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
        },
        recorder: {
          bootstrapped: true,
          observedRootCount: 3,
          observedNodeCount: 18,
          rootEventCount: 2,
          contextCount: 2,
          recentRootEvents: [
            {
              eventId: 'event-2',
              type: 'input',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 5, 123),
              targetLabel: 'input#name',
            },
            {
              eventId: 'event-1',
              type: 'click',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 9),
              targetLabel: 'button#save',
            },
          ],
        },
      })
    );
    expect(captured.stageLabel).toBe('Capturing Timeline');
    expect(captured.scopeLabel).toBe('1 target + 2 shadow roots');
    expect(captured.metrics[0]).toEqual({ label: 'Observed Roots', value: '3' });
    expect(captured.metrics[1]).toEqual({ label: 'Observed Nodes', value: '18' });
    expect(captured.metrics[2]).toEqual({ label: 'Root Events', value: '2' });
    expect(captured.metrics[3]).toEqual({ label: 'Contexts', value: '2' });
    expect(captured.recentRootEvents[0]).toMatchObject({
      eventId: 'event-2',
      type: 'input',
      targetLabel: 'input#name',
      timeLabel: '10:04:05.123',
    });
  });
});
