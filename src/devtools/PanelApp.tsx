import { useEffect, useState } from 'react';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { buildSessionViewModel } from '@/shared/session-view';
import type { SessionStatusSnapshot } from '@/shared/types';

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
  const latestRootEvent = view.recentRootEvents[0] ?? null;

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
            <span className="column-meta">Scope and entry events</span>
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
            <span className="card-label">Recent Root Events</span>
            <div className="timeline-list">
              {view.recentRootEvents.length > 0 ? (
                view.recentRootEvents.map((event) => (
                  <div key={event.eventId} className="timeline-item">
                    <div className="timeline-item-header">
                      <span className="timeline-type">{event.type}</span>
                      <time className="timeline-time">{event.timeLabel}</time>
                    </div>
                    <strong className="timeline-target">{event.targetLabel}</strong>
                  </div>
                ))
              ) : (
                <div className="timeline-empty">
                  <strong>No root events yet</strong>
                  <p>Interact with the selected scope to seed the first event timeline entry.</p>
                </div>
              )}
            </div>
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
            <h2>Timeline Summary</h2>
            <span className="column-meta">Persisted recorder state</span>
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
            <span className="card-label">Latest Root Event</span>
            {latestRootEvent ? (
              <div className="details-table">
                <div className="details-row">
                  <span>Event Type</span>
                  <strong>{latestRootEvent.type}</strong>
                </div>
                <div className="details-row">
                  <span>Target Label</span>
                  <strong>{latestRootEvent.targetLabel}</strong>
                </div>
                <div className="details-row">
                  <span>Timestamp</span>
                  <strong>{latestRootEvent.timeLabel}</strong>
                </div>
              </div>
            ) : (
              <p>No root event has been persisted yet.</p>
            )}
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
                <strong>Append-only timeline summary</strong>
              </div>
              <div className="details-row">
                <span>Recorder World</span>
                <strong>Main World</strong>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">Current Coverage</span>
            <div className="notes-list">
              <div className="note-item note-item-positive">
                <strong>Included now</strong>
                <p>Selected scope discovery, root event capture, and event-sync context persistence are active.</p>
              </div>
              <div className="note-item">
                <strong>Next milestone</strong>
                <p>Async propagation, mutation attribution, and style causality will build on this event timeline.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="panel-column">
          <div className="column-header">
            <h2>Checks</h2>
            <span className="column-meta">Read this state quickly</span>
          </div>
          <div className="panel-card">
            <span className="card-label">Signal to confirm</span>
            <div className="notes-list">
              <div className="note-item note-item-positive">
                <strong>Event landed</strong>
                <p>A recent root event should appear on the left and increment the timeline metrics.</p>
              </div>
              <div className="note-item">
                <strong>Context paired</strong>
                <p>Context count should track root events because each event seeds one event-sync context.</p>
              </div>
            </div>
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
                <strong>Root event flow</strong>
                <p>If counts stay at zero after interaction, confirm the click happened inside the selected scope.</p>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">Current limits</span>
            <div className="notes-list">
              <div className="note-item">
                <strong>Included now</strong>
                <p>Root events, event-sync contexts, and timeline summary are available for the selected scope.</p>
              </div>
              <div className="note-item">
                <strong>Next milestones</strong>
                <p>Async propagation, mutation attribution, and style causality will layer onto this timeline later.</p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
