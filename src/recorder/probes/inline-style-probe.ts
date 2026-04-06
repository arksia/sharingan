import type { StyleChangeDraft } from '@/shared/types';

export interface InlineStyleEvidence {
  kind: 'style-change';
  timestamp: number;
  targetNodeId: string;
  rootEventId?: string;
  contextId?: string;
  source: StyleChangeDraft['source'];
  property: string;
  oldValue: string;
  newValue: string;
}

export interface InlineStyleProbeRuntime {
  recordStyleChangeEvidence(activationToken: string, evidence: InlineStyleEvidence): void;
}

export interface InlineStyleProbe {
  handleStyleChanges(activationToken: string, styleChanges: StyleChangeDraft[]): void;
}

export function toInlineStyleEvidence(styleChange: StyleChangeDraft): InlineStyleEvidence {
  return {
    kind: 'style-change',
    timestamp: styleChange.timestamp,
    targetNodeId: styleChange.targetNodeKey,
    rootEventId: styleChange.rootEventId,
    contextId: styleChange.contextId,
    source: styleChange.source,
    property: styleChange.property,
    oldValue: styleChange.oldValue,
    newValue: styleChange.newValue,
  };
}

export function createInlineStyleProbe({
  runtime,
}: {
  runtime: InlineStyleProbeRuntime;
}): InlineStyleProbe {
  return {
    handleStyleChanges(activationToken, styleChanges): void {
      styleChanges.forEach((styleChange) => {
        runtime.recordStyleChangeEvidence(activationToken, toInlineStyleEvidence(styleChange));
      });
    },
  };
}

export const INLINE_STYLE_PROBE_RUNTIME_SOURCE = [
  toInlineStyleEvidence.toString(),
  createInlineStyleProbe.toString(),
].join('\n');
