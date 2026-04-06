import {
  createTranslator,
  formatPhaseLabel,
  type UiTranslator,
} from './i18n';
import type {
  AsyncContextKind,
  DomNodeSnapshot,
  FlowNode,
  SessionStatusSnapshot,
} from './types';

export type SessionTone = 'muted' | 'pending' | 'positive';
export type SessionStepStatus = 'pending' | 'active' | 'done';

export interface SessionMetric {
  label: string;
  value: string;
}

export interface SessionPipelineStep {
  label: string;
  detail: string;
  status: SessionStepStatus;
}

export interface SessionRecentRootEvent {
  eventId: string;
  type: string;
  targetLabel: string;
  timeLabel: string;
}

export interface SessionAsyncSummary {
  asyncContextCount: string;
  totalContextCount: string;
  recentKinds: string[];
  stateLabel: string;
  note: string;
}

export interface SessionRecentMutation {
  mutationId: string;
  typeLabel: string;
  targetLabel: string;
  timeLabel: string;
  attributionLabel: string;
}

export interface SessionMutationSummary {
  mutationCount: string;
  attributedCount: string;
  recentMutations: SessionRecentMutation[];
  stateLabel: string;
  note: string;
}

export interface SessionRecentStyleChange {
  styleChangeId: string;
  sourceLabel: string;
  propertyLabel: string;
  targetLabel: string;
  timeLabel: string;
  attributionLabel: string;
}

export interface SessionStyleSummary {
  styleChangeCount: string;
  attributedCount: string;
  recentStyleChanges: SessionRecentStyleChange[];
  stateLabel: string;
  note: string;
}

export interface SessionRecentStylesheetRuleChange {
  stylesheetRuleChangeId: string;
  sourceLabel: string;
  selectorText: string;
  propertyLabel: string;
  timeLabel: string;
  attributionLabel: string;
}

export interface SessionStylesheetSummary {
  stylesheetRuleChangeCount: string;
  attributedCount: string;
  recentRuleChanges: SessionRecentStylesheetRuleChange[];
  stateLabel: string;
  note: string;
}

export interface SessionRecentComputedStyleDiff {
  computedStyleDiffId: string;
  sourceLabel: string;
  propertyLabel: string;
  targetLabel: string;
  timeLabel: string;
  changeLabel: string;
  attributionLabel: string;
}

export interface SessionComputedStyleSummary {
  computedStyleDiffCount: string;
  attributedCount: string;
  recentDiffs: SessionRecentComputedStyleDiff[];
  stateLabel: string;
  note: string;
}

export interface SessionSignalSummary {
  rootEvents: SessionRecentRootEvent[];
  asyncKinds: string[];
}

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
  metrics: SessionMetric[];
  pipeline: SessionPipelineStep[];
  recentRootEvents: SessionRecentRootEvent[];
  asyncSummary: SessionAsyncSummary;
  mutationSummary: SessionMutationSummary;
  styleSummary: SessionStyleSummary;
  stylesheetSummary: SessionStylesheetSummary;
  computedStyleSummary: SessionComputedStyleSummary;
  signalSummary: SessionSignalSummary;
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

function formatAsyncKind(kind: AsyncContextKind, translator: UiTranslator): string {
  switch (kind) {
    case 'timeout':
      return translator.t('session.async.timeout');
    case 'raf':
      return translator.t('session.async.raf');
    case 'message-channel':
      return translator.t('session.async.messageChannel');
    case 'microtask':
      return translator.t('session.async.microtask');
    case 'promise-then':
      return translator.t('session.async.promiseThen');
    case 'promise-catch':
      return translator.t('session.async.promiseCatch');
    case 'promise-finally':
      return translator.t('session.async.promiseFinally');
  }
}

function formatMutationAttribution(hasAttribution: boolean, translator: UiTranslator): string {
  return hasAttribution
    ? translator.t('session.mutation.attributed')
    : translator.t('session.mutation.unattributed');
}

function formatStyleAttribution(hasAttribution: boolean, translator: UiTranslator): string {
  return hasAttribution
    ? translator.t('session.style.attributed')
    : translator.t('session.style.unattributed');
}

