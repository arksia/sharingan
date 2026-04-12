import { describe, expect, it } from 'vitest';
import { createTranslator } from './i18n';
import { buildSessionDetailPane } from './session-detail-view';
import type { FlowNode } from './types';

describe('buildSessionDetailPane', () => {
  it('builds direct changes, derived changes, and derived results for class changes', () => {
    const translator = createTranslator('en');
    const nodes: FlowNode[] = [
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
    ];

    const detailPane = buildSessionDetailPane(
      {
        timelineItems: [
          { id: 'motion-1', summary: 'transition: margin-top' },
          { id: 'effect-1', summary: 'panel entered' },
          { id: 'style-1', summary: 'style:class-change:class' },
          { id: 'event-1', summary: 'click div.panel' },
        ],
        nodes,
        selectedFlowNodeId: 'style-1',
        targetLabels: new Map([['node-panel', 'div.panel']]),
      },
      translator
    );

    expect(detailPane.title).toBe('style:class-change:class');
    expect(detailPane.changes).toEqual([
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
    ]);
    expect(detailPane.derivedResults).toEqual([
      {
        kindLabel: 'Visible Effect',
        summary: 'panel entered',
        derivationLabel: 'Derived From Class Change',
      },
      {
        kindLabel: 'Motion',
        summary: 'transition: margin-top',
        derivationLabel: 'Derived From Class Change',
      },
    ]);
  });
});
