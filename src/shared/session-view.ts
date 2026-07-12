import { createTranslator, formatPhaseLabel, type UiTranslator } from './i18n';
import {
  buildReviewTimelineModel,
  type ReviewChangePointViewModel,
  type ReviewFrameViewModel,
} from './review-model';
import {
  buildSessionDetailPane,
  type SessionDetailPaneViewModel,
} from './session-detail-view';
import type { DomNodeSnapshot, FlowNode, SessionStatus, SessionStatusSnapshot } from './types';

export type SessionTone = 'muted' | 'pending' | 'positive';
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

export type SessionTimelineItem = ReviewChangePointViewModel;
export type SessionTimelineFrame = ReviewFrameViewModel;

export interface SessionTimelineViewModel {
  title: string;
  filmstripLabel: string;
  trackLabel: string;
  frames: SessionTimelineFrame[];
  items: SessionTimelineItem[];
  startTimeLabel?: string;
  endTimeLabel?: string;
  durationLabel?: string;
  emptyLabel: string;
}

export type {
  SessionDetailCause,
  SessionDetailChange,
  SessionDetailDerivedResult,
  SessionDetailFrameContext,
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

function getMissingRecordingWindowLabel(
  status: SessionStatus | undefined,
  translator: UiTranslator
): string {
  switch (status) {
    case 'root-selected':
      return translator.t('session.stage.awaitingRecorderDesc');
    case 'recording':
      return translator.t('session.stage.capturingTimelineDesc');
    case 'selecting-root':
      return translator.t('session.stage.selectingDesc');
    default:
      return translator.t('sessionView.timeline.empty.noRecordingWindow');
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
  const reviewWindow = session?.status === 'stopped' ? recordingWindow : null;
  const missingRecordingWindowLabel = getMissingRecordingWindowLabel(session?.status, translator);
  const filters: SessionFilterViewModel = {
    visibleOnly: options.visibleOnly ?? false,
    includeAsync: options.includeAsync ?? true,
    includeMotion: options.includeMotion ?? true,
    selectedNodeId: options.selectedNodeId,
  };
  const targetLabels = buildDomLabelIndex(reviewWindow?.domTree);
  const timeline = reviewWindow
      ? buildReviewTimelineModel({
        nodes: reviewWindow.nodes,
        translator,
        targetLabels,
        frameSnapshots: reviewWindow.frames,
        selectedNodeId: filters.selectedNodeId,
        selectedFlowNodeId: options.selectedFlowNodeId,
        includeAsync: filters.includeAsync,
        includeMotion: filters.includeMotion,
      })
    : {
        title: translator.t('sessionView.timeline.track.changes'),
        filmstripLabel: translator.t('sessionView.timeline.filmstrip'),
        trackLabel: translator.t('sessionView.timeline.track.changes'),
        frames: [],
        items: [],
        emptyLabel: missingRecordingWindowLabel,
      };
  const timelineItems = timeline.items;
  const nodesById = buildFlowNodeIndex(reviewWindow?.nodes ?? []);
  const activeTimelineItem =
    (options.selectedFlowNodeId
      ? timelineItems.find((item) => item.id === options.selectedFlowNodeId)
      : undefined) ?? timelineItems[0];
  const activeFlowNode = activeTimelineItem ? nodesById.get(activeTimelineItem.id) ?? null : null;
  const relatedTargetNodeIds = collectRelatedTargetNodeIds(activeFlowNode, nodesById);
  const changedNodeIds = new Set(
    (reviewWindow?.nodes ?? [])
      .filter((node) => node.targetNodeId && node.kind !== 'event' && node.kind !== 'task')
      .map((node) => node.targetNodeId!)
  );
  const detailPane = buildSessionDetailPane(
    {
      timelineItems,
      frames: timeline.frames,
      nodes: reviewWindow?.nodes ?? [],
      selectedFlowNodeId: options.selectedFlowNodeId,
      targetLabels,
    },
    translator
  );
  const hasSelection = Boolean(session?.targetRootLabel);

  let stageLabel = translator.t('session.stage.idle');
  let stageTone: SessionTone = 'muted';
  let stageDescription = translator.t('session.stage.idleDesc');

  switch (session?.status) {
    case 'selecting-root':
      stageLabel = translator.t('session.stage.selecting');
      stageTone = 'pending';
      stageDescription = translator.t('session.stage.selectingDesc');
      break;
    case 'root-selected':
      stageLabel = translator.t('session.stage.awaitingRecorder');
      stageTone = 'pending';
      stageDescription = translator.t('session.stage.awaitingRecorderDesc');
      break;
    case 'recording':
      stageLabel = translator.t('session.stage.capturingTimeline');
      stageTone = 'positive';
      stageDescription = translator.t('session.stage.capturingTimelineDesc');
      break;
    case 'stopped':
      stageLabel = translator.t('session.stage.stopped');
      stageTone = 'muted';
      stageDescription = translator.t('session.stage.stoppedDesc');
      break;
  }

  return {
    stageLabel,
    stageTone,
    stageDescription,
    phaseLabel: formatPhaseLabel(snapshot.phaseLabel, translator),
    sessionStatusLabel:
      session?.status === 'selecting-root'
        ? translator.t('session.status.selecting')
        : session?.status === 'root-selected'
          ? translator.t('session.stage.awaitingRecorder')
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
        (reviewWindow?.nodes ?? []).filter((node) => node.kind === 'effect').length
      ),
      motionCount: String(
        (reviewWindow?.nodes ?? []).filter((node) => node.kind === 'motion').length
      ),
      totalNodeCount: String((reviewWindow?.nodes ?? []).length),
    },
    domTree:
      reviewWindow?.domTree
        ? {
            root: mapDomTreeNode(
              reviewWindow.domTree,
              reviewWindow.scope.rootNodeId,
              filters.selectedNodeId,
              activeFlowNode?.targetNodeId,
              relatedTargetNodeIds,
              changedNodeIds
            ),
            selectedNodeId: filters.selectedNodeId,
          }
        : null,
    timeline: {
      ...timeline,
      emptyLabel: reviewWindow ? timeline.emptyLabel : missingRecordingWindowLabel,
    },
    detailPane,
    filters,
  };
}
