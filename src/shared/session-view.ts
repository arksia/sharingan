import {
  createTranslator,
  formatPhaseLabel,
  type UiTranslator,
} from './i18n';
import type { AsyncContextKind, SessionStatusSnapshot } from './types';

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

export function buildSessionViewModel(
  snapshot: SessionStatusSnapshot,
  translator: UiTranslator = createTranslator()
): SessionViewModel {
  const { session, recorder } = snapshot;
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
  };
}
