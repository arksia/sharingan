import { describe, expect, it } from 'vitest';
import { createTranslator } from './i18n';
import { RECORDER_WORKSPACE_PHASE } from './session-phase';
import { buildSessionViewModel } from './session-view';
import type { SessionStatusSnapshot } from './types';

function createSnapshot(
  overrides: Partial<SessionStatusSnapshot> = {}
): SessionStatusSnapshot {
  return {
    session: null,
    phaseLabel: RECORDER_WORKSPACE_PHASE,
    recorder: {
      bootstrapped: false,
      observedRootCount: 0,
      observedNodeCount: 0,
      rootEventCount: 0,
      contextCount: 0,
      asyncContextCount: 0,
      mutationCount: 0,
      styleChangeCount: 0,
      computedStyleDiffCount: 0,
      recentAsyncContextKinds: [],
      recentRootEvents: [],
      recentMutations: [],
      recentStyleChanges: [],
      recentComputedStyleDiffs: [],
    },
    ...overrides,
  };
}

function createRecordingWindow() {
  return {
    windowId: 'window-1',
    sessionId: 'session-1',
    startedAt: Date.UTC(2024, 0, 1, 10, 4, 0, 0),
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
          nodeId: 'node-button',
          label: 'button#save',
          markers: [],
          children: [],
        },
        {
          nodeId: 'node-panel',
          label: 'div.panel',
          markers: ['changed'],
          children: [],
        },
        {
          nodeId: 'node-banner',
          label: 'div.banner',
          markers: ['changed'],
          children: [],
        },
      ],
    },
    frames: [],
    nodes: [
      {
        id: 'event-1',
        kind: 'event',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 0),
        targetNodeId: 'node-button',
        causeIds: [],
        attribution: 'direct',
        visibilityScore: 0,
        summary: 'click button#save',
        evidence: [],
      },
      {
        id: 'style-1',
        kind: 'style-change',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 120),
        targetNodeId: 'node-panel',
        causeIds: ['event-1'],
        attribution: 'direct',
        visibilityScore: 1,
        summary: 'opacity: 0 -> 1',
        evidence: [
          {
            kind: 'style-change',
            timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 120),
            targetNodeId: 'node-panel',
            source: 'inline-style',
            property: 'opacity',
            oldValue: '0',
            newValue: '1',
          },
        ],
      },
      {
        id: 'effect-1',
        kind: 'effect',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 180),
        targetNodeId: 'node-panel',
        causeIds: ['style-1'],
        attribution: 'direct',
        visibilityScore: 3,
        summary: 'panel became visible',
        evidence: [
          {
            kind: 'style-change',
            timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 120),
            targetNodeId: 'node-panel',
            source: 'inline-style',
            property: 'opacity',
            oldValue: '0',
            newValue: '1',
          },
          {
            kind: 'computed-style',
            timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 150),
            targetNodeId: 'node-panel',
            source: 'inline-style',
            property: 'opacity',
            beforeValue: '0',
            afterValue: '1',
          },
        ],
      },
      {
        id: 'motion-1',
        kind: 'motion',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 240),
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
            durations: ['200ms', '200ms'],
            delays: ['0s', '0s'],
            timingFunctions: ['ease'],
          },
        ],
      },
      {
        id: 'effect-2',
        kind: 'effect',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 2, 0),
        targetNodeId: 'node-banner',
        causeIds: ['event-1'],
        attribution: 'inferred',
        visibilityScore: 2,
        summary: 'banner text changed',
        evidence: [],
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
      {
        sourceId: 'event-1',
        targetId: 'effect-2',
        kind: 'causal',
      },
    ],
  } as NonNullable<SessionStatusSnapshot['recordingWindow']>;
}

function createEventOnlyRecordingWindow() {
  const recordingWindow = createRecordingWindow();

  return {
    ...recordingWindow,
    nodes: [
      {
        id: 'event-1',
        kind: 'event',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 0),
        targetNodeId: 'node-button',
        causeIds: [],
        attribution: 'direct',
        visibilityScore: 0,
        summary: 'click button#save',
        evidence: [],
      },
      {
        id: 'task-1',
        kind: 'task',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 80),
        targetNodeId: 'node-button',
        causeIds: ['event-1'],
        attribution: 'direct',
        visibilityScore: 0,
        summary: 'promise: then',
        evidence: [],
      },
      {
        id: 'dom-change-1',
        kind: 'dom-change',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 160),
        targetNodeId: 'node-panel',
        causeIds: ['task-1'],
        attribution: 'direct',
        visibilityScore: 1,
        summary: 'dom-change: childList',
        evidence: [],
      },
    ],
    edges: [
      {
        sourceId: 'event-1',
        targetId: 'task-1',
        kind: 'causal',
      },
      {
        sourceId: 'task-1',
        targetId: 'dom-change-1',
        kind: 'causal',
      },
    ],
  } as NonNullable<SessionStatusSnapshot['recordingWindow']>;
}

