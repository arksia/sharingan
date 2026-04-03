import { useEffect, useState } from 'react';
import { onMessage, sendToBackground } from '@/shared/messaging';
import type { CommandResponse, SessionRecord, SessionStatusSnapshot } from '@/shared/types';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: 'Phase 0 cleanup shell',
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

  async function handleStart(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const response = await sendToBackground<undefined, CommandResponse<SessionRecord>>(
        'REQUEST_TARGET_SELECTION'
      );

      if (!response.success) {
        setError(response.error ?? '无法开始目标选择');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法连接到当前页面');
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
      setError(reason instanceof Error ? reason.message : '停止会话失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div>
          <p className="popup-eyebrow">Sharingan</p>
          <h1>Cause Analyzer</h1>
        </div>
        <span className={`popup-status popup-status-${session?.status ?? 'idle'}`}>
          {session ? session.status : 'idle'}
        </span>
      </header>

      <section className="popup-card">
        <h2>Current Phase</h2>
        <p>{snapshot.phaseLabel}</p>
      </section>

      <section className="popup-card">
        <h2>Target Root</h2>
        {session?.targetRootLabel ? (
          <>
            <strong>{session.targetRootLabel}</strong>
            <code>{session.targetRootSelectorPreview}</code>
          </>
        ) : (
          <p>No target root selected yet.</p>
        )}
      </section>

      <section className="popup-card">
        <h2>Recorder Direction</h2>
        <ul>
          <li>Main World recorder</li>
          <li>Append-only session logs</li>
          <li>Timeline-first DevTools panel</li>
        </ul>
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
