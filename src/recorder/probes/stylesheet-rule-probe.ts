import type { StylesheetRuleChangeDraft } from '@/shared/types';

export interface StylesheetRuleEvidence {
  kind: 'stylesheet-rule';
  timestamp: number;
  selectorText: string;
  ruleIndex: number;
  targetNodeIds?: string[];
  source: StylesheetRuleChangeDraft['source'];
  property?: string;
  oldValue?: string;
  newValue?: string;
  rootEventId?: string;
  contextId?: string;
}

export interface StylesheetRuleProbeRuntime {
  recordStylesheetRuleEvidence(activationToken: string, evidence: StylesheetRuleEvidence): void;
}

export interface StylesheetRuleProbe {
  handleStylesheetRuleChanges(
    activationToken: string,
    stylesheetRuleChanges: StylesheetRuleChangeDraft[]
  ): void;
}

export function toStylesheetRuleEvidence(
  stylesheetRuleChange: StylesheetRuleChangeDraft
): StylesheetRuleEvidence {
  return {
    kind: 'stylesheet-rule',
    timestamp: stylesheetRuleChange.timestamp,
    selectorText: stylesheetRuleChange.selectorText,
    ruleIndex: stylesheetRuleChange.ruleIndex,
    targetNodeIds: stylesheetRuleChange.targetNodeIds,
    source: stylesheetRuleChange.source,
    property: stylesheetRuleChange.property,
    oldValue: stylesheetRuleChange.oldValue,
    newValue: stylesheetRuleChange.newValue,
    rootEventId: stylesheetRuleChange.rootEventId,
    contextId: stylesheetRuleChange.contextId,
  };
}

export function createStylesheetRuleProbe({
  runtime,
}: {
  runtime: StylesheetRuleProbeRuntime;
}): StylesheetRuleProbe {
  return {
    handleStylesheetRuleChanges(activationToken, stylesheetRuleChanges): void {
      stylesheetRuleChanges.forEach((stylesheetRuleChange) => {
        runtime.recordStylesheetRuleEvidence(
          activationToken,
          toStylesheetRuleEvidence(stylesheetRuleChange)
        );
      });
    },
  };
}

export const STYLESHEET_RULE_PROBE_RUNTIME_SOURCE = [
  toStylesheetRuleEvidence.toString(),
  createStylesheetRuleProbe.toString(),
].join('\n');
