import {
  createTranslator,
  formatPhaseLabel,
  type UiTranslator,
} from './i18n';
import type {
  DomNodeSnapshot,
  FlowNode,
  SessionStatusSnapshot,
} from './types';

export type SessionTone = 'muted' | 'pending' | 'positive';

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
  markers: string[];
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
  targetNodeId?: string;
  targetLabel?: string;
  emphasis: 'primary' | 'secondary';
  selected: boolean;
}

export interface SessionTimelineViewModel {
  title: string;
  items: SessionTimelineItem[];
  emptyLabel: string;
}

export interface SessionDetailSection {
  label: string;
  value: string;
}

export interface SessionDetailPaneViewModel {
  title: string;
  sections: SessionDetailSection[];
  causeIds: string[];
  emptyLabel?: string;
}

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

  const shadowRootCount = observedRootCount - 1;
  return translator.t('session.scope.targetAndShadowRoots', {
    count: shadowRootCount,
  });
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

function buildDomLabelIndex(root: DomNodeSnapshot | undefined): Map<string, string> {
  const labels = new Map<string, string>();
  if (!root) {
    return labels;
  }

  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    labels.set(current.nodeId, current.label);
    for (const child of current.children) {
      stack.push(child);
    }
  }

  return labels;
}

function mapDomTreeNode(
  node: DomNodeSnapshot,
  selectedNodeId: string | undefined
): SessionDomTreeNode {
  return {
    nodeId: node.nodeId,
    label: node.label,
    markers: node.markers.slice(),
    selected: node.nodeId === selectedNodeId,
    children: node.children.map((child) => mapDomTreeNode(child, selectedNodeId)),
  };
}

function collectAncestorNodeIds(nodes: FlowNode[], initialNodeIds: string[]): Set<string> {
  const pending = [...initialNodeIds];
  const collected = new Set(initialNodeIds);
  const causeIndex = new Map<string, string[]>();

  for (const node of nodes) {
    causeIndex.set(node.id, node.causeIds ?? []);
  }

  while (pending.length > 0) {
    const currentId = pending.pop()!;
    for (const causeId of causeIndex.get(currentId) ?? []) {
      if (collected.has(causeId)) {
        continue;
      }

      collected.add(causeId);
      pending.push(causeId);
    }
  }

  return collected;
}

function shouldHighlightTimelineNode(node: FlowNode, includeMotion: boolean): boolean {
  return node.kind === 'effect' || (includeMotion && node.kind === 'motion');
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
  const sortedNodes = nodes.slice().sort((left, right) => right.timestamp - left.timestamp);
  const visibleOnly = options.selectedNodeId ? false : options.visibleOnly;

  let includedNodes = sortedNodes.filter((node) => {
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
  } else if (visibleOnly) {
    const highlightedNodes = includedNodes.filter((node) =>
      shouldHighlightTimelineNode(node, options.includeMotion)
    );
    includedNodes = highlightedNodes.length > 0 ? highlightedNodes : includedNodes;
  }

  return includedNodes.map((node) => ({
    id: node.id,
    kind: node.kind,
    kindLabel: formatFlowKind(node.kind, translator),
    summary: node.summary ?? formatFlowKind(node.kind, translator),
    timestampLabel: formatTimeLabel(node.timestamp),
    targetNodeId: node.targetNodeId,
    targetLabel: node.targetNodeId ? targetLabels.get(node.targetNodeId) : undefined,
    emphasis: shouldHighlightTimelineNode(node, options.includeMotion) ? 'primary' : 'secondary',
    selected: node.id === options.selectedFlowNodeId,
  }));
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

function buildDetailPane({
  timelineItems,
  nodes,
  selectedFlowNodeId,
  targetLabels,
  translator,
}: {
  timelineItems: SessionTimelineItem[];
  nodes: FlowNode[];
  selectedFlowNodeId?: string;
  targetLabels: Map<string, string>;
  translator: UiTranslator;
}): SessionDetailPaneViewModel {
  const activeItem =
    (selectedFlowNodeId
      ? timelineItems.find((item) => item.id === selectedFlowNodeId)
      : undefined) ?? timelineItems[0];

  if (!activeItem) {
    return {
      title: translator.t('sessionView.detail.title'),
      sections: [],
      causeIds: [],
      emptyLabel: translator.t('sessionView.detail.empty'),
    };
  }

  const activeNode = nodes.find((node) => node.id === activeItem.id) ?? null;
  if (!activeNode) {
    return {
      title: translator.t('sessionView.detail.title'),
      sections: [],
      causeIds: [],
      emptyLabel: translator.t('sessionView.detail.empty'),
    };
  }

  const sections: SessionDetailSection[] = [
    {
      label: translator.t('sessionView.detail.kind'),
      value: formatFlowKind(activeNode.kind, translator),
    },
    {
      label: translator.t('sessionView.detail.attribution'),
      value: formatNodeAttribution(activeNode.attribution, translator),
    },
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
    causeIds: activeNode.causeIds ?? [],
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
    visibleOnly: options.visibleOnly ?? true,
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
  const detailPane = buildDetailPane({
    timelineItems,
    nodes: recordingWindow?.nodes ?? [],
    selectedFlowNodeId: options.selectedFlowNodeId,
    targetLabels,
    translator,
  });
  const hasSelection = Boolean(session?.targetRootLabel);
  const rootEventCount = recorder.rootEventCount ?? 0;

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
    domTree: recordingWindow
      ? {
          root: mapDomTreeNode(recordingWindow.domTree, filters.selectedNodeId),
          selectedNodeId: filters.selectedNodeId,
        }
      : null,
    timeline: {
      title: filters.selectedNodeId
        ? translator.t('sessionView.timeline.nodeChanges')
        : translator.t('sessionView.timeline.visibleChanges'),
      items: timelineItems,
      emptyLabel: recordingWindow
        ? translator.t('sessionView.timeline.empty.noValuableChanges')
        : translator.t('sessionView.timeline.empty.noRecordingWindow'),
    },
    detailPane,
    filters,
  };
}
