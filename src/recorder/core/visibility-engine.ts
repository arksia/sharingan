import type { RuntimeFlowNode, RuntimeNodeAttribution } from './flow-graph';
import type { ComputedStyleEvidence } from '../probes/computed-style-probe';
import type { InlineStyleEvidence } from '../probes/inline-style-probe';
import type { MotionEvidence } from '../probes/motion-probe';
import type { StylesheetRuleEvidence } from '../probes/stylesheet-rule-probe';

export type VisibilityEvidence =
  | ComputedStyleEvidence
  | InlineStyleEvidence
  | MotionEvidence
  | StylesheetRuleEvidence;

const VISIBLE_PROPERTY_SCORES: Record<string, number> = {
  display: 5,
  visibility: 5,
  opacity: 4,
  transform: 4,
  width: 4,
  height: 4,
  top: 3,
  left: 3,
  right: 3,
  bottom: 3,
};

function parseNumericValue(value: string | undefined): number | null {
  if (!value) {
    return null;
  }

  const match = value.match(/-?\d+(?:\.\d+)?/);
  if (!match) {
    return null;
  }

  return Number(match[0]);
}

function isShowingValue(property: string, value: string): boolean {
  const normalized = value.trim().toLowerCase();

  if (property === 'display') {
    return normalized !== 'none';
  }

  if (property === 'visibility') {
    return normalized !== 'hidden' && normalized !== 'collapse';
  }

  if (property === 'opacity') {
    return (parseNumericValue(normalized) ?? 0) > 0;
  }

  const numericValue = parseNumericValue(normalized);
  return numericValue === null ? normalized.length > 0 : numericValue > 0;
}

function summarizeEffectKind(evidence: ComputedStyleEvidence[]): string {
  const byProperty = new Map(evidence.map((entry) => [entry.property, entry]));
  const height = byProperty.get('height');
  const width = byProperty.get('width');
  const opacity = byProperty.get('opacity');
  const display = byProperty.get('display');
  const visibility = byProperty.get('visibility');
  const transform = byProperty.get('transform');

  if (
    ((height &&
      !isShowingValue('height', height.beforeValue) &&
      isShowingValue('height', height.afterValue)) ||
      (width &&
        !isShowingValue('width', width.beforeValue) &&
        isShowingValue('width', width.afterValue)) ||
      (display &&
        !isShowingValue('display', display.beforeValue) &&
        isShowingValue('display', display.afterValue)) ||
      (visibility &&
        !isShowingValue('visibility', visibility.beforeValue) &&
        isShowingValue('visibility', visibility.afterValue))) &&
    (!opacity || !isShowingValue('opacity', opacity.beforeValue) || isShowingValue('opacity', opacity.afterValue))
  ) {
    return 'expand';
  }

  if (
    (height &&
      isShowingValue('height', height.beforeValue) &&
      !isShowingValue('height', height.afterValue)) ||
    (width && isShowingValue('width', width.beforeValue) && !isShowingValue('width', width.afterValue))
  ) {
    return 'collapse';
  }

  if (opacity && !isShowingValue('opacity', opacity.beforeValue) && isShowingValue('opacity', opacity.afterValue)) {
    return 'fade-in';
  }

  if (opacity && isShowingValue('opacity', opacity.beforeValue) && !isShowingValue('opacity', opacity.afterValue)) {
    return 'fade-out';
  }

  if (transform) {
    return 'move';
  }

  return evidence[0]?.property ? `${evidence[0].property}-change` : 'visible-change';
}

export function getEvidenceVisibilityScore(
  evidence: VisibilityEvidence,
  attribution: RuntimeNodeAttribution
): number {
  if (evidence.kind === 'stylesheet-rule') {
    return attribution === 'unresolved' ? 0 : 1;
  }

  if (evidence.kind === 'motion') {
    return 3;
  }

  return VISIBLE_PROPERTY_SCORES[evidence.property] ?? 0;
}

export function synthesizeVisibleEffect(
  evidence: VisibilityEvidence[],
  {
    attribution,
    causeIds = [],
    id,
    targetNodeId,
    timestamp,
  }: {
    attribution: RuntimeNodeAttribution;
    causeIds?: string[];
    id: string;
    targetNodeId?: string;
    timestamp?: number;
  }
): RuntimeFlowNode | null {
  const computedEvidence = evidence.filter(
    (entry): entry is ComputedStyleEvidence =>
      entry.kind === 'computed-style' && getEvidenceVisibilityScore(entry, attribution) > 0
  );

  if (computedEvidence.length === 0) {
    return null;
  }

  const motionBonus = evidence.some((entry) => entry.kind === 'motion') ? 1 : 0;
  const visibilityScore =
    computedEvidence.reduce(
      (maxScore, entry) => Math.max(maxScore, getEvidenceVisibilityScore(entry, attribution)),
      0
    ) + motionBonus;

  return {
    id,
    kind: 'effect',
    timestamp: timestamp ?? computedEvidence[computedEvidence.length - 1]!.timestamp,
    targetNodeId: targetNodeId ?? computedEvidence[0]!.targetNodeId,
    causeIds,
    attribution,
    visibilityScore,
    summary: summarizeEffectKind(computedEvidence),
    evidence,
  };
}

export const VISIBILITY_ENGINE_RUNTIME_SOURCE = [
  `const VISIBLE_PROPERTY_SCORES = ${JSON.stringify(VISIBLE_PROPERTY_SCORES)};`,
  parseNumericValue.toString(),
  isShowingValue.toString(),
  summarizeEffectKind.toString(),
  getEvidenceVisibilityScore.toString(),
  synthesizeVisibleEffect.toString(),
].join('\n');
