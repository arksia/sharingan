export interface FlowNode {
  id: string;
  kind: 'event' | 'task' | 'dom-change' | 'style-change' | 'motion' | 'effect';
  timestamp: number;
  targetNodeId?: string;
  causeIds?: string[];
  attribution?: 'direct' | 'inferred' | 'unresolved';
  visibilityScore?: number;
  summary?: string;
  evidence?: unknown[];
}

export interface FlowEdge {
  sourceId: string;
  targetId: string;
  kind: 'causal';
}

export interface DomNodeSnapshot {
  nodeId: string;
  label: string;
  children: DomNodeSnapshot[];
  markers: string[];
}

export interface RecordingWindowFrame {
  frameId: string;
  timestamp: number;
  imageUrl: string;
  sourceNodeId?: string;
}

export interface RecordingWindow {
  windowId: string;
  sessionId: string;
  startedAt: number;
  endedAt?: number;
  scope: {
    rootNodeId: string;
    rootLabel: string;
    selectorPreview: string;
  };
  domTree: DomNodeSnapshot;
  frames: RecordingWindowFrame[];
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export function createEmptyRecordingWindow(input: {
  windowId: string;
  sessionId: string;
  rootNodeId: string;
  rootLabel: string;
  selectorPreview: string;
  startedAt: number;
}): RecordingWindow {
  return {
    windowId: input.windowId,
    sessionId: input.sessionId,
    startedAt: input.startedAt,
    scope: {
      rootNodeId: input.rootNodeId,
      rootLabel: input.rootLabel,
      selectorPreview: input.selectorPreview,
    },
    domTree: {
      nodeId: input.rootNodeId,
      label: input.rootLabel,
      children: [],
      markers: [],
    },
    frames: [],
    nodes: [],
    edges: [],
  };
}
