import { describe, expect, it, vi } from 'vitest';
import { createEventProbe, type EventEvidence } from './event-probe';

describe('createEventProbe', () => {
  it('normalizes root events into event evidence for the runtime', () => {
    const recordEventEvidence = vi.fn();
    const target = {} as Document;

    const installRootEventListeners = vi.fn();
    const uninstallRootEventListeners = vi.fn();
    const probe = createEventProbe(
      {
        emitter: {
          emitRootEvents: vi.fn(),
        } as never,
        getActiveActivationToken: () => 'activation-1',
        getNextContextId: () => 'context-1',
        getNextRootEventId: () => 'event-1',
        nodeRegistry: {} as never,
        rootEventTypes: ['click'],
        runtime: {
          recordEventEvidence,
        },
        runtimeContextTracker: {} as never,
      },
      {
        createEventWiring: ({ onRootEvent }) => {
          onRootEvent?.(
            {
              eventId: 'event-1',
              type: 'click',
              timestamp: 101,
              targetNodeKey: 'node-button',
              targetLabel: 'button#open',
            },
            {
              contextId: 'context-1',
              rootEventId: 'event-1',
              kind: 'event-sync',
              startedAt: 101,
            }
          );

          return {
            handleRootEvent: vi.fn(),
            installRootEventListeners,
            uninstallRootEventListeners,
          };
        },
      }
    );

    probe.installRootEventListeners(target);

    expect(installRootEventListeners).toHaveBeenCalledWith(target);
    expect(recordEventEvidence).toHaveBeenCalledWith(
      'activation-1',
      {
        kind: 'event',
        eventId: 'event-1',
        contextId: 'context-1',
        eventType: 'click',
        timestamp: 101,
        targetNodeId: 'node-button',
        targetLabel: 'button#open',
      } satisfies EventEvidence
    );
    expect(recordEventEvidence.mock.calls[0]?.[1]).not.toHaveProperty('summary');
  });
});
