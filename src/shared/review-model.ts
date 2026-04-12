import type { UiTranslator } from './i18n';
import type { FlowNode, RecordingWindowFrame } from './types';

export interface ReviewFrameViewModel {
  id: string;
  label: string;
  timestamp: number;
  timestampLabel: string;
  positionPercent: number;
  imageUrl?: string;
}

export interface ReviewChangePointViewModel {
  id: string;
  kind: FlowNode['kind'];
  kindLabel: string;
  summary: string;
  timestampLabel: string;
  timestamp: number;
  targetNodeId?: string;
  targetLabel?: string;
  selected: boolean;
  positionPercent: number;
}

export interface ReviewTimelineViewModel {
  frames: ReviewFrameViewModel[];
  items: ReviewChangePointViewModel[];
  startTimeLabel?: string;
  endTimeLabel?: string;
  durationLabel?: string;
  emptyLabel: string;
  title: string;
  filmstripLabel: string;
  trackLabel: string;
}

function formatTimeLabel(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(11, 23);
}

function formatDurationLabel(start: number, end: number): string {
  return `${((end - start) / 1000).toFixed(3)}s`;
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

function collectAncestorNodeIds(nodes: FlowNode[], initialNodeIds: string[]): Set<string> {
  const pending = [...initialNodeIds];
  const collected = new Set(initialNodeIds);
  const causeIndex = new Map<string, string[]>();

  nodes.forEach((node) => {
    causeIndex.set(node.id, node.causeIds ?? []);
  });

  while (pending.length > 0) {
    const currentId = pending.pop()!;
    (causeIndex.get(currentId) ?? []).forEach((causeId) => {
      if (collected.has(causeId)) {
        return;
      }

      collected.add(causeId);
      pending.push(causeId);
    });
  }

  return collected;
}

function isPrimaryChangeNode(node: FlowNode): boolean {
  return node.kind === 'effect' || node.kind === 'motion' || node.kind === 'style-change';
}

function buildChangePointNodes(nodes: FlowNode[]): FlowNode[] {
  const primary = nodes.filter((node) => isPrimaryChangeNode(node));
  if (primary.length > 0) {
    return primary;
  }

  const structural = nodes.filter((node) => node.kind === 'dom-change');
  if (structural.length > 0) {
    return structural;
  }

  return nodes.filter((node) => node.kind !== 'event' && node.kind !== 'task');
}

function buildFilmstripFrames(
  nodes: FlowNode[],
  changePoints: FlowNode[],
  frameSnapshots: RecordingWindowFrame[],
  translator: UiTranslator
): ReviewFrameViewModel[] {
  if (frameSnapshots.length > 0) {
    const sortedFrames = frameSnapshots.slice().sort((left, right) => left.timestamp - right.timestamp);
    const start = sortedFrames[0]!.timestamp;
    const end = sortedFrames[sortedFrames.length - 1]!.timestamp;
    const range = Math.max(end - start, 1);

    return sortedFrames.map((frame, index) => ({
      id: frame.frameId,
      label:
        changePoints.find((node) => node.id === frame.sourceNodeId)?.summary ??
        (index === 0 ? translator.t('sessionView.timeline.frameStart') : translator.t('sessionView.timeline.frameCaptured')),
      timestamp: frame.timestamp,
      timestampLabel: formatTimeLabel(frame.timestamp),
      positionPercent: ((frame.timestamp - start) / range) * 100,
      imageUrl: frame.imageUrl,
    }));
  }

  if (nodes.length === 0 || changePoints.length === 0) {
    return [];
  }

  const sortedAll = nodes.slice().sort((left, right) => left.timestamp - right.timestamp);
  const start = sortedAll[0]!.timestamp;
  const end = sortedAll[sortedAll.length - 1]!.timestamp;
  const range = Math.max(end - start, 1);
  const visibleAnchors = changePoints.filter((node) => node.kind === 'effect' || node.kind === 'motion');
  const anchors = visibleAnchors.length > 0 ? visibleAnchors : changePoints;
  const frameNodes = [
    { id: 'frame-start', timestamp: start, label: translator.t('sessionView.timeline.frameStart') },
    ...anchors
      .slice()
      .sort((left, right) => left.timestamp - right.timestamp)
      .map((node) => ({
        id: `frame-${node.id}`,
        timestamp: node.timestamp,
        label: node.summary ?? formatFlowKind(node.kind, translator),
      })),
  ];
  const deduped = frameNodes.filter(
    (frame, index, all) => index === 0 || frame.timestamp !== all[index - 1]!.timestamp
  );

  return deduped.map((frame) => ({
    ...frame,
    timestampLabel: formatTimeLabel(frame.timestamp),
    positionPercent: ((frame.timestamp - start) / range) * 100,
  }));
}

export function buildReviewTimelineModel({
  nodes,
  translator,
  targetLabels,
  frameSnapshots = [],
  selectedNodeId,
  selectedFlowNodeId,
  includeAsync,
  includeMotion,
}: {
  nodes: FlowNode[];
  translator: UiTranslator;
  targetLabels: Map<string, string>;
  frameSnapshots?: RecordingWindowFrame[];
  selectedNodeId?: string;
  selectedFlowNodeId?: string;
  includeAsync: boolean;
  includeMotion: boolean;
}): ReviewTimelineViewModel {
  let includedNodes = nodes.slice().filter((node) => {
    if (!includeMotion && node.kind === 'motion') {
      return false;
    }

    if (!includeAsync && node.kind === 'task') {
      return false;
    }

    return true;
  });

  if (selectedNodeId) {
    const selectedNodeIds = collectAncestorNodeIds(
      includedNodes,
      includedNodes.filter((node) => node.targetNodeId === selectedNodeId).map((node) => node.id)
    );
    includedNodes = includedNodes.filter((node) => selectedNodeIds.has(node.id));
  }

  if (includedNodes.length === 0) {
    return {
      title: translator.t('sessionView.timeline.track.changes'),
      filmstripLabel: translator.t('sessionView.timeline.filmstrip'),
      trackLabel: translator.t('sessionView.timeline.track.changes'),
      frames: [],
      items: [],
      emptyLabel: translator.t('sessionView.timeline.empty.noRecordingWindow'),
    };
  }

  const sortedAsc = includedNodes.slice().sort((left, right) => left.timestamp - right.timestamp);
  const start = sortedAsc[0]!.timestamp;
  const end = sortedAsc[sortedAsc.length - 1]!.timestamp;
  const range = Math.max(end - start, 1);
  const selectedId = selectedFlowNodeId ?? null;
  const changePointNodes = buildChangePointNodes(includedNodes);
  const items = changePointNodes
    .slice()
    .sort((left, right) => right.timestamp - left.timestamp)
    .map((node) => ({
      id: node.id,
      kind: node.kind,
      kindLabel: formatFlowKind(node.kind, translator),
      summary: node.summary ?? formatFlowKind(node.kind, translator),
      timestampLabel: formatTimeLabel(node.timestamp),
      timestamp: node.timestamp,
      targetNodeId: node.targetNodeId,
      targetLabel: node.targetNodeId ? targetLabels.get(node.targetNodeId) : undefined,
      selected: node.id === selectedId,
      positionPercent: ((node.timestamp - start) / range) * 100,
    }));

  return {
    title: translator.t('sessionView.timeline.track.changes'),
    filmstripLabel: translator.t('sessionView.timeline.filmstrip'),
    trackLabel: translator.t('sessionView.timeline.track.changes'),
    frames: buildFilmstripFrames(includedNodes, changePointNodes, frameSnapshots, translator),
    items,
    startTimeLabel: formatTimeLabel(start),
    endTimeLabel: formatTimeLabel(end),
    durationLabel: sortedAsc.length > 1 ? formatDurationLabel(start, end) : undefined,
    emptyLabel: translator.t('sessionView.timeline.empty.noValuableChanges'),
  };
}
