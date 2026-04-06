import { useEffect, useState } from 'react';
import { createTranslator } from '@/shared/i18n';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { RECORDER_WORKSPACE_PHASE } from '@/shared/session-phase';
import { buildSessionViewModel } from '@/shared/session-view';
import type { CommandResponse, SessionRecord, SessionStatusSnapshot } from '@/shared/types';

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
  const recentChanges = view.timeline.items.slice(0, 3);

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
        <span className={`popup-status popup-status-${view.stageTone}`}>{view.stageLabel}</span>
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
        <article className="popup-metric-card">
          <span>{translator.t('sessionView.window.visibleEffects')}</span>
          <strong>{view.windowSummary.visibleEffectCount}</strong>
        </article>
        <article className="popup-metric-card">
          <span>{translator.t('sessionView.window.motions')}</span>
          <strong>{view.windowSummary.motionCount}</strong>
        </article>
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
        <h2>{view.windowSummary.title}</h2>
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

      <section className="popup-card">
        <h2>{view.timeline.title}</h2>
        {recentChanges.length > 0 ? (
          <div className="popup-step-list">
            {recentChanges.map((item) => (
              <div key={item.id} className="popup-step popup-step-done">
                <div className="popup-step-marker" />
                <div>
                  <strong>{item.summary}</strong>
                  <p>
                    {item.kindLabel} · {item.timestampLabel}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p>{view.timeline.emptyLabel}</p>
        )}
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
