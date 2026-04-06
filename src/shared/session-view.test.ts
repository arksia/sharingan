import { describe, expect, it } from 'vitest';
import { createTranslator } from './i18n';
import { buildSessionViewModel } from './session-view';
import type { RecorderSummary, SessionStatusSnapshot } from './types';

function createSnapshot(
  overrides: Partial<SessionStatusSnapshot> = {}
): SessionStatusSnapshot {
  return {
    session: null,
    phaseLabel: 'Milestone 3 async context propagation',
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
        evidence: [],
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
        evidence: [],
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

describe('buildSessionViewModel', () => {
  it('describes waiting, recording, and captured states for the UI', () => {
    const translator = createTranslator('en');
    const idle = buildSessionViewModel(createSnapshot(), translator);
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
      }),
      translator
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
      }),
      translator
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
          contextCount: 5,
          asyncContextCount: 3,
          recentAsyncContextKinds: ['promise-then', 'timeout', 'microtask'],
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
      }),
      translator
    );
    expect(captured.stageLabel).toBe('Capturing Timeline');
    expect(captured.phaseLabel).toBe('Milestone 3 async context propagation');
    expect(captured.sessionStatusLabel).toBe('Recording');
    expect(captured.scopeLabel).toBe('1 target + 2 shadow roots');
    expect(captured.metrics[0]).toEqual({ label: 'Observed Roots', value: '3' });
    expect(captured.metrics[1]).toEqual({ label: 'Observed Nodes', value: '18' });
    expect(captured.metrics[2]).toEqual({ label: 'Root Events', value: '2' });
    expect(captured.metrics[3]).toEqual({ label: 'Contexts', value: '5' });
    expect(captured.recentRootEvents[0]).toMatchObject({
      eventId: 'event-2',
      type: 'input',
      targetLabel: 'input#name',
      timeLabel: '10:04:05.123',
    });
    expect(captured.asyncSummary).toEqual({
      asyncContextCount: '3',
      totalContextCount: '5',
      recentKinds: ['Promise.then', 'setTimeout', 'queueMicrotask'],
      stateLabel: 'Async propagation observed',
      note:
        'First-hop async evidence is shown here. Matching DOM mutations appear below when attribution is available.',
    });
    expect(captured.signalSummary.rootEvents).toEqual([
      {
        eventId: 'event-2',
        type: 'input',
        targetLabel: 'input#name',
        timeLabel: '10:04:05.123',
      },
      {
        eventId: 'event-1',
        type: 'click',
        targetLabel: 'button#save',
        timeLabel: '10:04:01.009',
      },
    ]);
    expect(captured.signalSummary.asyncKinds).toEqual([
      'Promise.then',
      'setTimeout',
      'queueMicrotask',
    ]);
  });

  it('localizes session view strings for zh-CN', () => {
    const translator = createTranslator('zh-CN');
    const localized = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-2',
          tabId: 3,
          status: 'recording',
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
        },
      }),
      translator
    );

    expect(localized.phaseLabel).toBe('里程碑 3 异步上下文传播');
    expect(localized.stageLabel).toBe('正在采集时间线');
    expect(localized.sessionStatusLabel).toBe('记录中');
    expect(localized.scopeLabel).toBe('1 个目标 + 1 个 shadow root');
    expect(localized.metrics[0].label).toBe('Observed Roots');
    expect(localized.asyncSummary.recentKinds).toEqual(['requestAnimationFrame']);
  });

  it('builds mutation diagnostics for recent recorder changes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        phaseLabel: 'Milestone 4 mutation attribution foundation',
        session: {
          sessionId: 'session-3',
          tabId: 4,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
        },
        recorder: {
          bootstrapped: true,
          observedRootCount: 1,
          observedNodeCount: 8,
          rootEventCount: 1,
          contextCount: 2,
          asyncContextCount: 1,
          mutationCount: 3,
          recentAsyncContextKinds: ['timeout'],
          recentRootEvents: [],
          recentMutations: [
            {
              mutationId: 'mutation-3',
              type: 'attributes',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 9, 456),
              targetLabel: 'node-3',
              hasAttribution: false,
            },
            {
              mutationId: 'mutation-2',
              type: 'childList',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 8, 222),
              targetLabel: 'node-2',
              hasAttribution: true,
            },
          ],
        },
      }),
      translator
    );

    expect(view.phaseLabel).toBe('Milestone 4 mutation attribution foundation');
    expect(view.metrics[4]).toEqual({ label: 'Mutations', value: '3' });
    expect(view.mutationSummary).toEqual({
      mutationCount: '3',
      attributedCount: '1',
      stateLabel: 'Mutation attribution active',
      note: 'DOM mutations are captured within the selected scope. Style causality is still pending.',
      recentMutations: [
        {
          mutationId: 'mutation-3',
          typeLabel: 'attributes',
          targetLabel: 'node-3',
          timeLabel: '10:04:09.456',
          attributionLabel: 'Unattributed',
        },
        {
          mutationId: 'mutation-2',
          typeLabel: 'childList',
          targetLabel: 'node-2',
          timeLabel: '10:04:08.222',
          attributionLabel: 'Attributed',
        },
      ],
    });
  });

  it('builds style diagnostics for recent recorder changes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        phaseLabel: 'Milestone 5 style causality foundation',
        session: {
          sessionId: 'session-4',
          tabId: 5,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
        },
        recorder: {
          bootstrapped: true,
          observedRootCount: 1,
          observedNodeCount: 9,
          rootEventCount: 1,
          contextCount: 2,
          asyncContextCount: 1,
          mutationCount: 2,
          styleChangeCount: 3,
          recentAsyncContextKinds: ['message-channel'],
          recentRootEvents: [],
          recentMutations: [],
          recentStyleChanges: [
            {
              styleChangeId: 'style-change-3',
              source: 'cssom-set-property',
              property: 'color',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 10, 123),
              targetLabel: 'node-3',
              hasAttribution: false,
            },
            {
              styleChangeId: 'style-change-2',
              source: 'class-change',
              property: 'class',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 9, 111),
              targetLabel: 'node-2',
              hasAttribution: true,
            },
          ],
        },
      }),
      translator
    );

    expect(view.phaseLabel).toBe('Milestone 5 style causality foundation');
    expect(view.metrics[5]).toEqual({ label: 'Style Changes', value: '3' });
    expect(view.styleSummary).toEqual({
      styleChangeCount: '3',
      attributedCount: '1',
      stateLabel: 'Style causality active',
      note: 'Style evidence is captured for attribute and inline CSSOM changes inside the selected scope.',
      recentStyleChanges: [
        {
          styleChangeId: 'style-change-3',
          sourceLabel: 'cssom-set-property',
          propertyLabel: 'color',
          targetLabel: 'node-3',
          timeLabel: '10:04:10.123',
          attributionLabel: 'Unattributed',
        },
        {
          styleChangeId: 'style-change-2',
          sourceLabel: 'class-change',
          propertyLabel: 'class',
          targetLabel: 'node-2',
          timeLabel: '10:04:09.111',
          attributionLabel: 'Attributed',
        },
      ],
    });
  });

  it('builds computed style diagnostics for recent recorder changes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        phaseLabel: 'Milestone 6 computed style diff foundation',
        session: {
          sessionId: 'session-5',
          tabId: 6,
          status: 'recording',
          startedAt: 1,
          targetRootLabel: 'section#app',
          targetRootSelectorPreview: 'body > section#app',
          instrumentationHealth: 'partial',
        },
        recorder: {
          bootstrapped: true,
          observedRootCount: 1,
          observedNodeCount: 10,
          rootEventCount: 1,
          contextCount: 2,
          asyncContextCount: 1,
          mutationCount: 2,
          styleChangeCount: 2,
          computedStyleDiffCount: 3,
          recentAsyncContextKinds: ['message-channel'],
          recentRootEvents: [],
          recentMutations: [],
          recentStyleChanges: [],
          recentComputedStyleDiffs: [
            {
              computedStyleDiffId: 'computed-diff-3',
              source: 'cssom-set-property',
              property: 'display',
              oldValue: 'block',
              newValue: 'none',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 10, 123),
              targetLabel: 'node-3',
              hasAttribution: false,
            },
            {
              computedStyleDiffId: 'computed-diff-2',
              source: 'class-change',
              property: 'opacity',
              oldValue: '1',
              newValue: '0',
              timestamp: Date.UTC(2024, 0, 1, 10, 4, 9, 111),
              targetLabel: 'node-2',
              hasAttribution: true,
            },
          ],
        } as SessionStatusSnapshot['recorder'],
      }),
      translator
    );

    expect(view.phaseLabel).toBe('Milestone 6 computed style diff foundation');
    expect(view.metrics[6]).toEqual({ label: 'Computed Diffs', value: '3' });
    expect(
      (
        view as unknown as {
          computedStyleSummary: {
            computedStyleDiffCount: string;
            attributedCount: string;
            stateLabel: string;
            note: string;
            recentDiffs: Array<{ propertyLabel: string; attributionLabel: string }>;
          };
        }
      ).computedStyleSummary
    ).toMatchObject({
      computedStyleDiffCount: '3',
      attributedCount: '1',
      stateLabel: 'Computed style diff active',
      note: 'Tracked computed properties are sampled only for directly affected nodes and supported mutators.',
      recentDiffs: [
        {
          propertyLabel: 'display',
          attributionLabel: 'Unattributed',
        },
        {
          propertyLabel: 'opacity',
          attributionLabel: 'Attributed',
        },
      ],
    });
  });

  it('builds stylesheet rule diagnostics for recent recorder changes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        phaseLabel: 'Milestone 7 stylesheet rule causality foundation',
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
          observedRootCount: 2,
          observedNodeCount: 16,
          rootEventCount: 2,
          contextCount: 3,
          asyncContextCount: 2,
          recentAsyncContextKinds: ['timeout', 'microtask'],
          recentRootEvents: [],
          stylesheetRuleChangeCount: 3,
          recentStylesheetRuleChanges: [
            {
              stylesheetRuleChangeId: 'rule-change-1',
              selectorText: '.rule-1',
              property: 'color',
              source: 'rule-style-set-property',
              timestamp: 110,
              hasAttribution: true,
            },
            {
              stylesheetRuleChangeId: 'rule-change-2',
              selectorText: '.rule-2',
              property: 'background-color',
              source: 'insert-rule',
              timestamp: 109,
              hasAttribution: false,
            },
          ],
        } as unknown as RecorderSummary,
      }),
      translator
    );

    expect(view.phaseLabel).toBe('Milestone 7 stylesheet rule causality foundation');
    expect(view.stylesheetSummary).toEqual(
      expect.objectContaining({
        stylesheetRuleChangeCount: '3',
        attributedCount: expect.any(String),
        recentRuleChanges: expect.arrayContaining([
          expect.objectContaining({
            stylesheetRuleChangeId: 'rule-change-1',
            selectorText: '.rule-1',
            propertyLabel: 'color',
            attributionLabel: expect.any(String),
          }),
          expect.objectContaining({
            stylesheetRuleChangeId: 'rule-change-2',
            selectorText: '.rule-2',
            propertyLabel: 'background-color',
            attributionLabel: expect.any(String),
          }),
        ]),
      })
    );
  });

  it('defaults the flow timeline to visible changes from the recording window', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-1',
          tabId: 6,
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

    expect((view as unknown as { windowSummary: { visibleEffectCount: string; motionCount: string } }).windowSummary)
      .toMatchObject({
        visibleEffectCount: '2',
        motionCount: '1',
      });
    expect((view as unknown as { filters: { visibleOnly: boolean } }).filters.visibleOnly).toBe(true);
    expect(
      (view as unknown as { timeline: { items: Array<{ id: string }> } }).timeline.items.map((item) => item.id)
    ).toEqual(['effect-2', 'motion-1', 'effect-1']);
    expect((view as unknown as { domTree: { root: { label: string } } }).domTree.root.label).toBe('section#app');
  });

  it('filters the flow timeline by selected DOM node and keeps upstream causes', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-2',
          tabId: 7,
          status: 'recording',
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

    expect((view as unknown as { domTree: { selectedNodeId?: string } }).domTree.selectedNodeId).toBe(
      'node-panel'
    );
    expect(
      (view as unknown as { timeline: { items: Array<{ id: string }> } }).timeline.items.map((item) => item.id)
    ).toEqual(['motion-1', 'effect-1', 'style-1', 'event-1']);
  });

  it('builds motion details for the active timeline item', () => {
    const translator = createTranslator('en');
    const view = buildSessionViewModel(
      createSnapshot({
        session: {
          sessionId: 'session-window-3',
          tabId: 8,
          status: 'recording',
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
        selectedFlowNodeId: 'motion-1',
      }
    );

    expect((view as unknown as { detailPane: { title: string } }).detailPane.title).toBe(
      'transition: opacity, height'
    );
    expect((view as unknown as { detailPane: { sections: Array<{ label: string; value: string }> } }).detailPane.sections)
      .toEqual(
        expect.arrayContaining([
          { label: 'Motion Type', value: 'transition' },
          { label: 'Properties', value: 'opacity, height' },
          { label: 'Durations', value: '200ms, 200ms' },
          { label: 'Timing', value: 'ease' },
        ])
      );
  });
});
