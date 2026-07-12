import { describe, expect, it } from 'vitest';
import { createTranslator } from './i18n';
import { buildReviewTimelineModel } from './review-model';
import type { FlowNode } from './types';

describe('buildReviewTimelineModel', () => {
  it('describes an existing empty window as having no valuable changes', () => {
    const timeline = buildReviewTimelineModel({
      nodes: [],
      translator: createTranslator('en'),
      targetLabels: new Map(),
      includeAsync: true,
      includeMotion: true,
    });

    expect(timeline.emptyLabel).toBe('No high-value changes yet');
  });

  it('prefers captured screenshot frames for the filmstrip when frame snapshots exist', () => {
    const translator = createTranslator('en');
    const nodes: FlowNode[] = [
      {
        id: 'style-1',
        kind: 'style-change',
        timestamp: 105,
        targetNodeId: 'node-panel',
        summary: 'style:class-change:class',
      },
      {
        id: 'effect-1',
        kind: 'effect',
        timestamp: 110,
        targetNodeId: 'node-panel',
        summary: 'panel became visible',
      },
      {
        id: 'motion-1',
        kind: 'motion',
        timestamp: 120,
        targetNodeId: 'node-panel',
        summary: 'transition: margin-top',
      },
    ];

    const timeline = buildReviewTimelineModel({
      nodes,
      translator,
      targetLabels: new Map([['node-panel', 'div.panel']]),
      frameSnapshots: [
        {
          frameId: 'frame-1',
          timestamp: 100,
          imageUrl: 'data:image/png;base64,start',
        },
        {
          frameId: 'frame-2',
          timestamp: 112,
          imageUrl: 'data:image/png;base64,visible',
          sourceNodeId: 'effect-1',
        },
        {
          frameId: 'frame-3',
          timestamp: 120,
          imageUrl: 'data:image/png;base64,motion',
          sourceNodeId: 'motion-1',
        },
      ],
      includeAsync: true,
      includeMotion: true,
    });

    expect(timeline.frames).toEqual([
      expect.objectContaining({
        id: 'frame-1',
        imageUrl: 'data:image/png;base64,start',
      }),
      expect.objectContaining({
        id: 'frame-2',
        imageUrl: 'data:image/png;base64,visible',
      }),
      expect.objectContaining({
        id: 'frame-3',
        imageUrl: 'data:image/png;base64,motion',
      }),
    ]);
  });

  it('aligns frames and change points on one shared time range', () => {
    const timeline = buildReviewTimelineModel({
      nodes: [
        {
          id: 'event-1',
          kind: 'event',
          timestamp: 100,
          causeIds: [],
          attribution: 'direct',
          visibilityScore: 0,
          summary: 'click',
          evidence: [],
        },
        {
          id: 'effect-1',
          kind: 'effect',
          timestamp: 200,
          causeIds: ['event-1'],
          attribution: 'direct',
          visibilityScore: 1,
          summary: 'visible',
          evidence: [],
        },
      ],
      frameSnapshots: [
        { frameId: 'frame-1', timestamp: 150, imageUrl: 'data:image/jpeg;base64,1' },
        { frameId: 'frame-2', timestamp: 200, imageUrl: 'data:image/jpeg;base64,2' },
      ],
      translator: createTranslator('en'),
      targetLabels: new Map(),
      includeAsync: true,
      includeMotion: true,
    });

    expect(timeline.frames[1]?.positionPercent).toBe(100);
    expect(timeline.items[0]?.positionPercent).toBe(100);
    expect(timeline.frames[0]?.positionPercent).toBe(50);
  });
});
