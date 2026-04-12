import type { UiTranslator } from './i18n';
import type { FlowNode } from './types';

export interface SessionDetailSection {
  label: string;
  value: string;
}

export interface SessionDetailChange {
  property: string;
  before: string;
  after: string;
  source?: string;
  addedTokens?: string[];
  removedTokens?: string[];
  derivationLabel?: string;
}

export interface SessionDetailCause {
  id: string;
  label: string;
}

export interface SessionDetailDerivedResult {
  kindLabel: string;
  summary: string;
  derivationLabel: string;
}

export interface SessionDetailFrameContext {
  beforeLabel?: string;
  afterLabel?: string;
}

export interface SessionDetailPaneViewModel {
  title: string;
  sections: SessionDetailSection[];
  frameContext?: SessionDetailFrameContext;
  changes: SessionDetailChange[];
  causes: SessionDetailCause[];
  derivedResults: SessionDetailDerivedResult[];
  emptyLabel?: string;
}

export interface SessionDetailTimelineItem {
  id: string;
  summary: string;
}

export interface SessionDetailFrameItem {
  id: string;
  label: string;
  timestamp: number;
  timestampLabel: string;
}

interface SessionDetailChangeRow extends SessionDetailChange {
  evidenceKind?: 'style-change' | 'computed-style' | 'stylesheet-rule' | 'dom-change';
}

function formatTimeLabel(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(11, 23);
}

function formatFlowKind(kind: FlowNode['kind'], translator: UiTranslator): string {
  switch (kind) {
    case 'event':
      return translator.t('sessionView.kind.event');
    case 'task':
      return translator.t('sessionView.kind.task');
    case 'dom-change':
      return translator.t('sessionView.kind.domChange');
    case 'style-change':
      return translator.t('sessionView.kind.styleChange');
    case 'motion':
      return translator.t('sessionView.kind.motion');
    case 'effect':
      return translator.t('sessionView.kind.effect');
  }
}

function formatNodeAttribution(
  attribution: FlowNode['attribution'] | undefined,
  translator: UiTranslator
): string {
  switch (attribution) {
    case 'direct':
      return translator.t('sessionView.attribution.direct');
    case 'inferred':
      return translator.t('sessionView.attribution.inferred');
    case 'unresolved':
      return translator.t('sessionView.attribution.unresolved');
    default:
      return translator.t('sessionView.attribution.unknown');
  }
}

function buildFlowNodeIndex(nodes: FlowNode[]): Map<string, FlowNode> {
  return new Map(nodes.map((node) => [node.id, node]));
}

function readMotionEvidence(node: FlowNode): {
  motionType?: string;
  properties?: string[];
  durations?: string[];
  delays?: string[];
  timingFunctions?: string[];
} | null {
  const entries = Array.isArray(node.evidence) ? node.evidence : [];

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const candidate = entry as {
      kind?: unknown;
      motionType?: unknown;
      properties?: unknown;
      durations?: unknown;
      delays?: unknown;
      timingFunctions?: unknown;
    };
    if (candidate.kind !== 'motion') {
      continue;
    }

    return {
      motionType: typeof candidate.motionType === 'string' ? candidate.motionType : undefined,
      properties: Array.isArray(candidate.properties)
        ? candidate.properties.filter((value): value is string => typeof value === 'string')
        : undefined,
      durations: Array.isArray(candidate.durations)
        ? candidate.durations.filter((value): value is string => typeof value === 'string')
        : undefined,
      delays: Array.isArray(candidate.delays)
        ? candidate.delays.filter((value): value is string => typeof value === 'string')
        : undefined,
      timingFunctions: Array.isArray(candidate.timingFunctions)
        ? candidate.timingFunctions.filter((value): value is string => typeof value === 'string')
        : undefined,
    };
  }

  return null;
}