function createClassChangeRecordingWindow() {
  const recordingWindow = createRecordingWindow();

  return {
    ...recordingWindow,
    nodes: [
      {
        id: 'event-1',
        kind: 'event',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 0),
        targetNodeId: 'node-panel',
        causeIds: [],
        attribution: 'direct',
        visibilityScore: 0,
        summary: 'click div.panel',
        evidence: [],
      },
      {
        id: 'style-1',
        kind: 'style-change',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 40),
        targetNodeId: 'node-panel',
        causeIds: ['event-1'],
        attribution: 'direct',
        visibilityScore: 1,
        summary: 'style:class-change:class',
        evidence: [
          {
            kind: 'style-change',
            timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 40),
            targetNodeId: 'node-panel',
            source: 'class-change',
            property: 'class',
            oldValue: 'panel base',
            newValue: 'panel base is-open is-focused',
          },
        ],
      },
      {
        id: 'effect-1',
        kind: 'effect',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 80),
        targetNodeId: 'node-panel',
        causeIds: ['style-1'],
        attribution: 'direct',
        visibilityScore: 3,
        summary: 'panel entered',
        evidence: [
          {
            kind: 'computed-style',
            timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 70),
            targetNodeId: 'node-panel',
            source: 'class-change',
            property: 'margin-top',
            beforeValue: '0px',
            afterValue: '12px',
          },
          {
            kind: 'computed-style',
            timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 70),
            targetNodeId: 'node-panel',
            source: 'class-change',
            property: 'transform',
            beforeValue: 'none',
            afterValue: 'translateY(8px)',
          },
        ],
      },
      {
        id: 'motion-1',
        kind: 'motion',
        timestamp: Date.UTC(2024, 0, 1, 10, 4, 1, 110),
        targetNodeId: 'node-panel',
        causeIds: ['effect-1'],
        attribution: 'direct',
        visibilityScore: 3,
        summary: 'transition: margin-top, transform',
        evidence: [
          {
            kind: 'motion',
            motionType: 'transition',
            properties: ['margin-top', 'transform'],
            durations: ['200ms', '200ms'],
            delays: ['0s', '0s'],
            timingFunctions: ['ease', 'ease'],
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
  } as NonNullable<SessionStatusSnapshot['recordingWindow']>;
}

describe('buildSessionViewModel', () => {
  it('describes review workspace states for the devtools workflow', () => {
    const translator = createTranslator('en');
    const idle = buildSessionViewModel(createSnapshot(), translator);
    expect(idle.stageLabel).toBe('Idle');
    expect(idle.stageTone).toBe('muted');

    const picking = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 2,
          status: 'selecting-root',
          startedAt: 1,
          instrumentationHealth: 'selection-only',
        },
      }),
      translator
    );
    expect(picking.stageLabel).toBe('Picking Target');
    expect(picking.stageDescription).toContain('target element');

    const rootSelected = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 2,
          status: 'root-selected',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
      }),
      translator
    );
    expect(rootSelected.stageLabel).toBe('Ready To Record');
    expect(rootSelected.scopeLabel).toBe('Target root only');

    const recording = buildSessionViewModel(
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
          contextCount: 5,
          asyncContextCount: 3,
          recentAsyncContextKinds: ['promise-then', 'timeout', 'microtask'],
          recentRootEvents: [],
          recentMutations: [],
          recentStyleChanges: [],
          recentComputedStyleDiffs: [],
        },
      }),
      translator
    );

    expect(recording.stageLabel).toBe('Recording');
    expect(recording.phaseLabel).toBe('Recorder workspace');
    expect(recording.sessionStatusLabel).toBe('Recording');
    expect(recording.scopeLabel).toBe('1 target + 2 shadow roots');
    expect(recording.recorderLabel).toBe('Main World connected');

    const stopped = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-1',
          tabId: 2,
          status: 'stopped',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
        },
        recordingWindow: createRecordingWindow(),
      }),
      translator
    );

    expect(stopped.stageLabel).toBe('Session Stopped');
    expect(stopped.stageDescription).toContain('Capture is paused');
  });

  it('localizes session view strings for zh-CN', () => {
    const translator = createTranslator('zh-CN');
    const localized = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-2',
          tabId: 3,
          status: 'root-selected',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
        recorder: {
          bootstrapped: true,
          observedRootCount: 2,
          observedNodeCount: 7,
          rootEventCount: 1,
          contextCount: 2,
          asyncContextCount: 1,
          recentAsyncContextKinds: ['raf'],
          recentRootEvents: [],
          recentMutations: [],
          recentStyleChanges: [],
          recentComputedStyleDiffs: [],
        },
      }),
      translator
    );

    expect(localized.phaseLabel).toBe('录制工作区');
    expect(localized.stageLabel).toBe('准备录制');
    expect(localized.sessionStatusLabel).toBe('准备录制');
    expect(localized.scopeLabel).toBe('1 个目标 + 1 个 shadow root');
  });

  it('builds a filmstrip review timeline with a single changes track', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-1',
          tabId: 6,
          status: 'stopped',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
          recordingWindowId: 'window-1',
        },
        recordingWindow: createRecordingWindow(),
      }),
      translator
    );

    expect(view.windowSummary).toMatchObject({
      visibleEffectCount: '2',
      motionCount: '1',
      totalNodeCount: '5',
    });
    expect(view.timeline.trackLabel).toBe('Changes');
    expect(view.timeline.frames).toHaveLength(4);
    expect(view.timeline.items.map((item) => item.id)).toEqual([
      'effect-2',
      'motion-1',
      'effect-1',
      'style-1',
    ]);
    expect(view.timeline.startTimeLabel).toBe('10:04:01.000');
    expect(view.timeline.endTimeLabel).toBe('10:04:02.000');
    expect(view.domTree?.root.label).toBe('section#app');
    expect(view.domTree?.root.children).toHaveLength(3);
  });

  it('falls back to structural change points when no visible change nodes were detected', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-1b',
          tabId: 16,
          status: 'stopped',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
          recordingWindowId: 'window-1',
        },
        recordingWindow: createEventOnlyRecordingWindow(),
      }),
      translator
    );

    expect(view.timeline.items.map((item) => item.id)).toEqual(['dom-change-1']);
    expect(view.timeline.frames).toHaveLength(2);
  });

  it('filters the flow timeline by selected DOM node and keeps upstream causes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-2',
          tabId: 7,
          status: 'stopped',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
          recordingWindowId: 'window-1',
        },
        recordingWindow: createRecordingWindow(),
      }),
      translator,
      {
        selectedNodeId: 'node-panel',
      }
    );

    expect(view.domTree?.selectedNodeId).toBe('node-panel');
    expect(view.timeline.title).toBe('Changes');
    expect(view.timeline.items.map((item) => item.id)).toEqual(['motion-1', 'effect-1', 'style-1']);
  });

  it('builds value changes for motion items from their causal chain and highlights related dom nodes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-3',
          tabId: 8,
          status: 'stopped',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
          recordingWindowId: 'window-1',
        },
        recordingWindow: createRecordingWindow(),
      }),
      translator,
      {
        selectedFlowNodeId: 'motion-1',
      }
    );

    expect(view.detailPane.title).toBe('transition: opacity, height');
    expect(view.detailPane.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'opacity',
          before: '0',
          after: '1',
          source: 'inline-style',
        }),
      ])
    );
    const panelNode = view.domTree?.root.children.find((node) => node.nodeId === 'node-panel');
    expect(panelNode?.markers).toEqual(expect.arrayContaining(['active-target', 'changed']));
  });

  it('shows recording-window empty states when no window is available', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-4',
          tabId: 9,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
      }),
      translator
    );

    expect(view.domTree).toBeNull();
    expect(view.timeline.emptyLabel).toBe('Capturing a review window for the selected target.');
    expect(view.detailPane.emptyLabel).toBe('Select a timeline item to inspect it.');
  });

  it('keeps the review workspace frozen until recording stops', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-live',
          tabId: 9,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
          recordingWindowId: 'window-1',
        },
        recordingWindow: createRecordingWindow(),
      }),
      translator
    );

    expect(view.timeline.items).toEqual([]);
    expect(view.timeline.frames).toEqual([]);
    expect(view.domTree).toBeNull();
    expect(view.timeline.emptyLabel).toBe('Capturing a review window for the selected target.');
  });

  it('uses the root-selected guidance as the empty timeline label before recording starts', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-4b',
          tabId: 10,
          status: 'root-selected',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'planned',
        },
      }),
      translator
    );

    expect(view.timeline.emptyLabel).toBe('The target is selected. Start recording when you are ready.');
  });

  it('compresses class changes into added and removed tokens', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-5',
          tabId: 10,
          status: 'stopped',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
          recordingWindowId: 'window-1',
        },
        recordingWindow: createClassChangeRecordingWindow(),
      }),
      translator,
      {
        selectedFlowNodeId: 'style-1',
      }
    );

    expect(view.detailPane.changes).toEqual([
      {
        property: 'class',
        before: '',
        after: '',
        source: 'class-change',
        addedTokens: ['is-focused', 'is-open'],
        removedTokens: [],
      },
      {
        property: 'margin-top',
        before: '0px',
        after: '12px',
        source: 'class-change',
        derivationLabel: 'Computed Style',
      },
      {
        property: 'transform',
        before: 'none',
        after: 'translateY(8px)',
        source: 'class-change',
        derivationLabel: 'Computed Style',
      },
    ]);
    expect(view.detailPane.derivedResults).toEqual([
      {
        kindLabel: 'Visible Effect',
        summary: 'panel entered',
        derivationLabel: 'Derived From Class Change',
      },
      {
        kindLabel: 'Motion',
        summary: 'transition: margin-top, transform',
        derivationLabel: 'Derived From Class Change',
      },
    ]);
  });
});
