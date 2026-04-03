export type Timestamp = number;

export type SessionStatus = 'idle' | 'selecting' | 'recording' | 'stopped';

export type InstrumentationHealth = 'selection-only' | 'planned' | 'partial';

export interface SessionRecord {
  sessionId: string;
  tabId: number;
  status: SessionStatus;
  startedAt: Timestamp;
  stoppedAt?: Timestamp;
  targetRootNodeId?: string;
  targetRootLabel?: string;
  targetRootSelectorPreview?: string;
  instrumentationHealth: InstrumentationHealth;
}

export interface SessionStatusSnapshot {
  session: SessionRecord | null;
  phaseLabel: string;
}

export interface RootSelectionPayload {
  label: string;
  selectorPreview: string;
}

export interface RootEventRecord {
  eventId: string;
  sessionId: string;
  type: string;
  timestamp: Timestamp;
  targetNodeId: string;
  targetLabel: string;
}

export interface ExecutionContextRecord {
  contextId: string;
  sessionId: string;
  rootEventId: string;
  parentContextId?: string;
  kind:
    | 'event-sync'
    | 'timeout'
    | 'raf'
    | 'promise-then'
    | 'promise-catch'
    | 'promise-finally'
    | 'microtask';
  scheduledAt?: Timestamp;
  startedAt: Timestamp;
}

export interface NodeRecord {
  nodeId: string;
  sessionId: string;
  kind: 'element' | 'text' | 'shadow-root';
  tagName?: string;
  parentNodeId?: string;
  shadowHostNodeId?: string;
  selectorPreview?: string;
  textPreview?: string;
  attributes?: Record<string, string>;
}

export interface MutationRecordLog {
  mutationId: string;
  sessionId: string;
  rootEventId?: string;
  contextId?: string;
  timestamp: Timestamp;
  type: 'childList' | 'attributes' | 'characterData';
  targetNodeId: string;
  addedNodeIds?: string[];
  removedNodeIds?: string[];
  attributeName?: string;
  oldValue?: string | null;
  newValue?: string | null;
}

export interface StyleChangeLog {
  styleChangeId: string;
  sessionId: string;
  rootEventId?: string;
  contextId?: string;
  timestamp: Timestamp;
  targetNodeId: string;
  source:
    | 'inline-style'
    | 'class-change'
    | 'style-attribute'
    | 'cssom-set-property'
    | 'computed-style-sample';
  property: string;
  oldValue: string;
  newValue: string;
}

export type MessageType =
  | 'REQUEST_TARGET_SELECTION'
  | 'ENTER_TARGET_SELECTION'
  | 'EXIT_TARGET_SELECTION'
  | 'TARGET_SELECTED'
  | 'STOP_SESSION'
  | 'GET_SESSION_STATUS'
  | 'SESSION_STATUS';

export interface ExtensionMessage<T = unknown> {
  type: MessageType;
  payload?: T;
  tabId?: number;
}

export interface CommandResponse<T = unknown> {
  success: boolean;
  error?: string;
  session?: T;
}
