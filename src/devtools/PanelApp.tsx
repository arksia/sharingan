import { useEffect, useState } from 'react';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { buildSessionViewModel } from '@/shared/session-view';
import type { SessionStatusSnapshot } from '@/shared/types';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: 'Milestone 1 capture skeleton',
  recorder: {
    bootstrapped: false,
    observedRootCount: 0,
    observedNodeCount: 0,
  },
};

export default function PanelApp() {
  const [snapshot, setSnapshot] = useState<SessionStatusSnapshot>(EMPTY_SNAPSHOT);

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

  const { session } = snapshot;
  const view = buildSessionViewModel(snapshot);

  return (
    <div className="panel-shell">
      <header className="panel-header">
        <div>
          <p className="eyebrow">Sharingan</p>
          <h1>Recorder Workspace</h1>
          <p className="panel-subtitle">{view.stageDescription}</p>
        </div>
        <div className="status-stack">
          <span className="status-pill">{snapshot.phaseLabel}</span>
          <span className={`status-pill status-${view.stageTone}`}>
            {view.stageLabel}
          </span>
        </div>
      </header>

      <main className="panel-columns">
        <section className="panel-column">
          <div className="column-header">
            <h2>Session</h2>
            <span className="column-meta">Capture scope</span>
          </div>
          <div className="panel-card panel-card-highlight">
            <span className="card-label">Target Root</span>
            <strong>{view.targetLabel}</strong>
            <code>{view.selectorPreview}</code>
          </div>
          <div className="panel-card">
            <span className="card-label">Recorder State</span>
            <strong>{view.recorderLabel}</strong>
            <p>{view.scopeLabel}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">Pipeline</span>
            <div className="pipeline-list">
              {view.pipeline.map((step) => (
                <div key={step.label} className={`pipeline-item pipeline-item-${step.status}`}>
                  <div className="pipeline-marker" />
                  <div>
                    <strong>{step.label}</strong>
                    <p>{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="panel-column panel-column-wide">
          <div className="column-header">
            <h2>Observed Scope</h2>
            <span className="column-meta">Current snapshot</span>
          </div>
          <div className="metric-strip">
            {view.metrics.map((metric) => (
              <article key={metric.label} className="metric-card">
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </article>
            ))}
          </div>
          <div className="panel-card panel-stage-card">
            <div>
              <span className="card-label">Capture Stage</span>
              <strong>{view.stageLabel}</strong>
            </div>
            <p>{view.stageDescription}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">Coverage</span>
            <div className="details-table">
              <div className="details-row">
                <span>Selected Scope</span>
                <strong>{view.scopeLabel}</strong>
              </div>
              <div className="details-row">
                <span>Session Status</span>
                <strong>{session?.status ?? 'idle'}</strong>
              </div>
              <div className="details-row">
                <span>Persistence Model</span>
                <strong>Append-only session summary</strong>
              </div>
              <div className="details-row">
                <span>Recorder World</span>
                <strong>Main World</strong>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">Milestone 1 Boundaries</span>
            <div className="notes-list">
              <div className="note-item note-item-positive">
                <strong>Included now</strong>
                <p>Selected root capture, open shadow-root discovery, and persisted scope counts.</p>
              </div>
              <div className="note-item">
                <strong>Next milestone</strong>
                <p>Root events, async context propagation, mutation attribution, and style causality.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="panel-column">
          <div className="column-header">
            <h2>Readiness</h2>
            <span className="column-meta">What to inspect next</span>
          </div>
          <div className="panel-card">
            <span className="card-label">Why this layout</span>
            <p>
              The panel prioritizes cause visibility: which root was selected, whether the recorder is
              alive, what scope is actually observed, and what has been persisted so far.
            </p>
          </div>
          <div className="panel-card">
            <span className="card-label">Immediate checks</span>
            <div className="notes-list">
              <div className="note-item">
                <strong>Target root</strong>
                <p>Confirm the selected label matches the area you want to analyze.</p>
              </div>
              <div className="note-item">
                <strong>Shadow coverage</strong>
                <p>Observed roots greater than 1 means nested open shadow DOM has been included.</p>
              </div>
              <div className="note-item">
                <strong>Recorder injection</strong>
                <p>If the recorder stays pending, reload the page and retry selection.</p>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">Upcoming inspectors</span>
            <div className="notes-list">
              <div className="note-item">
                <strong>Event timeline</strong>
                <p>Root event capture will anchor later causality chains.</p>
              </div>
              <div className="note-item">
                <strong>Node evidence</strong>
                <p>DOM tree, node identity, and mutation records will become drill-down views.</p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
