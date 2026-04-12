import { createTranslator, formatPhaseLabel, type UiTranslator } from './i18n';
import {
  buildSessionDetailPane,
  type SessionDetailPaneViewModel,
} from './session-detail-view';
import type { DomNodeSnapshot, FlowNode, SessionStatusSnapshot } from './types';

export type SessionTone = 'muted' | 'pending' | 'positive';
export type SessionTimelineTrackId = 'events' | 'async' | 'changes' | 'visible';
export type SessionDomMarkerKind =
  | 'selected-root'
  | 'active-target'
  | 'related-target'
  | 'changed';

export interface SessionViewOptions {
  selectedNodeId?: string;
  selectedFlowNodeId?: string;
  visibleOnly?: boolean;
  includeAsync?: boolean;
  includeMotion?: boolean;
}

export interface SessionWindowSummary {
  title: string;
  visibleEffectCount: string;
  motionCount: string;
  totalNodeCount: string;
}

export interface SessionDomTreeNode {
  nodeId: string;
  label: string;
  markers: SessionDomMarkerKind[];
  selected: boolean;
  children: SessionDomTreeNode[];
}

export interface SessionDomTreeViewModel {
  root: SessionDomTreeNode;
  selectedNodeId?: string;
}

export interface SessionTimelineItem {
  id: string;
  kind: FlowNode['kind'];
  kindLabel: string;
  summary: string;
  timestampLabel: string;
  timestamp: number;
  trackId: SessionTimelineTrackId;
  targetNodeId?: string;
  targetLabel?: string;
  emphasis: 'primary' | 'secondary';
  selected: boolean;
  positionPercent: number;
}

export interface SessionTimelineTrackViewModel {
  id: SessionTimelineTrackId;
  label: string;
  items: SessionTimelineItem[];
}

export interface SessionTimelineViewModel {
  title: string;
  items: SessionTimelineItem[];
  tracks: SessionTimelineTrackViewModel[];
  startTimeLabel?: string;
  endTimeLabel?: string;
  durationLabel?: string;
  emptyLabel: string;
}

export type {
  SessionDetailCause,
  SessionDetailChange,
  SessionDetailDerivedResult,
  SessionDetailPaneViewModel,
  SessionDetailSection,
} from './session-detail-view';

export interface SessionFilterViewModel {
  visibleOnly: boolean;
  includeAsync: boolean;
  includeMotion: boolean;
  selectedNodeId?: string;
}

export interface SessionViewModel {
  stageLabel: string;
  stageTone: SessionTone;
  stageDescription: string;
  phaseLabel: string;
  sessionStatusLabel: string;
  targetLabel: string;
  selectorPreview: string;
  scopeLabel: string;
  recorderLabel: string;
  windowSummary: SessionWindowSummary;
  domTree: SessionDomTreeViewModel | null;
  timeline: SessionTimelineViewModel;
  detailPane: SessionDetailPaneViewModel;
  filters: SessionFilterViewModel;
}

function formatScopeLabel(
  observedRootCount: number,
  hasSelection: boolean,
  translator: UiTranslator
): string {
  if (!hasSelection) {
    return translator.t('session.scope.notSelected');
  }

  if (observedRootCount <= 1) {
    return translator.t('session.scope.targetRootOnly');
  }

  return translator.t('session.scope.targetAndShadowRoots', {
    count: observedRootCount - 1,
  });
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

function buildDomLabelIndex(root: DomNodeSnapshot | undefined): Map<string, string> {
  const labels = new Map<string, string>();
  if (!root) {
    return labels;
  }

  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    labels.set(current.nodeId, current.label);
    current.children.forEach((child) => {
      stack.push(child);
    });
  }

  return labels;
}

