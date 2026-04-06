// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { createMotionProbe, type MotionEvidence } from './motion-probe';

function defineEventProperty(target: Event, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    configurable: true,
    value,
  });
}

describe('createMotionProbe', () => {
  it('extracts transition parameters into motion evidence', () => {
    const panel = document.createElement('div');
    document.body.appendChild(panel);
    const recordMotionEvidence = vi.fn();
    const probe = createMotionProbe({
      getActiveActivationToken: () => 'activation-1',
      nodeRegistry: {
        getNodeId: () => 'node-panel',
      } as never,
      observedScope: {
        isNodeInObservedScope: () => true,
      } as never,
      runtime: {
        recordMotionEvidence,
      },
      runtimeContextTracker: {
        getCurrentStyleAttribution: () => ({
          activationToken: 'activation-1',
          rootEventId: 'event-1',
          contextId: 'context-1',
        }),
      } as never,
      targetWindow: {
        getComputedStyle: vi.fn(() => ({
          transitionProperty: 'height, opacity',
          transitionDuration: '240ms, 180ms',
          transitionDelay: '40ms, 0ms',
          transitionTimingFunction: 'ease, ease-out',
          animationName: 'none',
          animationDuration: '0s',
          animationDelay: '0s',
          animationIterationCount: '1',
          animationFillMode: 'none',
        })),
      } as never,
    });

    probe.installRootListeners(document);

    const transitionEvent = new Event('transitionrun', { bubbles: true });
    defineEventProperty(transitionEvent, 'propertyName', 'height');
    panel.dispatchEvent(transitionEvent);

    expect(recordMotionEvidence).toHaveBeenCalledWith(
      'activation-1',
      {
        kind: 'motion',
        motionType: 'transition',
        timestamp: expect.any(Number),
        targetNodeId: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-1',
        trigger: 'transitionrun',
        properties: ['height', 'opacity'],
        durations: ['240ms', '180ms'],
        delays: ['40ms', '0ms'],
        timingFunctions: ['ease', 'ease-out'],
      } satisfies MotionEvidence
    );
  });

  it('extracts animation parameters into motion evidence', () => {
    const panel = document.createElement('div');
    document.body.appendChild(panel);
    const recordMotionEvidence = vi.fn();
    const probe = createMotionProbe({
      getActiveActivationToken: () => 'activation-2',
      nodeRegistry: {
        getNodeId: () => 'node-panel',
      } as never,
      observedScope: {
        isNodeInObservedScope: () => true,
      } as never,
      runtime: {
        recordMotionEvidence,
      },
      runtimeContextTracker: {
        getCurrentStyleAttribution: () => ({
          activationToken: 'activation-2',
          rootEventId: 'event-2',
          contextId: 'context-2',
        }),
      } as never,
      targetWindow: {
        getComputedStyle: vi.fn(() => ({
          transitionProperty: 'all',
          transitionDuration: '0s',
          transitionDelay: '0s',
          transitionTimingFunction: 'ease',
          animationName: 'panel-enter',
          animationDuration: '300ms',
          animationDelay: '20ms',
          animationIterationCount: '1',
          animationFillMode: 'both',
        })),
      } as never,
    });

    probe.installRootListeners(document);

    const animationEvent = new Event('animationstart', { bubbles: true });
    defineEventProperty(animationEvent, 'animationName', 'panel-enter');
    panel.dispatchEvent(animationEvent);

    expect(recordMotionEvidence).toHaveBeenCalledWith(
      'activation-2',
      {
        kind: 'motion',
        motionType: 'animation',
        timestamp: expect.any(Number),
        targetNodeId: 'node-panel',
        rootEventId: 'event-2',
        contextId: 'context-2',
        trigger: 'animationstart',
        animationName: 'panel-enter',
        durations: ['300ms'],
        delays: ['20ms'],
        iterationCount: '1',
        fillMode: 'both',
      } satisfies MotionEvidence
    );
  });
});
