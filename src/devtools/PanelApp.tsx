import { useEffect, useState } from 'react';
import { createTranslator } from '@/shared/i18n';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { RECORDER_WORKSPACE_PHASE } from '@/shared/session-phase';
import { buildSessionViewModel, type SessionFilterViewModel } from '@/shared/session-view';
import type { SessionStatusSnapshot } from '@/shared/types';
import { DomTreePanel } from './components/dom-tree/DomTreePanel';
import { DetailPane } from './components/detail-pane/DetailPane';
import { FlowFilters } from './components/filters/FlowFilters';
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
  const [filters, setFilters] = useState<Pick<SessionFilterViewModel, 'visibleOnly' | 'includeAsync' | 'includeMotion'>>({
    visibleOnly: true,
    includeAsync: true,
    includeMotion: true,
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | undefined>(undefined);
  const [selectedFlowNodeId, setSelectedFlowNodeId] = useState<string | undefined>(undefined);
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
    ...filters,
    selectedNodeId,
    selectedFlowNodeId,
  });

  return (
    <div className="panel-shell">
      <header className="workspace-header">
        <div className="workspace-title-block">
          <p className="eyebrow">{translator.t('brand.name')}</p>
          <h1>{translator.t('panel.title')}</h1>
          <p className="workspace-subtitle">{view.stageDescription}</p>
        </div>
        <div className="workspace-status-strip">
          <span className="status-pill">{view.phaseLabel}</span>
          <span className={`status-pill status-${view.stageTone}`}>{view.stageLabel}</span>
        </div>
      </header>

      <section className="workspace-summary-strip">
        <article className="summary-card summary-card-root">
          <span>{translator.t('popup.card.targetRoot')}</span>
          <strong>{view.targetLabel}</strong>
          <code>{view.selectorPreview}</code>
        </article>
        <article className="summary-card">
          <span>{translator.t('sessionView.window.visibleEffects')}</span>
          <strong>{view.windowSummary.visibleEffectCount}</strong>
        </article>
        <article className="summary-card">
          <span>{translator.t('sessionView.window.motions')}</span>
          <strong>{view.windowSummary.motionCount}</strong>
        </article>
        <article className="summary-card">
          <span>{translator.t('sessionView.window.totalNodes')}</span>
          <strong>{view.windowSummary.totalNodeCount}</strong>
        </article>
      </section>

      <main className="workspace-grid">
        <DomTreePanel
          domTree={view.domTree}
          translator={translator}
          onSelectNode={(nodeId) => {
            setSelectedNodeId((current) => (current === nodeId ? undefined : nodeId));
            setSelectedFlowNodeId(undefined);
          }}
        />

        <section className="workspace-column workspace-column-main">
          <div className="workspace-column-header">
            <h2>{view.timeline.title}</h2>
            <span className="workspace-column-meta">{view.sessionStatusLabel}</span>
          </div>
          <FlowFilters
            filters={view.filters}
            translator={translator}
            onChange={(next) => {
              setFilters((current) => ({ ...current, ...next }));
              setSelectedFlowNodeId(undefined);
            }}
          />
          <FlowTimelinePanel
            timeline={view.timeline}
            onSelectItem={(itemId) => {
              setSelectedFlowNodeId(itemId);
            }}
          />
        </section>

        <DetailPane detailPane={view.detailPane} translator={translator} />
      </main>
    </div>
  );
}
