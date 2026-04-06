import { describe, expect, it } from 'vitest';
import type { ComputedStyleEvidence } from '../probes/computed-style-probe';
import type { StylesheetRuleEvidence } from '../probes/stylesheet-rule-probe';
import { getEvidenceVisibilityScore, synthesizeVisibleEffect } from './visibility-engine';

function createComputedEvidence(
  property: string,
  beforeValue: string,
  afterValue: string
): ComputedStyleEvidence {
  return {
    kind: 'computed-style',
    timestamp: 100,
    targetNodeId: 'node-panel',
    rootEventId: 'event-1',
    contextId: 'context-1',
    source: 'class-change',
    property,
    beforeValue,
    afterValue,
  };
}

describe('synthesizeVisibleEffect', () => {
  it('synthesizes an expand effect from geometry and opacity changes', () => {
    const effect = synthesizeVisibleEffect(
      [
        createComputedEvidence('height', '0px', '320px'),
        createComputedEvidence('opacity', '0', '1'),
      ],
      {
        id: 'effect-1',
        timestamp: 120,
        targetNodeId: 'node-panel',
        causeIds: ['style-change-1'],
        attribution: 'direct',
      }
    );

    expect(effect?.kind).toBe('effect');
    expect(effect?.summary).toContain('expand');
    expect(effect?.visibilityScore).toBeGreaterThan(0);
  });

  it('keeps unresolved technical stylesheet evidence out of the high-value timeline', () => {
    const ruleEvidence: StylesheetRuleEvidence = {
      kind: 'stylesheet-rule',
      timestamp: 140,
      selectorText: '.panel.is-open',
      ruleIndex: 0,
      source: 'insert-rule',
      oldValue: '',
      newValue: '.panel.is-open { opacity: 1; }',
    };

    expect(getEvidenceVisibilityScore(ruleEvidence, 'unresolved')).toBe(0);
    expect(
      synthesizeVisibleEffect([ruleEvidence], {
        id: 'effect-2',
        timestamp: 140,
        causeIds: ['style-change-2'],
        attribution: 'unresolved',
      })
    ).toBeNull();
  });
});
