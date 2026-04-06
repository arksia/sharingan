import { describe, expect, it, vi } from 'vitest';
import {
  createStylesheetRuleProbe,
  type StylesheetRuleEvidence,
} from './stylesheet-rule-probe';

describe('createStylesheetRuleProbe', () => {
  it('normalizes rule-level cssom drafts into stylesheet evidence for the runtime', () => {
    const recordStylesheetRuleEvidence = vi.fn();
    const probe = createStylesheetRuleProbe({
      runtime: {
        recordStylesheetRuleEvidence,
      },
    });

    probe.handleStylesheetRuleChanges('activation-1', [
      {
        timestamp: 210,
        selectorText: '.panel.is-open',
        ruleIndex: 0,
        source: 'insert-rule',
        oldValue: '',
        newValue: '.panel.is-open { opacity: 1; }',
        rootEventId: 'event-1',
        contextId: 'context-3',
      },
      {
        timestamp: 211,
        selectorText: '.panel.is-open',
        ruleIndex: 0,
        source: 'rule-style-set-property',
        property: 'opacity',
        oldValue: '0',
        newValue: '1',
        rootEventId: 'event-1',
        contextId: 'context-3',
      },
    ]);

    expect(recordStylesheetRuleEvidence).toHaveBeenNthCalledWith(
      1,
      'activation-1',
      {
        kind: 'stylesheet-rule',
        timestamp: 210,
        selectorText: '.panel.is-open',
        ruleIndex: 0,
        targetNodeIds: undefined,
        source: 'insert-rule',
        oldValue: '',
        newValue: '.panel.is-open { opacity: 1; }',
        rootEventId: 'event-1',
        contextId: 'context-3',
      } satisfies StylesheetRuleEvidence
    );
    expect(recordStylesheetRuleEvidence).toHaveBeenNthCalledWith(
      2,
      'activation-1',
      {
        kind: 'stylesheet-rule',
        timestamp: 211,
        selectorText: '.panel.is-open',
        ruleIndex: 0,
        targetNodeIds: undefined,
        source: 'rule-style-set-property',
        property: 'opacity',
        oldValue: '0',
        newValue: '1',
        rootEventId: 'event-1',
        contextId: 'context-3',
      } satisfies StylesheetRuleEvidence
    );
    expect(recordStylesheetRuleEvidence.mock.calls[0]?.[1]).not.toHaveProperty('summary');
  });
});
