import { describe, expect, it } from 'vitest';
import { createSessionStore, type SessionStoreAdapter } from './session-store';
import type { ObservedRootRecord } from './types';

class MemoryAdapter implements SessionStoreAdapter {
  private readonly data = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.data.get(key) as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.data.delete(key);
  }
}

describe('createSessionStore', () => {
  it('persists selection flow and recorder observation summary across store instances', async () => {
    const adapter = new MemoryAdapter();
    let now = 100;
    let id = 0;
    const createStore = () =>
      createSessionStore({
        adapter,
        now: () => ++now,
        createId: (prefix) => `${prefix}-${++id}`,
      });

    const store = createStore();
    const session = await store.beginSelection(12);
    expect(session.status).toBe('selecting');

    const selected = await store.setSelectedRoot({
      label: 'section#app',
      selectorPreview: 'body > section#app',
      activationToken: 'token-1',
    });

    expect(selected?.status).toBe('recording');
    expect(selected?.targetRootLabel).toBe('section#app');

    await store.markRecorderBootstrapped();

    const observedRoots: ObservedRootRecord[] = [
      {
        rootId: 'root-1',
        sessionId: session.sessionId,
        kind: 'selected-root',
        rootNodeId: 'node-1',
        label: 'section#app',
        nodeCount: 3,
      },
      {
        rootId: 'root-2',
        sessionId: session.sessionId,
        kind: 'shadow-root',
        rootNodeId: 'shadow-root-1',
        hostNodeId: 'node-2',
        label: 'card-panel#shadow-root(open)',
        nodeCount: 2,
      },
    ];

    await store.appendObservedRoots(observedRoots);

    const reloadedStore = createStore();
    const snapshot = await reloadedStore.getSnapshot();

    expect(snapshot.session?.sessionId).toBe(session.sessionId);
    expect(snapshot.session?.status).toBe('recording');
    expect(snapshot.recorder.bootstrapped).toBe(true);
    expect(snapshot.recorder.observedRootCount).toBe(2);
    expect(snapshot.recorder.observedNodeCount).toBe(5);

    const stopped = await reloadedStore.stopCurrent();
    expect(stopped?.status).toBe('stopped');

    const stoppedSnapshot = await reloadedStore.getSnapshot();
    expect(stoppedSnapshot.session?.status).toBe('stopped');
    expect(stoppedSnapshot.recorder.observedRootCount).toBe(2);
  });
});