function readChangeRows(node: FlowNode): SessionDetailChangeRow[] {
  const rows: SessionDetailChangeRow[] = [];
  const entries = Array.isArray(node.evidence) ? node.evidence : [];

  entries.forEach((entry) => {
    if (!entry || typeof entry !== 'object') {
      return;
    }

    const candidate = entry as Record<string, unknown> & { kind?: string };

    if (candidate.kind === 'style-change') {
      const property = String(candidate.property ?? 'style');
      const before = String(candidate.oldValue ?? '');
      const after = String(candidate.newValue ?? '');

      if (property === 'class') {
        const beforeTokens = new Set(before.split(/\s+/).filter(Boolean));
        const afterTokens = new Set(after.split(/\s+/).filter(Boolean));

        rows.push({
          property,
          before: '',
          after: '',
          source: typeof candidate.source === 'string' ? candidate.source : undefined,
          addedTokens: Array.from(afterTokens).filter((token) => !beforeTokens.has(token)).sort(),
          removedTokens: Array.from(beforeTokens).filter((token) => !afterTokens.has(token)).sort(),
          evidenceKind: 'style-change',
        });
        return;
      }

      rows.push({
        property,
        before,
        after,
        source: typeof candidate.source === 'string' ? candidate.source : undefined,
        evidenceKind: 'style-change',
      });
      return;
    }

    if (candidate.kind === 'computed-style') {
      rows.push({
        property: String(candidate.property ?? 'computed-style'),
        before: String(candidate.beforeValue ?? ''),
        after: String(candidate.afterValue ?? ''),
        source: typeof candidate.source === 'string' ? candidate.source : undefined,
        evidenceKind: 'computed-style',
      });
      return;
    }

    if (candidate.kind === 'stylesheet-rule') {
      rows.push({
        property: String(candidate.property ?? candidate.selectorText ?? 'rule'),
        before: String(candidate.oldValue ?? ''),
        after: String(candidate.newValue ?? ''),
        source: typeof candidate.source === 'string' ? candidate.source : undefined,
        evidenceKind: 'stylesheet-rule',
      });
      return;
    }

    if (candidate.kind === 'dom-change') {
      rows.push({
        property: String(candidate.attributeName ?? candidate.mutationType ?? 'dom'),
        before: String(candidate.oldValue ?? ''),
        after: String(candidate.newValue ?? ''),
        evidenceKind: 'dom-change',
      });
    }
  });

  return rows;
}

function isClassChangeNode(node: FlowNode): boolean {
  return readChangeRows(node).some((row) => row.property === 'class' && row.source === 'class-change');
}

function collectCauseChainNodes(activeNode: FlowNode, nodesById: Map<string, FlowNode>): FlowNode[] {
  const collected: FlowNode[] = [];
  const pending = [activeNode.id];
  const visited = new Set<string>();

  while (pending.length > 0) {
    const nodeId = pending.pop()!;
    if (visited.has(nodeId)) {
      continue;
    }

    visited.add(nodeId);
    const node = nodesById.get(nodeId);
    if (!node) {
      continue;
    }

    collected.push(node);
    (node.causeIds ?? []).forEach((causeId) => {
      pending.push(causeId);
    });
  }

  return collected;
}

function collectDerivedChainNodes(activeNode: FlowNode, nodesById: Map<string, FlowNode>): FlowNode[] {
  const collected: FlowNode[] = [];
  const childIndex = new Map<string, FlowNode[]>();

  Array.from(nodesById.values()).forEach((node) => {
    (node.causeIds ?? []).forEach((causeId) => {
      childIndex.set(causeId, [...(childIndex.get(causeId) ?? []), node]);
    });
  });

  const pending = [...(childIndex.get(activeNode.id) ?? [])];
  const visited = new Set<string>();

  while (pending.length > 0) {
    const node = pending.pop()!;
    if (visited.has(node.id)) {
      continue;
    }

    visited.add(node.id);
    collected.push(node);
    (childIndex.get(node.id) ?? []).forEach((child) => {
      pending.push(child);
    });
  }

  return collected;
}

function getChangeDerivationLabel(row: SessionDetailChangeRow, translator: UiTranslator): string {
  switch (row.evidenceKind) {
    case 'computed-style':
      return translator.t('sessionView.detail.derived.computedStyle');
    case 'stylesheet-rule':
      return translator.t('sessionView.detail.derived.stylesheetRule');
    case 'dom-change':
      return translator.t('sessionView.detail.derived.dom');
    case 'style-change':
    default:
      return translator.t('sessionView.detail.derived.style');
  }
}

function buildChangeRows(
  activeNode: FlowNode,
  nodesById: Map<string, FlowNode>,
  translator: UiTranslator
): SessionDetailChange[] {
  const relatedNodes = collectCauseChainNodes(activeNode, nodesById);
  if (isClassChangeNode(activeNode)) {
    relatedNodes.push(...collectDerivedChainNodes(activeNode, nodesById));
  }

  const rows = relatedNodes.flatMap((node) =>
    readChangeRows(node).map((row) =>
      node.id === activeNode.id
        ? row
        : {
            ...row,
            derivationLabel: getChangeDerivationLabel(row, translator),
          }
    )
  );
  const uniqueRows = new Map<string, SessionDetailChange>();

  rows.forEach((row) => {
    const key = `${row.property}::${row.before}::${row.after}::${row.source ?? ''}::${row.derivationLabel ?? ''}`;
    if (!uniqueRows.has(key)) {
      const { evidenceKind: _evidenceKind, ...change } = row;
      uniqueRows.set(key, change);
    }
  });

  return Array.from(uniqueRows.values());
}

