import { useEffect, useState } from 'react';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { buildSessionViewModel } from '@/shared/session-view';
import type { CommandResponse, SessionRecord, SessionStatusSnapshot } from '@/shared/types';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: 'Milestone 2 root event foundation',
  recorder: {
    bootstrapped: false,
    observedRootCount: 0,
    observedNodeCount: 0,
    rootEventCount: 0,
    contextCount: 0,
    recentRootEvents: [],
  },
};

export default function App() {
  const [snapshot, setSnapshot] = useState<SessionStatusSnapshot>(EMPTY_SNAPSHOT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  const view = buildSessionViewModel(snapshot);

  async function handleStart(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const response = await sendToBackground<undefined, CommandResponse<SessionRecord>>(
        'REQUEST_TARGET_SELECTION'
      );

      if (!response.success) {
        setError(response.error ?? 'Unable to start target selection.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to connect to the current page.');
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
      setError(reason instanceof Error ? reason.message : 'Failed to stop the current session.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="popup-title-block">
          <p className="popup-eyebrow">Sharingan</p>
          <h1>Capture Scope</h1>
          <p className="popup-subtitle">{view.stageDescription}</p>
        </div>
        <span className={`popup-status popup-status-${view.stageTone}`}>
          {view.stageLabel}
        </span>
      </header>

      <section className="popup-summary-band">
        <div>
          <span className="popup-summary-label">Recorder</span>
          <strong>{view.recorderLabel}</strong>
        </div>
        <div>
          <span className="popup-summary-label">Scope</span>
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
        <h2>Target Root</h2>
        {session?.targetRootLabel ? (
          <>
            <strong>{view.targetLabel}</strong>
            <code>{view.selectorPreview}</code>
          </>
        ) : (
          <p>No target root selected yet.</p>
        )}
      </section>

      <section className="popup-card">
        <h2>Capture Pipeline</h2>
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
        <h2>Session Context</h2>
        <div className="popup-context-grid">
          <div>
            <span>Status</span>
            <strong>{session?.status ?? 'idle'}</strong>
          </div>
          <div>
            <span>Phase</span>
            <strong>{snapshot.phaseLabel}</strong>
          </div>
        </div>
      </section>

      {error ? <div className="popup-error">{error}</div> : null}

      <footer className="popup-actions">
        <button className="popup-button popup-button-primary" onClick={handleStart} disabled={busy}>
          {busy ? 'Working...' : 'Choose Target Root'}
        </button>
        <button className="popup-button" onClick={handleStop} disabled={busy}>
          Stop Session
        </button>
      </footer>
    </div>
  );
}
