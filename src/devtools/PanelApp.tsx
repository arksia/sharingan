import { useEffect, useState } from 'react';
import { onMessage, sendToBackground } from '@/shared/messaging';
import type { SessionStatusSnapshot } from '@/shared/types';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: 'Phase 0 cleanup shell',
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

  return (
    <div className="panel-shell">
      <header className="panel-header">
        <div>
          <p className="eyebrow">Sharingan</p>
          <h1>Cause Workspace</h1>
        </div>
        <div className="status-stack">
          <span className="status-pill">{snapshot.phaseLabel}</span>
          <span className={`status-pill status-${session?.status ?? 'idle'}`}>
            {session ? session.status : 'idle'}
          </span>
        </div>
      </header>

      <main className="panel-columns">
        <section className="panel-column">
          <div className="column-header">
            <h2>Event Timeline</h2>
            <span className="column-meta">Main view</span>
          </div>
          {session ? (
            <div className="placeholder-card active">
              <strong>{session.targetRootLabel ?? 'Waiting for target root'}</strong>
              <p>{session.targetRootSelectorPreview ?? 'Selection placeholder only in this phase.'}</p>
              <small>Real root-event aggregation starts in the next implementation stage.</small>
            </div>
          ) : (
            <div className="placeholder-card">
              <strong>No session yet</strong>
              <p>Use the popup to choose a target root before the timeline is implemented.</p>
            </div>
          )}
        </section>

        <section className="panel-column panel-column-wide">
          <div className="column-header">
            <h2>Causality Chain</h2>
            <span className="column-meta">Primary analysis lane</span>
          </div>
          <div className="lane-grid">
            <div className="lane-card">
              <h3>Event Sync</h3>
              <p>Legacy snapshot-diff logic has been removed. This lane will host normalized context groups.</p>
            </div>
            <div className="lane-card muted">
              <h3>Promise / Microtask</h3>
              <p>Reserved for async propagation records.</p>
            </div>
            <div className="lane-card muted">
              <h3>rAF / Timeout</h3>
              <p>Reserved for scheduled follow-up work.</p>
            </div>
          </div>
        </section>

        <section className="panel-column">
          <div className="column-header">
            <h2>Inspector</h2>
            <span className="column-meta">Evidence view</span>
          </div>
          <div className="placeholder-card">
            <strong>Phase 0 shell</strong>
            <p>Node details, selector preview, shadow-root context, and mutation evidence will land after the recorder is rebuilt.</p>
          </div>
          <div className="placeholder-card">
            <strong>Upcoming tabs</strong>
            <p>DOM Tree, Node Summary, Context Summary</p>
          </div>
        </section>
      </main>
    </div>
  );
}
