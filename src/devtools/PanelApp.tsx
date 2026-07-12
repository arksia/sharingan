import { useEffect, useState } from 'react';
import { createTranslator } from '@/shared/i18n';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { RECORDER_WORKSPACE_PHASE } from '@/shared/session-phase';
import { buildSessionViewModel } from '@/shared/session-view';
import type { CommandResponse, SessionStatusSnapshot } from '@/shared/types';
import { DomTreePanel } from './components/dom-tree/DomTreePanel';
import { DetailPane } from './components/detail-pane/DetailPane';
import { FlowTimelinePanel } from './components/flow-timeline/FlowTimelinePanel';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: RECORDER_WORKSPACE_PHASE,
  recorder: {
    bootstrapped: false,
    observedRootCount: 0,
    observedNodeCount: 0,
    rootEventCount: 0,
    contextCount: 0,
    asyncContextCount: 0,
    mutationCount: 0,
    styleChangeCount: 0,
    computedStyleDiffCount: 0,
    stylesheetRuleChangeCount: 0,
    recentAsyncContextKinds: [],
    recentRootEvents: [],
    recentMutations: [],
    recentStyleChanges: [],
    recentComputedStyleDiffs: [],
    recentStylesheetRuleChanges: [],
  },
};

export default function PanelApp() {
  const [snapshot, setSnapshot] = useState<SessionStatusSnapshot>(EMPTY_SNAPSHOT);
  const [selectedNodeId, setSelectedNodeId] = useState<string | undefined>(undefined);
  const [selectedFlowNodeId, setSelectedFlowNodeId] = useState<string | undefined>(undefined);
  const [busyCommand, setBusyCommand] = useState<'pick' | 'start' | 'stop' | null>(null);
  const translator = createTranslator();

  useEffect(() => {
    sendToBackground<undefined, SessionStatusSnapshot>('GET_SESSION_STATUS')
      .then((data) => {
        if (data) {
          setSnapshot(data);
        }
      })
      .catch((error) => {
        console.error('[Sharingan] Failed to load session status:', error);
      });

    const removeListener = onMessage<SessionStatusSnapshot>((message) => {
      if (message.type === 'SESSION_STATUS' && message.payload) {
        setSnapshot(message.payload);
      }
    });

    return removeListener;
  }, []);

  const view = buildSessionViewModel(snapshot, translator, {
    selectedNodeId,
    selectedFlowNodeId,
  });
  const sessionStatus = snapshot.session?.status ?? 'idle';
  const canPickTarget =
    busyCommand === null && sessionStatus !== 'selecting-root' && sessionStatus !== 'recording';
  const canStartRecording = busyCommand === null && sessionStatus === 'root-selected';
  const canStopSession =
    busyCommand === null && sessionStatus !== 'idle' && sessionStatus !== 'stopped';

  async function runCommand(
    command: 'pick' | 'start' | 'stop',
    type: 'REQUEST_TARGET_SELECTION' | 'START_RECORDING' | 'STOP_SESSION'
  ): Promise<void> {
    setBusyCommand(command);
    try {
      const response = await sendToBackground<undefined, CommandResponse>(type);
      if (response?.success === false) {
        throw new Error(response.error ?? `${type} failed.`);
      }

      const nextSnapshot = await sendToBackground<undefined, SessionStatusSnapshot>(
        'GET_SESSION_STATUS'
      );
      if (nextSnapshot) {
        setSnapshot(nextSnapshot);
      }
    } catch (error) {
      console.error(`[Sharingan] Failed to run ${type}:`, error);
    } finally {
      setBusyCommand(null);
    }
  }

  return (
    <div className="panel-shell">
      <header className="workspace-header">
        <div className="workspace-title-block">
          <p className="eyebrow">{translator.t('brand.name')}</p>
          <h1>{translator.t('panel.title')}</h1>
          <p className="workspace-subtitle">{view.stageDescription}</p>
          <div className="workspace-header-meta" data-header-meta>
            <div className="workspace-header-meta-group">
              <span className="workspace-header-meta-label">{translator.t('popup.card.targetRoot')}</span>
              <strong className="workspace-header-meta-value">{view.targetLabel}</strong>
              <code className="workspace-header-meta-code">{view.selectorPreview}</code>
            </div>
            <div className="workspace-header-meta-group workspace-header-meta-stats">
              <span className="workspace-header-meta-stat">
                <span className="workspace-header-meta-label">
                  {translator.t('sessionView.window.visibleEffects')}
                </span>
                <strong className="workspace-header-meta-value">{view.windowSummary.visibleEffectCount}</strong>
              </span>
              <span className="workspace-header-meta-stat">
                <span className="workspace-header-meta-label">{translator.t('sessionView.window.motions')}</span>
                <strong className="workspace-header-meta-value">{view.windowSummary.motionCount}</strong>
              </span>
              <span className="workspace-header-meta-stat">
                <span className="workspace-header-meta-label">{translator.t('sessionView.window.totalNodes')}</span>
                <strong className="workspace-header-meta-value">{view.windowSummary.totalNodeCount}</strong>
              </span>
            </div>
          </div>
        </div>
        <div className="workspace-header-actions">
          <div className="workspace-control-strip">
            <button
              className="workspace-control-button"
              type="button"
              disabled={!canPickTarget}
              onClick={() => {
                void runCommand('pick', 'REQUEST_TARGET_SELECTION');
              }}
            >
              {translator.t('panel.action.pickTarget')}
            </button>
            <button
              className="workspace-control-button"
              type="button"
              disabled={!canStartRecording}
              onClick={() => {
                void runCommand('start', 'START_RECORDING');
              }}
            >
              {translator.t('panel.action.startRecording')}
            </button>
            <button
              className="workspace-control-button"
              type="button"
              disabled={!canStopSession}
              onClick={() => {
                void runCommand('stop', 'STOP_SESSION');
              }}
            >
              {translator.t('panel.action.stop')}
            </button>
          </div>
          <div className="workspace-status-strip">
          <span className={`status-pill status-${view.stageTone}`}>{view.stageLabel}</span>
          <span className="status-pill">{view.phaseLabel}</span>
          </div>
        </div>
      </header>

      <FlowTimelinePanel
        timeline={view.timeline}
        onSelectItem={(itemId) => {
          setSelectedFlowNodeId(itemId);
        }}
      />

      <main className="workspace-grid workspace-grid-bottom">
        <DomTreePanel
          domTree={view.domTree}
          translator={translator}
          onSelectNode={(nodeId) => {
            setSelectedNodeId((current) => (current === nodeId ? undefined : nodeId));
            setSelectedFlowNodeId(undefined);
          }}
        />
        <DetailPane detailPane={view.detailPane} translator={translator} />
      </main>
    </div>
  );
}
