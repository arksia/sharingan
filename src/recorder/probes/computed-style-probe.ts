import type { ComputedStyleDiffDraft } from '@/shared/types';

export interface ComputedStyleEvidence {
  kind: 'computed-style';
  timestamp: number;
  targetNodeId: string;
  rootEventId?: string;
  contextId?: string;
  batchId?: string;
  source: ComputedStyleDiffDraft['source'];
  property: string;
  beforeValue: string;
  afterValue: string;
}

export interface ComputedStyleProbeRuntime {
  recordComputedStyleEvidence(
    activationToken: string,
    evidence: ComputedStyleEvidence,
    options?: { finalizeBatch?: boolean }
  ): void;
}

export interface ComputedStyleProbe {
  handleComputedStyleDiffs(activationToken: string, diffs: ComputedStyleDiffDraft[]): void;
}

export function toComputedStyleEvidence(diff: ComputedStyleDiffDraft, batchId?: string): ComputedStyleEvidence {
  return {
    kind: 'computed-style',
    timestamp: diff.timestamp,
    targetNodeId: diff.targetNodeKey,
    rootEventId: diff.rootEventId,
    contextId: diff.contextId,
    batchId,
    source: diff.source,
    property: diff.property,
    beforeValue: diff.oldValue,
    afterValue: diff.newValue,
  };
}

export function createComputedStyleProbe({
  runtime,
}: {
  runtime: ComputedStyleProbeRuntime;
}): ComputedStyleProbe {
  let batchIndex = 0;

  return {
    handleComputedStyleDiffs(activationToken, diffs): void {
      batchIndex += 1;
      const batchId = `computed-batch-${batchIndex}`;

      diffs.forEach((diff, index) => {
        runtime.recordComputedStyleEvidence(
          activationToken,
          toComputedStyleEvidence(diff, batchId),
          { finalizeBatch: index === diffs.length - 1 }
        );
      });
    },
  };
}

export const COMPUTED_STYLE_PROBE_RUNTIME_SOURCE = [
  toComputedStyleEvidence.toString(),
  createComputedStyleProbe.toString(),
].join('\n');
