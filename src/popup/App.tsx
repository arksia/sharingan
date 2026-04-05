import { useEffect, useState } from 'react';
import { createTranslator } from '@/shared/i18n';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { buildSessionViewModel } from '@/shared/session-view';
import type { CommandResponse, SessionRecord, SessionStatusSnapshot } from '@/shared/types';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: 'Milestone 7 stylesheet rule causality foundation',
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

export default function App() {
  const [snapshot, setSnapshot] = useState<SessionStatusSnapshot>(EMPTY_SNAPSHOT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const translator = createTranslator();

  useEffect(() => {
    sendToBackground<undefined, SessionStatusSnapshot>('GET_SESSION_STATUS')
      .then((data) => {
        if (data) {
          setSnapshot(data);
        }
      })
      .catch((reason) => {
        console.error('[Sharingan] Failed to load popup snapshot:', reason);
      });

    const removeListener = onMessage<SessionStatusSnapshot>((message) => {
      if (message.type === 'SESSION_STATUS' && message.payload) {
        setSnapshot(message.payload);
      }
    });

    return removeListener;
  }, []);

  const session = snapshot.session;
  const view = buildSessionViewModel(snapshot, translator);

  async function handleStart(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const response = await sendToBackground<undefined, CommandResponse<SessionRecord>>(
        'REQUEST_TARGET_SELECTION'
      );

      if (!response.success) {
        setError(response.error ?? translator.t('popup.error.startSelection'));
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : translator.t('popup.error.connectPage')
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleStop(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      await sendToBackground<undefined, CommandResponse>('STOP_SESSION');
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : translator.t('popup.error.stopSession')
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="popup-title-block">
          <p className="popup-eyebrow">{translator.t('brand.name')}</p>
          <h1>{translator.t('popup.title')}</h1>
          <p className="popup-subtitle">{view.stageDescription}</p>
        </div>
        <span className={`popup-status popup-status-${view.stageTone}`}>
          {view.stageLabel}
        </span>
      </header>

      <section className="popup-summary-band">
        <div>
          <span className="popup-summary-label">{translator.t('popup.summary.recorder')}</span>
          <strong>{view.recorderLabel}</strong>
        </div>
        <div>
          <span className="popup-summary-label">{translator.t('popup.summary.scope')}</span>
          <strong>{view.scopeLabel}</strong>
        </div>
      </section>

      <section className="popup-metric-grid">
        {view.metrics.map((metric) => (
          <article key={metric.label} className="popup-metric-card">
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </article>
        ))}
      </section>

      <section className="popup-card">
        <h2>{translator.t('popup.card.targetRoot')}</h2>
        {session?.targetRootLabel ? (
          <>
            <strong>{view.targetLabel}</strong>
            <code>{view.selectorPreview}</code>
          </>
        ) : (
          <p>{translator.t('popup.targetRoot.empty')}</p>
        )}
      </section>

      <section className="popup-card">
        <h2>{translator.t('popup.card.capturePipeline')}</h2>
        <div className="popup-step-list">
          {view.pipeline.map((step) => (
            <div key={step.label} className={`popup-step popup-step-${step.status}`}>
              <div className="popup-step-marker" />
              <div>
                <strong>{step.label}</strong>
                <p>{step.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="popup-card">
        <h2>{translator.t('popup.card.sessionContext')}</h2>
        <div className="popup-context-grid">
          <div>
            <span>{translator.t('popup.session.status')}</span>
            <strong>{view.sessionStatusLabel}</strong>
          </div>
          <div>
            <span>{translator.t('popup.session.phase')}</span>
            <strong>{view.phaseLabel}</strong>
          </div>
        </div>
      </section>

      {error ? <div className="popup-error">{error}</div> : null}

      <footer className="popup-actions">
        <button className="popup-button popup-button-primary" onClick={handleStart} disabled={busy}>
          {busy ? translator.t('popup.button.working') : translator.t('popup.button.chooseRoot')}
        </button>
        <button className="popup-button" onClick={handleStop} disabled={busy}>
          {translator.t('popup.button.stopSession')}
        </button>
      </footer>
    </div>
  );
}