function buildFlowNodeIndex(nodes: FlowNode[]): Map<string, FlowNode> {
  return new Map(nodes.map((node) => [node.id, node]));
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

function collectRelatedTargetNodeIds(activeNode: FlowNode | null, nodesById: Map<string, FlowNode>): Set<string> {
  const relatedTargetNodeIds = new Set<string>();
  if (!activeNode) {
    return relatedTargetNodeIds;
  }

  const pending = [activeNode.id];
  const visited = new Set<string>();
  while (pending.length > 0) {
    const currentId = pending.pop()!;
    if (visited.has(currentId)) {
      continue;
    }

    visited.add(currentId);
    const node = nodesById.get(currentId);
    if (!node) {
      continue;
    }

    if (node.targetNodeId) {
      relatedTargetNodeIds.add(node.targetNodeId);
    }

    (node.causeIds ?? []).forEach((causeId) => {
      pending.push(causeId);
    });
  }

  return relatedTargetNodeIds;
}

function shouldHighlightTimelineNode(node: FlowNode): boolean {
  return node.kind === 'effect' || node.kind === 'motion' || node.kind === 'style-change';
}

function getTrackId(kind: FlowNode['kind']): SessionTimelineTrackId {
  switch (kind) {
    case 'event':
      return 'events';
    case 'task':
      return 'async';
    case 'dom-change':
    case 'style-change':
      return 'changes';
    case 'effect':
    case 'motion':
      return 'visible';
  }
}

function getTrackLabel(trackId: SessionTimelineTrackId, translator: UiTranslator): string {
  switch (trackId) {
    case 'events':
      return translator.t('sessionView.timeline.track.events');
    case 'async':
      return translator.t('sessionView.timeline.track.async');
    case 'changes':
      return translator.t('sessionView.timeline.track.changes');
    case 'visible':
      return translator.t('sessionView.timeline.track.visible');
  }
}

function buildTimelineItems({
  nodes,
  translator,
  targetLabels,
  options,
}: {
  nodes: FlowNode[];
  translator: UiTranslator;
  targetLabels: Map<string, string>;
  options: SessionFilterViewModel & { selectedFlowNodeId?: string };
}): SessionTimelineItem[] {
  let includedNodes = nodes.slice().filter((node) => {
    if (!options.includeMotion && node.kind === 'motion') {
      return false;
    }

    if (!options.includeAsync && node.kind === 'task') {
      return false;
    }

    return true;
  });

  if (options.selectedNodeId) {
    const selectedNodeIds = collectAncestorNodeIds(
      includedNodes,
      includedNodes
        .filter((node) => node.targetNodeId === options.selectedNodeId)
        .map((node) => node.id)
    );
    includedNodes = includedNodes.filter((node) => selectedNodeIds.has(node.id));
  }

  if (includedNodes.length === 0) {
    return [];
  }

  const sortedAsc = includedNodes.slice().sort((left, right) => left.timestamp - right.timestamp);
  const start = sortedAsc[0]!.timestamp;
  const end = sortedAsc[sortedAsc.length - 1]!.timestamp;
  const range = Math.max(end - start, 1);
  const selectedId = options.selectedFlowNodeId ?? null;

  return sortedAsc
    .map((node) => ({
      id: node.id,
      kind: node.kind,
      kindLabel: formatFlowKind(node.kind, translator),
      summary: node.summary ?? formatFlowKind(node.kind, translator),
      timestampLabel: formatTimeLabel(node.timestamp),
      timestamp: node.timestamp,
      trackId: getTrackId(node.kind),
      targetNodeId: node.targetNodeId,
      targetLabel: node.targetNodeId ? targetLabels.get(node.targetNodeId) : undefined,
      emphasis: shouldHighlightTimelineNode(node) ? ('primary' as const) : ('secondary' as const),
      selected: node.id === selectedId,
      positionPercent: ((node.timestamp - start) / range) * 100,
    }))
    .sort((left, right) => right.timestamp - left.timestamp);
}

function buildTimelineTracks(
  items: SessionTimelineItem[],
  translator: UiTranslator
): SessionTimelineTrackViewModel[] {
  const orderedTrackIds: SessionTimelineTrackId[] = ['events', 'async', 'changes', 'visible'];

  return orderedTrackIds.map((trackId) => ({
    id: trackId,
    label: getTrackLabel(trackId, translator),
    items: items
      .filter((item) => item.trackId === trackId)
      .slice()
      .sort((left, right) => left.timestamp - right.timestamp),
  }));
}

function mapDomTreeNode(
  node: DomNodeSnapshot,
  rootNodeId: string,
  selectedNodeId: string | undefined,
  activeTargetNodeId: string | undefined,
  relatedTargetNodeIds: Set<string>,
  changedNodeIds: Set<string>
): SessionDomTreeNode {
  const markers: SessionDomMarkerKind[] = [];
  if (node.nodeId === rootNodeId) {
    markers.push('selected-root');
  }
  if (changedNodeIds.has(node.nodeId)) {
    markers.push('changed');
  }
  if (relatedTargetNodeIds.has(node.nodeId)) {
    markers.push('related-target');
  }
  if (activeTargetNodeId === node.nodeId) {
    markers.push('active-target');
  }

  return {
    nodeId: node.nodeId,
    label: node.label,
    markers,
    selected: node.nodeId === selectedNodeId,
    children: node.children.map((child) =>
      mapDomTreeNode(
        child,
        rootNodeId,
        selectedNodeId,
        activeTargetNodeId,
        relatedTargetNodeIds,
        changedNodeIds
      )
    ),
  };
}

export function buildSessionViewModel(
  snapshot: SessionStatusSnapshot,
  translator: UiTranslator = createTranslator(),
  options: SessionViewOptions = {}
): SessionViewModel {
  const { session, recorder } = snapshot;
  const recordingWindow = snapshot.recordingWindow ?? null;
  const filters: SessionFilterViewModel = {
    visibleOnly: options.visibleOnly ?? false,
    includeAsync: options.includeAsync ?? true,
    includeMotion: options.includeMotion ?? true,
    selectedNodeId: options.selectedNodeId,
  };
  const targetLabels = buildDomLabelIndex(recordingWindow?.domTree);
  const timelineItems = recordingWindow
    ? buildTimelineItems({
        nodes: recordingWindow.nodes,
        translator,
        targetLabels,
        options: {
          ...filters,
          selectedNodeId: filters.selectedNodeId,
          selectedFlowNodeId: options.selectedFlowNodeId,
        },
      })
    : [];
  const timelineTracks = buildTimelineTracks(timelineItems, translator);
  const nodesById = buildFlowNodeIndex(recordingWindow?.nodes ?? []);
  const activeTimelineItem =
    (options.selectedFlowNodeId
      ? timelineItems.find((item) => item.id === options.selectedFlowNodeId)
      : undefined) ?? timelineItems[0];
  const activeFlowNode = activeTimelineItem ? nodesById.get(activeTimelineItem.id) ?? null : null;
  const relatedTargetNodeIds = collectRelatedTargetNodeIds(activeFlowNode, nodesById);
  const changedNodeIds = new Set(
    (recordingWindow?.nodes ?? [])
      .filter((node) => node.targetNodeId && node.kind !== 'event' && node.kind !== 'task')
      .map((node) => node.targetNodeId!)
  );
  const detailPane = buildSessionDetailPane(
    {
      timelineItems,
      nodes: recordingWindow?.nodes ?? [],
      selectedFlowNodeId: options.selectedFlowNodeId,
      targetLabels,
    },
    translator
  );
  const hasSelection = Boolean(session?.targetRootLabel);
  const rootEventCount = recorder.rootEventCount ?? 0;
  const ascendingTimelineItems = timelineItems.slice().sort((left, right) => left.timestamp - right.timestamp);

  let stageLabel = translator.t('session.stage.idle');
  let stageTone: SessionTone = 'muted';
  let stageDescription = translator.t('session.stage.idleDesc');

  if (session?.status === 'selecting') {
    stageLabel = translator.t('session.stage.selecting');
    stageTone = 'pending';
    stageDescription = translator.t('session.stage.selectingDesc');
  } else if (session?.status === 'recording' && !recorder.bootstrapped) {
    stageLabel = translator.t('session.stage.awaitingRecorder');
    stageTone = 'pending';
    stageDescription = translator.t('session.stage.awaitingRecorderDesc');
  } else if (session?.status === 'recording' && recorder.observedRootCount === 0) {
    stageLabel = translator.t('session.stage.recorderReady');
    stageTone = 'pending';
    stageDescription = translator.t('session.stage.recorderReadyDesc');
  } else if (session?.status === 'recording' && rootEventCount > 0) {
    stageLabel = translator.t('session.stage.capturingTimeline');
    stageTone = 'positive';
    stageDescription = translator.t('session.stage.capturingTimelineDesc');
  } else if (session?.status === 'recording') {
    stageLabel = translator.t('session.stage.capturingScope');
    stageTone = 'positive';
    stageDescription = translator.t('session.stage.capturingScopeDesc');
  } else if (session?.status === 'stopped') {
    stageLabel = translator.t('session.stage.stopped');
    stageTone = 'muted';
    stageDescription = translator.t('session.stage.stoppedDesc');
  }

  return {
    stageLabel,
    stageTone,
    stageDescription,
    phaseLabel: formatPhaseLabel(snapshot.phaseLabel, translator),
    sessionStatusLabel:
      session?.status === 'selecting'
        ? translator.t('session.status.selecting')
        : session?.status === 'recording'
          ? translator.t('session.status.recording')
          : session?.status === 'stopped'
            ? translator.t('session.status.stopped')
            : translator.t('session.status.idle'),
    targetLabel: session?.targetRootLabel ?? translator.t('session.targetRoot.none'),
    selectorPreview:
      session?.targetRootSelectorPreview ?? translator.t('session.selectorPreview.none'),
    scopeLabel: formatScopeLabel(recorder.observedRootCount, hasSelection, translator),
    recorderLabel: recorder.bootstrapped
      ? translator.t('session.recorder.connected')
      : translator.t('session.recorder.waiting'),
    windowSummary: {
      title: translator.t('sessionView.window.title'),
      visibleEffectCount: String(
        (recordingWindow?.nodes ?? []).filter((node) => node.kind === 'effect').length
      ),
      motionCount: String(
        (recordingWindow?.nodes ?? []).filter((node) => node.kind === 'motion').length
      ),
      totalNodeCount: String((recordingWindow?.nodes ?? []).length),
    },
    domTree:
      recordingWindow?.domTree
        ? {
            root: mapDomTreeNode(
              recordingWindow.domTree,
              recordingWindow.scope.rootNodeId,
              filters.selectedNodeId,
              activeFlowNode?.targetNodeId,
              relatedTargetNodeIds,
              changedNodeIds
            ),
            selectedNodeId: filters.selectedNodeId,
          }
        : null,
    timeline: {
      title: filters.selectedNodeId
        ? translator.t('sessionView.timeline.nodeChanges')
        : translator.t('sessionView.timeline.causalFlow'),
      items: timelineItems,
      tracks: timelineTracks,
      startTimeLabel: ascendingTimelineItems[0]
        ? formatTimeLabel(ascendingTimelineItems[0].timestamp)
        : undefined,
      endTimeLabel: ascendingTimelineItems[ascendingTimelineItems.length - 1]
        ? formatTimeLabel(ascendingTimelineItems[ascendingTimelineItems.length - 1]!.timestamp)
        : undefined,
      durationLabel:
        ascendingTimelineItems.length > 1
          ? formatDurationLabel(
              ascendingTimelineItems[0]!.timestamp,
              ascendingTimelineItems[ascendingTimelineItems.length - 1]!.timestamp
            )
          : undefined,
      emptyLabel: recordingWindow
        ? translator.t('sessionView.timeline.empty.noValuableChanges')
        : translator.t('sessionView.timeline.empty.noRecordingWindow'),
    },
    detailPane,
    filters,
  };
}
