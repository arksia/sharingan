// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECORDER_WORKSPACE_PHASE } from '@/shared/session-phase';
import type { SessionStatusSnapshot } from '@/shared/types';

const { sendToBackgroundMock, onMessageMock } = vi.hoisted(() => ({
  sendToBackgroundMock: vi.fn(),
  onMessageMock: vi.fn(),
}));

vi.mock('@/shared/messaging', () => ({
  sendToBackground: sendToBackgroundMock,
  onMessage: onMessageMock,
}));

import PanelApp from './PanelApp';

function createSnapshot(): SessionStatusSnapshot {
  return {
    session: {
      sessionId: 'session-1',
      tabId: 7,
      status: 'recording',
      startedAt: 1,
      targetRootLabel: 'section#app',
      targetRootSelectorPreview: 'body > section#app',
      recordingWindowId: 'window-1',
      instrumentationHealth: 'partial',
    },
    phaseLabel: RECORDER_WORKSPACE_PHASE,
    recorder: {
      bootstrapped: true,
      observedRootCount: 1,
      observedNodeCount: 6,
      rootEventCount: 1,
      contextCount: 1,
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
    },
    recordingWindow: {
      windowId: 'window-1',
      sessionId: 'session-1',
      startedAt: 100,
      scope: {
        rootNodeId: 'node-root',
        rootLabel: 'section#app',
        selectorPreview: 'body > section#app',
      },
      domTree: {
        nodeId: 'node-root',
        label: 'section#app',
        markers: ['selected-root'],
        children: [
          {
            nodeId: 'node-panel',
            label: 'div.panel',
            markers: ['changed'],
            children: [],
          },
        ],
      },
      nodes: [
        {
          id: 'event-1',
          kind: 'event',
          timestamp: 100,
          targetNodeId: 'node-root',
          causeIds: [],
          attribution: 'direct',
          visibilityScore: 0,
          summary: 'click section#app',
          evidence: [],
        },
        {
          id: 'effect-1',
          kind: 'effect',
          timestamp: 110,
          targetNodeId: 'node-panel',
          causeIds: ['event-1'],
          attribution: 'direct',
          visibilityScore: 3,
          summary: 'panel became visible',
          evidence: [],
        },
        {
          id: 'motion-1',
          kind: 'motion',
          timestamp: 120,
          targetNodeId: 'node-panel',
          causeIds: ['effect-1'],
          attribution: 'direct',
          visibilityScore: 3,
          summary: 'transition: opacity, height',
          evidence: [
            {
              kind: 'motion',
              motionType: 'transition',
              properties: ['opacity', 'height'],
              durations: ['200ms'],
              delays: ['0s'],
              timingFunctions: ['ease'],
            },
          ],
        },
      ],
      edges: [
        {
          sourceId: 'event-1',
          targetId: 'effect-1',
          kind: 'causal',
        },
        {
          sourceId: 'effect-1',
          targetId: 'motion-1',
          kind: 'causal',
        },
      ],
    },
  };
}

describe('PanelApp', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    sendToBackgroundMock.mockResolvedValue(createSnapshot());
    onMessageMock.mockReturnValue(() => undefined);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
  });

  it('renders the three-column workspace and updates detail after clicking a timeline item', async () => {
    await act(async () => {
      root.render(<PanelApp />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-panel-column="dom-tree"]')).not.toBeNull();
    expect(container.querySelector('[data-panel-column="timeline"]')).not.toBeNull();
    expect(container.querySelector('[data-panel-column="detail"]')).not.toBeNull();

    const motionItem = container.querySelector<HTMLButtonElement>('[data-flow-item-id="motion-1"]');
    expect(motionItem).not.toBeNull();

    await act(async () => {
      motionItem!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(container.textContent).toContain('transition: opacity, height');
    expect(container.textContent).toContain('Motion Type');
    expect(container.textContent).toContain('Properties');
  });
});