function buildDerivedResults(
  activeNode: FlowNode,
  nodesById: Map<string, FlowNode>,
  translator: UiTranslator
): SessionDetailDerivedResult[] {
  if (!isClassChangeNode(activeNode)) {
    return [];
  }

  return collectDerivedChainNodes(activeNode, nodesById)
    .filter((node) => node.kind === 'effect' || node.kind === 'motion')
    .map((node) => ({
      kindLabel: formatFlowKind(node.kind, translator),
      summary: node.summary ?? formatFlowKind(node.kind, translator),
      derivationLabel: translator.t('sessionView.detail.derived.fromClassChange'),
    }));
}

function buildFrameContext(
  activeNode: FlowNode,
  frames: SessionDetailFrameItem[]
): SessionDetailFrameContext | undefined {
  if (frames.length === 0) {
    return undefined;
  }

  const sortedFrames = frames.slice().sort((left, right) => left.timestamp - right.timestamp);
  const before = [...sortedFrames].reverse().find((frame) => frame.timestamp <= activeNode.timestamp);
  const after = sortedFrames.find((frame) => frame.timestamp >= activeNode.timestamp);

  if (!before && !after) {
    return undefined;
  }

  return {
    beforeLabel: before ? `${before.label} · ${before.timestampLabel}` : undefined,
    afterLabel: after ? `${after.label} · ${after.timestampLabel}` : undefined,
  };
}

export function buildSessionDetailPane(
  {
    timelineItems,
    frames,
    nodes,
    selectedFlowNodeId,
    targetLabels,
  }: {
    timelineItems: SessionDetailTimelineItem[];
    frames: SessionDetailFrameItem[];
    nodes: FlowNode[];
    selectedFlowNodeId?: string;
    targetLabels: Map<string, string>;
  },
  translator: UiTranslator
): SessionDetailPaneViewModel {
  const activeItem =
    (selectedFlowNodeId ? timelineItems.find((item) => item.id === selectedFlowNodeId) : undefined) ??
    timelineItems[0];

  if (!activeItem) {
    return {
      title: translator.t('sessionView.detail.title'),
      sections: [],
      frameContext: undefined,
      changes: [],
      causes: [],
      derivedResults: [],
      emptyLabel: translator.t('sessionView.detail.empty'),
    };
  }

  const nodesById = buildFlowNodeIndex(nodes);
  const activeNode = nodesById.get(activeItem.id) ?? null;
  if (!activeNode) {
    return {
      title: translator.t('sessionView.detail.title'),
      sections: [],
      frameContext: undefined,
      changes: [],
      causes: [],
      derivedResults: [],
      emptyLabel: translator.t('sessionView.detail.empty'),
    };
  }

  const sections: SessionDetailSection[] = [
    { label: translator.t('sessionView.detail.kind'), value: formatFlowKind(activeNode.kind, translator) },
    {
      label: translator.t('sessionView.detail.attribution'),
      value: formatNodeAttribution(activeNode.attribution, translator),
    },
    { label: translator.t('sessionView.detail.time'), value: formatTimeLabel(activeNode.timestamp) },
  ];

  if (activeNode.targetNodeId) {
    sections.push({
      label: translator.t('sessionView.detail.target'),
      value: targetLabels.get(activeNode.targetNodeId) ?? activeNode.targetNodeId,
    });
  }

  const motionEvidence = readMotionEvidence(activeNode);
  if (motionEvidence?.motionType) {
    sections.push({
      label: translator.t('sessionView.detail.motionType'),
      value: motionEvidence.motionType,
    });
  }
  if (motionEvidence?.properties?.length) {
    sections.push({
      label: translator.t('sessionView.detail.properties'),
      value: motionEvidence.properties.join(', '),
    });
  }
  if (motionEvidence?.durations?.length) {
    sections.push({
      label: translator.t('sessionView.detail.durations'),
      value: motionEvidence.durations.join(', '),
    });
  }
  if (motionEvidence?.delays?.length) {
    sections.push({
      label: translator.t('sessionView.detail.delays'),
      value: motionEvidence.delays.join(', '),
    });
  }
  if (motionEvidence?.timingFunctions?.length) {
    sections.push({
      label: translator.t('sessionView.detail.timing'),
      value: motionEvidence.timingFunctions.join(', '),
    });
  }

  return {
    title: activeNode.summary ?? activeItem.summary,
    sections,
    frameContext: buildFrameContext(activeNode, frames),
    changes: buildChangeRows(activeNode, nodesById, translator),
    causes: (activeNode.causeIds ?? []).map((causeId) => ({
      id: causeId,
      label: nodesById.get(causeId)?.summary ?? causeId,
    })),
    derivedResults: buildDerivedResults(activeNode, nodesById, translator),
  };
}