function formatStylesheetRuleAttribution(hasAttribution: boolean, translator: UiTranslator): string {
  return hasAttribution
    ? translator.t('session.stylesheetRule.attributed')
    : translator.t('session.stylesheetRule.unattributed');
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
    includedNodes = includedNodes.filter((node) =>
      shouldHighlightTimelineNode(node, options.includeMotion)
    );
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
  const contextCount = recorder.contextCount ?? 0;
  const asyncContextCount = recorder.asyncContextCount ?? 0;
  const recentRootEvents = (recorder.recentRootEvents ?? []).map((event) => ({
    eventId: event.eventId,
    type: event.type,
    targetLabel: event.targetLabel,
    timeLabel: formatTimeLabel(event.timestamp),
  }));
  const recentAsyncKinds = (recorder.recentAsyncContextKinds ?? []).map((kind) =>
    formatAsyncKind(kind, translator)
  );
  const recentMutations = (recorder.recentMutations ?? []).map((mutation) => ({
    mutationId: mutation.mutationId,
    typeLabel: mutation.type,
    targetLabel: mutation.targetLabel,
    timeLabel: formatTimeLabel(mutation.timestamp),
    attributionLabel: formatMutationAttribution(mutation.hasAttribution, translator),
  }));
  const recentStyleChanges = (recorder.recentStyleChanges ?? []).map((styleChange) => ({
    styleChangeId: styleChange.styleChangeId,
    sourceLabel: styleChange.source,
    propertyLabel: styleChange.property,
    targetLabel: styleChange.targetLabel,
    timeLabel: formatTimeLabel(styleChange.timestamp),
    attributionLabel: formatStyleAttribution(styleChange.hasAttribution, translator),
  }));
  const recentStylesheetRuleChanges = (recorder.recentStylesheetRuleChanges ?? []).map((change) => ({
    stylesheetRuleChangeId: change.stylesheetRuleChangeId,
    sourceLabel: change.source,
    selectorText: change.selectorText,
    propertyLabel: change.property ?? translator.t('session.stylesheetRule.propertyFallback'),
    timeLabel: formatTimeLabel(change.timestamp),
    attributionLabel: formatStylesheetRuleAttribution(change.hasAttribution, translator),
  }));
  const recentComputedStyleDiffs = (recorder.recentComputedStyleDiffs ?? []).map((diff) => ({
    computedStyleDiffId: diff.computedStyleDiffId,
    sourceLabel: diff.source,
    propertyLabel: diff.property,
    targetLabel: diff.targetLabel,
    timeLabel: formatTimeLabel(diff.timestamp),
    changeLabel: `${diff.oldValue} -> ${diff.newValue}`,
    attributionLabel: formatStyleAttribution(diff.hasAttribution, translator),
  }));
  const mutationCount = recorder.mutationCount ?? 0;
  const styleChangeCount = recorder.styleChangeCount ?? 0;
  const stylesheetRuleChangeCount = recorder.stylesheetRuleChangeCount ?? 0;
  const computedStyleDiffCount = recorder.computedStyleDiffCount ?? 0;
  const attributedRecentMutations = (recorder.recentMutations ?? []).filter(
    (mutation) => mutation.hasAttribution
  ).length;
  const attributedRecentStyleChanges = (recorder.recentStyleChanges ?? []).filter(
    (styleChange) => styleChange.hasAttribution
  ).length;
  const attributedRecentStylesheetRuleChanges = (recorder.recentStylesheetRuleChanges ?? []).filter(
    (change) => change.hasAttribution
  ).length;
  const attributedRecentComputedStyleDiffs = (recorder.recentComputedStyleDiffs ?? []).filter(
    (diff) => diff.hasAttribution
  ).length;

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

  const pipeline: SessionPipelineStep[] = [
    {
      label: translator.t('session.pipeline.selectRoot'),
      detail: hasSelection
        ? translator.t('session.pipeline.selectRootDone')
        : translator.t('session.pipeline.selectRootPending'),
      status: hasSelection ? 'done' : session?.status === 'selecting' ? 'active' : 'pending',
    },
    {
      label: translator.t('session.pipeline.bootRecorder'),
      detail: recorder.bootstrapped
        ? translator.t('session.pipeline.bootRecorderDone')
        : translator.t('session.pipeline.bootRecorderPending'),
      status: recorder.bootstrapped
        ? 'done'
        : session?.status === 'recording'
          ? 'active'
          : 'pending',
    },
    {
      label: translator.t('session.pipeline.collectScope'),
      detail:
        recorder.observedRootCount > 0
          ? translator.t('session.pipeline.collectScopeDone', {
              count: recorder.observedRootCount,
            })
          : translator.t('session.pipeline.collectScopePending'),
      status:
        recorder.observedRootCount > 0
          ? 'done'
          : recorder.bootstrapped
            ? 'active'
            : 'pending',
    },
    {
      label: translator.t('session.pipeline.persistTimeline'),
      detail:
        rootEventCount > 0 || contextCount > 0
          ? translator.t('session.pipeline.persistTimelineDone', {
              rootEvents: rootEventCount,
              contexts: contextCount,
            })
          : translator.t('session.pipeline.persistTimelinePending'),
      status:
        rootEventCount > 0 && contextCount > 0
          ? 'done'
          : recorder.observedNodeCount > 0
            ? 'active'
            : 'pending',
    },
  ];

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
    metrics: [
      { label: translator.t('session.metric.observedRoots'), value: String(recorder.observedRootCount) },
      { label: translator.t('session.metric.observedNodes'), value: String(recorder.observedNodeCount) },
      { label: translator.t('session.metric.rootEvents'), value: String(rootEventCount) },
      { label: translator.t('session.metric.contexts'), value: String(contextCount) },
      { label: translator.t('session.metric.mutations'), value: String(mutationCount) },
      { label: translator.t('session.metric.styleChanges'), value: String(styleChangeCount) },
      { label: translator.t('session.metric.computedDiffs'), value: String(computedStyleDiffCount) },
      {
        label: translator.t('session.metric.stylesheetRules'),
        value: String(stylesheetRuleChangeCount),
      },
    ],
    pipeline,
    recentRootEvents,
    asyncSummary: {
      asyncContextCount: String(asyncContextCount),
      totalContextCount: String(contextCount),
      recentKinds: recentAsyncKinds,
      stateLabel:
        asyncContextCount > 0
          ? translator.t('session.async.stateObserved')
          : translator.t('session.async.stateWaiting'),
      note: translator.t('session.async.note'),
    },
    mutationSummary: {
      mutationCount: String(mutationCount),
      attributedCount: String(attributedRecentMutations),
      recentMutations,
      stateLabel:
        mutationCount > 0
          ? translator.t('session.mutation.stateActive')
          : translator.t('session.mutation.stateWaiting'),
      note: translator.t('session.mutation.note'),
    },
    styleSummary: {
      styleChangeCount: String(styleChangeCount),
      attributedCount: String(attributedRecentStyleChanges),
      recentStyleChanges,
      stateLabel:
        styleChangeCount > 0
          ? translator.t('session.style.stateActive')
          : translator.t('session.style.stateWaiting'),
      note: translator.t('session.style.note'),
    },
    stylesheetSummary: {
      stylesheetRuleChangeCount: String(stylesheetRuleChangeCount),
      attributedCount: String(attributedRecentStylesheetRuleChanges),
      recentRuleChanges: recentStylesheetRuleChanges,
      stateLabel:
        stylesheetRuleChangeCount > 0
          ? translator.t('session.stylesheetRule.stateActive')
          : translator.t('session.stylesheetRule.stateWaiting'),
      note: translator.t('session.stylesheetRule.note'),
    },
    computedStyleSummary: {
      computedStyleDiffCount: String(computedStyleDiffCount),
      attributedCount: String(attributedRecentComputedStyleDiffs),
      recentDiffs: recentComputedStyleDiffs,
      stateLabel:
        computedStyleDiffCount > 0
          ? translator.t('session.computed.stateActive')
          : translator.t('session.computed.stateWaiting'),
      note: translator.t('session.computed.note'),
    },
    signalSummary: {
      rootEvents: recentRootEvents,
      asyncKinds: recentAsyncKinds,
    },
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
      emptyLabel: translator.t('sessionView.timeline.empty.noValuableChanges'),
    },
    detailPane,
    filters,
  };
}
