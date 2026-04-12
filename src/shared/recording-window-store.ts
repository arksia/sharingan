import {
  createEmptyRecordingWindow,
  type DomNodeSnapshot,
  type FlowEdge,
  type FlowNode,
  type RecordingWindowFrame,
  type RecordingWindow,
} from './types';
import { generateId } from './messaging';

const CURRENT_RECORDING_WINDOW_KEY = 'sharingan.current-recording-window';

export interface RecordingWindowStoreAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface BeginRecordingWindowInput {
  sessionId: string;
  rootNodeId: string;
  rootLabel: string;
  selectorPreview: string;
  startedAt: number;
}

export interface RecordingWindowStore {
  beginWindow(input: BeginRecordingWindowInput): Promise<RecordingWindow>;
  appendNodes(
    windowId: string,
    nodes: FlowNode[],
    edges: FlowEdge[],
    domTree?: DomNodeSnapshot
  ): Promise<void>;
  appendFrames(windowId: string, frames: RecordingWindowFrame[]): Promise<void>;
  updateRoot(windowId: string, rootNodeId: string, rootLabel?: string): Promise<void>;
  finishWindow(windowId: string, endedAt: number): Promise<void>;
  getCurrentWindow(): Promise<RecordingWindow | null>;
}

export function createRecordingWindowStore({
  adapter,
  createId = (prefix: string) => generateId(prefix),
}: {
  adapter: RecordingWindowStoreAdapter;
  createId?: (prefix: string) => string;
}): RecordingWindowStore {
  async function getCurrentWindow(): Promise<RecordingWindow | null> {
    return (await adapter.get<RecordingWindow>(CURRENT_RECORDING_WINDOW_KEY)) ?? null;
  }

  return {
    async beginWindow(input: BeginRecordingWindowInput): Promise<RecordingWindow> {
      const window = createEmptyRecordingWindow({
        windowId: createId('window'),
        sessionId: input.sessionId,
        rootNodeId: input.rootNodeId,
        rootLabel: input.rootLabel,
        selectorPreview: input.selectorPreview,
        startedAt: input.startedAt,
      });

      await adapter.set(CURRENT_RECORDING_WINDOW_KEY, window);
      return window;
    },

    async appendNodes(
      windowId: string,
      nodes: FlowNode[],
      edges: FlowEdge[],
      domTree?: DomNodeSnapshot
    ): Promise<void> {
      const currentWindow = await getCurrentWindow();
      if (!currentWindow || currentWindow.windowId !== windowId || currentWindow.endedAt) {
        return;
      }

      await adapter.set(CURRENT_RECORDING_WINDOW_KEY, {
        ...currentWindow,
        domTree: domTree ?? currentWindow.domTree,
        nodes: currentWindow.nodes.concat(nodes),
        edges: currentWindow.edges.concat(edges),
      });
    },

    async appendFrames(windowId: string, frames: RecordingWindowFrame[]): Promise<void> {
      const currentWindow = await getCurrentWindow();
      if (!currentWindow || currentWindow.windowId !== windowId || currentWindow.endedAt || frames.length === 0) {
        return;
      }

      await adapter.set(CURRENT_RECORDING_WINDOW_KEY, {
        ...currentWindow,
        frames: currentWindow.frames.concat(frames),
      });
    },

    async updateRoot(windowId: string, rootNodeId: string, rootLabel?: string): Promise<void> {
      const currentWindow = await getCurrentWindow();
      if (!currentWindow || currentWindow.windowId !== windowId) {
        return;
      }

      await adapter.set(CURRENT_RECORDING_WINDOW_KEY, {
        ...currentWindow,
        scope: {
          ...currentWindow.scope,
          rootNodeId,
          rootLabel: rootLabel ?? currentWindow.scope.rootLabel,
        },
        domTree: {
          ...currentWindow.domTree,
          nodeId: rootNodeId,
          label: rootLabel ?? currentWindow.domTree.label,
        },
      });
    },

    async finishWindow(windowId: string, endedAt: number): Promise<void> {
      const currentWindow = await getCurrentWindow();
      if (!currentWindow || currentWindow.windowId !== windowId || currentWindow.endedAt) {
        return;
      }

      await adapter.set(CURRENT_RECORDING_WINDOW_KEY, {
        ...currentWindow,
        endedAt,
      });
    },

    getCurrentWindow,
  };
}
