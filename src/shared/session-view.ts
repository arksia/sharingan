import type { SessionStatusSnapshot } from './types';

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

export interface SessionViewModel {
  stageLabel: string;
  stageTone: SessionTone;
  stageDescription: string;
  targetLabel: string;
  selectorPreview: string;
  scopeLabel: string;
  recorderLabel: string;
  metrics: SessionMetric[];
  pipeline: SessionPipelineStep[];
}

function formatScopeLabel(observedRootCount: number, hasSelection: boolean): string {
  if (!hasSelection) {
    return 'Not selected';
  }

  if (observedRootCount <= 1) {
    return 'Target root only';
  }

  const shadowRootCount = observedRootCount - 1;
  return `1 target + ${shadowRootCount} shadow root${shadowRootCount === 1 ? '' : 's'}`;
}

export function buildSessionViewModel(snapshot: SessionStatusSnapshot): SessionViewModel {
  const { session, recorder } = snapshot;
  const hasSelection = Boolean(session?.targetRootLabel);

  let stageLabel = 'Idle';
  let stageTone: SessionTone = 'muted';
  let stageDescription = 'Choose a page target to begin recorder setup.';

  if (session?.status === 'selecting') {
    stageLabel = 'Selecting Root';
    stageTone = 'pending';
    stageDescription = 'Pick the page target in the inspected tab.';
  } else if (session?.status === 'recording' && !recorder.bootstrapped) {
    stageLabel = 'Awaiting Recorder';
    stageTone = 'pending';
    stageDescription = 'The root is selected. Waiting for the page recorder to activate.';
  } else if (session?.status === 'recording' && recorder.observedRootCount === 0) {
    stageLabel = 'Recorder Ready';
    stageTone = 'pending';
    stageDescription = 'Recorder is active and waiting for the first observed scope batch.';
  } else if (session?.status === 'recording') {
    stageLabel = 'Capturing Scope';
    stageTone = 'positive';
    stageDescription = 'Selected root and nested open shadow roots are being persisted.';
  } else if (session?.status === 'stopped') {
    stageLabel = 'Session Stopped';
    stageTone = 'muted';
    stageDescription = 'Capture is paused. Start a new target selection to continue.';
  }

  const pipeline: SessionPipelineStep[] = [
    {
      label: 'Select Root',
      detail: hasSelection ? 'Target root is locked for this session.' : 'Waiting for a target root.',
      status: hasSelection ? 'done' : session?.status === 'selecting' ? 'active' : 'pending',
    },
    {
      label: 'Boot Recorder',
      detail: recorder.bootstrapped
        ? 'Main World recorder is active.'
        : 'Recorder has not reported readiness yet.',
      status: recorder.bootstrapped
        ? 'done'
        : session?.status === 'recording'
          ? 'active'
          : 'pending',
    },
    {
      label: 'Collect Scope',
      detail:
        recorder.observedRootCount > 0
          ? `${recorder.observedRootCount} observed roots captured.`
          : 'No observed roots persisted yet.',
      status:
        recorder.observedRootCount > 0
          ? 'done'
          : recorder.bootstrapped
            ? 'active'
            : 'pending',
    },
    {
      label: 'Persist Session',
      detail:
        recorder.observedNodeCount > 0
          ? `${recorder.observedNodeCount} nodes are stored in the current snapshot summary.`
          : 'Append-only summary is waiting for the first persisted nodes.',
      status:
        recorder.observedNodeCount > 0
          ? 'done'
          : session?.status === 'recording'
            ? 'active'
            : 'pending',
    },
  ];

  return {
    stageLabel,
    stageTone,
    stageDescription,
    targetLabel: session?.targetRootLabel ?? 'No target root selected',
    selectorPreview:
      session?.targetRootSelectorPreview ?? 'Use the popup to choose a root on the active page.',
    scopeLabel: formatScopeLabel(recorder.observedRootCount, hasSelection),
    recorderLabel: recorder.bootstrapped ? 'Main World connected' : 'Waiting for injection',
    metrics: [
      { label: 'Observed Roots', value: String(recorder.observedRootCount) },
      { label: 'Observed Nodes', value: String(recorder.observedNodeCount) },
    ],
    pipeline,
  };
}
