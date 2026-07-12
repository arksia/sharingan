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

function createSnapshot(
  overrides: Partial<SessionStatusSnapshot> = {}
): SessionStatusSnapshot {
  return {
    session: {
      sessionId: 'session-1',
      tabId: 7,
      status: 'stopped',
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
            children: [
              {
                nodeId: 'node-copy',
                label: 'span.copy',
                markers: [],
                children: [],
              },
            ],
          },
        ],
      },
      frames: [],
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
          id: 'style-1',
          kind: 'style-change',
          timestamp: 105,
          targetNodeId: 'node-panel',
          causeIds: ['event-1'],
          attribution: 'direct',
          visibilityScore: 1,
          summary: 'style:class-change:class',
          evidence: [
            {
              kind: 'style-change',
              property: 'class',
              source: 'class-change',
              oldValue: 'panel',
              newValue: 'panel is-open',
            },
          ],
        },
        {
          id: 'effect-1',
          kind: 'effect',
          timestamp: 110,
          targetNodeId: 'node-panel',
          causeIds: ['style-1'],
          attribution: 'direct',
          visibilityScore: 3,
          summary: 'panel became visible',
          evidence: [
            {
              kind: 'computed-style',
              property: 'margin-top',
              source: 'class-change',
              beforeValue: '0px',
              afterValue: '12px',
            },
          ],
        },
        {
          id: 'motion-1',
          kind: 'motion',
          timestamp: 120,
          targetNodeId: 'node-panel',
          causeIds: ['effect-1'],
          attribution: 'direct',
          visibilityScore: 3,
          summary: 'transition: margin-top',
          evidence: [
            {
              kind: 'motion',
              motionType: 'transition',
              properties: ['margin-top'],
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
          targetId: 'style-1',
          kind: 'causal',
        },
        {
          sourceId: 'style-1',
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
    ...overrides,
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

  function getButton(label: string): HTMLButtonElement | undefined {
    return Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes(label)
    );
  }

  it('shows the idle state before a root is selected', async () => {
    sendToBackgroundMock.mockResolvedValueOnce(
      createSnapshot({
        session: null,
        recordingWindow: null,
      })
    );

    await act(async () => {
      root.render(<PanelApp />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Choose a page target to begin recorder setup.');
    expect(container.textContent).not.toContain('The target is selected. Start recording when you are ready.');
    expect(getButton('Pick Target')?.disabled).toBe(false);
    expect(getButton('Start Recording')?.disabled).toBe(true);
    expect(getButton('Stop')?.disabled).toBe(true);
  });

  it('shows the root-selected state after target pick and before recording', async () => {
    sendToBackgroundMock.mockResolvedValueOnce(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 7,
          status: 'root-selected',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
        recordingWindow: null,
      })
    );

    await act(async () => {
      root.render(<PanelApp />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Ready To Record');
    expect(container.textContent).toContain('The target is selected. Start recording when you are ready.');
    expect(container.textContent).not.toContain('The recording window has not been created yet.');
    expect(getButton('Pick Target')?.disabled).toBe(false);
    expect(getButton('Start Recording')?.disabled).toBe(false);
    expect(getButton('Stop')?.disabled).toBe(false);
  });

  it('renders derived class-change details after clicking a timeline item', async () => {
    await act(async () => {
      root.render(<PanelApp />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector('.workspace-meta-strip')).toBeNull();
    const headerMeta = container.querySelector('[data-header-meta]');
    expect(headerMeta).not.toBeNull();
    expect(headerMeta?.textContent).toContain('Target Root');
    expect(headerMeta?.textContent).toContain('section#app');
    expect(headerMeta?.textContent).toContain('body > section#app');
    expect(headerMeta?.textContent).toContain('Visible Effects');
    expect(headerMeta?.textContent).toContain('1');
    expect(headerMeta?.textContent).toContain('Motion Nodes');
    expect(headerMeta?.textContent).toContain('Total Nodes');
    expect(container.textContent).toContain('Pick Target');
    expect(container.textContent).toContain('Start Recording');
    expect(container.textContent).toContain('Stop');

    expect(container.querySelector('[data-panel-section="timeline"]')).not.toBeNull();
    expect(container.querySelector('[data-review-filmstrip]')).not.toBeNull();
    expect(container.textContent).toContain('Changes');
    expect(container.querySelector('[data-panel-column="dom-tree"]')).not.toBeNull();
    expect(container.querySelector('[data-panel-column="detail"]')).not.toBeNull();

    const classChangeItem = container.querySelector<HTMLButtonElement>('[data-flow-item-id="style-1"]');
    expect(classChangeItem).not.toBeNull();

    await act(async () => {
      classChangeItem!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Derived');
    expect(container.textContent).toContain('Direct Changes');
    expect(container.textContent).toContain('Derived Changes');
    expect(container.textContent).toContain('Frame Context');
    expect(container.textContent).toContain('Start');
    expect(container.textContent).toContain('panel became visible');
    expect(container.textContent).toContain('Computed Style');
    expect(container.textContent).toContain('margin-top');
    expect(container.textContent).toContain('0px');
    expect(container.textContent).toContain('12px');
    expect(container.textContent).toContain('Derived Results');
    expect(container.textContent).toContain('Derived From Class Change');
    expect(container.textContent).toContain('span.copy');
  });

  it('sends devtools recorder commands from the header controls', async () => {
    sendToBackgroundMock.mockResolvedValueOnce(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 7,
          status: 'root-selected',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
        recordingWindow: null,
      })
    );

    await act(async () => {
      root.render(<PanelApp />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const startButton = getButton('Start Recording');
    expect(startButton).not.toBeUndefined();

    await act(async () => {
      startButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(sendToBackgroundMock).toHaveBeenCalledWith('START_RECORDING');
  });

  it('refreshes the snapshot after start recording when no push update arrives', async () => {
    sendToBackgroundMock
      .mockResolvedValueOnce(
        createSnapshot({
          session: {
            sessionId: 'session-1',
            tabId: 7,
            status: 'root-selected',
            startedAt: 1,
            targetRootLabel: 'section#app',
            targetRootSelectorPreview: 'body > section#app',
            instrumentationHealth: 'planned',
          },
          recordingWindow: null,
        })
      )
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce(
        createSnapshot({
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
        })
      );

    await act(async () => {
      root.render(<PanelApp />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const startButton = getButton('Start Recording');
    expect(startButton).not.toBeUndefined();

    await act(async () => {
      startButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sendToBackgroundMock).toHaveBeenNthCalledWith(1, 'GET_SESSION_STATUS');
    expect(sendToBackgroundMock).toHaveBeenNthCalledWith(2, 'START_RECORDING');
    expect(sendToBackgroundMock).toHaveBeenNthCalledWith(3, 'GET_SESSION_STATUS');
    expect(container.textContent).toContain('Recording');
    expect(container.textContent).not.toContain('transition: margin-top');
  });
});
