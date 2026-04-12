import { describe, expect, it } from 'vitest';
import { createRecordingWindowStore, type RecordingWindowStoreAdapter } from './recording-window-store';
import type { DomNodeSnapshot, FlowEdge, FlowNode } from './types';

class MemoryAdapter implements RecordingWindowStoreAdapter {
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

describe('createRecordingWindowStore', () => {
  const domTree: DomNodeSnapshot = {
    nodeId: 'node-1',
    label: 'section#app',
    markers: [],
    children: [
      {
        nodeId: 'node-2',
        label: 'button#save',
        markers: [],
        children: [],
      },
      {
        nodeId: 'node-3',
        label: 'div.panel',
        markers: [],
        children: [],
      },
    ],
  };

  it('starts a recording window when the root is selected', async () => {
    const adapter = new MemoryAdapter();
    let id = 0;
    const store = createRecordingWindowStore({
      adapter,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginWindow({
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    const current = await store.getCurrentWindow();
    expect(current).toMatchObject({
      windowId: 'window-1',
      sessionId: 'session-1',
      startedAt: 100,
      scope: {
        rootNodeId: 'node-1',
        rootLabel: 'section#app',
        selectorPreview: 'body > section#app',
      },
      nodes: [],
      edges: [],
    });
  });

  it('appends nodes and edges to the active recording window', async () => {
    const adapter = new MemoryAdapter();
    let id = 0;
    const store = createRecordingWindowStore({
      adapter,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const window = await store.beginWindow({
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    const nodes: FlowNode[] = [
      {
        id: 'flow-node-1',
        kind: 'event',
        timestamp: 101,
        targetNodeId: 'node-1',
      },
    ];
    const edges: FlowEdge[] = [
      {
        sourceId: 'flow-node-1',
        targetId: 'flow-node-2',
        kind: 'causal',
      },
    ];

    await store.appendNodes(window.windowId, nodes, edges);

    const current = await store.getCurrentWindow();
    expect(current?.nodes).toEqual(nodes);
    expect(current?.edges).toEqual(edges);
  });

  it('updates the recording window dom tree when a new snapshot is provided', async () => {
    const adapter = new MemoryAdapter();
    let id = 0;
    const store = createRecordingWindowStore({
      adapter,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const window = await store.beginWindow({
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    await store.appendNodes(window.windowId, [], [], domTree);

    const current = await store.getCurrentWindow();
    expect(current?.domTree).toEqual(domTree);
  });

  it('marks the active recording window as finished', async () => {
    const adapter = new MemoryAdapter();
    let id = 0;
    const store = createRecordingWindowStore({
      adapter,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const window = await store.beginWindow({
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    await store.finishWindow(window.windowId, 150);

    const current = await store.getCurrentWindow();
    expect(current?.endedAt).toBe(150);
  });

  it('appends captured screenshot frames to the active recording window', async () => {
    const adapter = new MemoryAdapter();
    let id = 0;
    const store = createRecordingWindowStore({
      adapter,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    const window = await store.beginWindow({
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    await store.appendFrames(window.windowId, [
      {
        frameId: 'frame-1',
        timestamp: 100,
        imageUrl: 'data:image/png;base64,start',
      },
      {
        frameId: 'frame-2',
        timestamp: 140,
        imageUrl: 'data:image/png;base64,changed',
        sourceNodeId: 'effect-1',
      },
    ]);

    const current = await store.getCurrentWindow();
    expect(current?.frames).toEqual([
      {
        frameId: 'frame-1',
        timestamp: 100,
        imageUrl: 'data:image/png;base64,start',
      },
      {
        frameId: 'frame-2',
        timestamp: 140,
        imageUrl: 'data:image/png;base64,changed',
        sourceNodeId: 'effect-1',
      },
    ]);
  });

  it('ignores stale updates for a different recording window id', async () => {
    const adapter = new MemoryAdapter();
    let id = 0;
    const store = createRecordingWindowStore({
      adapter,
      createId: (prefix) => `${prefix}-${++id}`,
    });

    await store.beginWindow({
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    await store.appendNodes(
      'window-stale',
      [
        {
          id: 'flow-node-stale',
          kind: 'event',
          timestamp: 101,
        },
      ],
      []
    );

    const current = await store.getCurrentWindow();
    expect(current?.nodes).toEqual([]);
    expect(current?.edges).toEqual([]);
  });
});
