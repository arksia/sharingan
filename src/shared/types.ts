export type Timestamp = number;

export type SessionStatus = 'idle' | 'selecting' | 'recording' | 'stopped';

export type InstrumentationHealth = 'selection-only' | 'planned' | 'partial';

export interface SessionRecord {
  sessionId: string;
  tabId: number;
  status: SessionStatus;
  startedAt: Timestamp;
  stoppedAt?: Timestamp;
  activationToken?: string;
  targetRootNodeId?: string;
  targetRootLabel?: string;
  targetRootSelectorPreview?: string;
  instrumentationHealth: InstrumentationHealth;
}

export interface SessionStatusSnapshot {
  session: SessionRecord | null;
  phaseLabel: string;
  recorder: RecorderSummary;
}

export interface RootSelectionPayload {
  label: string;
  selectorPreview: string;
  activationToken?: string;
}

export interface RecorderSummary {
  bootstrapped: boolean;
  observedRootCount: number;
  observedNodeCount: number;
  rootEventCount?: number;
  contextCount?: number;
  recentRootEvents?: RecorderTimelineSummaryItem[];
}

export interface RootEventDraft {
  eventId: string;
  type: string;
  timestamp: number;
  targetNodeKey: string;
  targetLabel: string;
}

export interface ExecutionContextDraft {
  rootEventId: string;
  parentContextId?: string;
  kind: ExecutionContextRecord['kind'];
  scheduledAt?: number;
  startedAt: number;
}

export interface RecorderRootEventsPayload {
  activationToken: string;
  rootEvents: RootEventDraft[];
  contexts: ExecutionContextDraft[];
}

export interface RecorderTimelineSummaryItem {
  eventId: string;
  type: string;
  timestamp: Timestamp;
  targetLabel: string;
}

export type ObservedRootKind = 'selected-root' | 'shadow-root';

export interface ObservedRootDraft {
  kind: ObservedRootKind;
  label: string;
  nodeCount: number;
  rootNodeKey: string;
  hostNodeKey?: string;
}

export interface ObservedRootRecord {
  rootId: string;
  sessionId: string;
  kind: ObservedRootKind;
  rootNodeId: string;
  hostNodeId?: string;
  label: string;
  nodeCount: number;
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
  | 'ACTIVATE_ROOT_CAPTURE'
  | 'RECORDER_READY'
  | 'RECORDER_OBSERVED_ROOTS'
  | 'RECORDER_ROOT_EVENTS'
  | 'STOP_SESSION'
  | 'GET_SESSION_STATUS'
  | 'SESSION_STATUS';

export interface RootCaptureActivationPayload {
  activationToken: string;
}

export interface RecorderReadyPayload {
  activationToken: string;
}

export interface RecorderObservedRootsPayload {
  activationToken: string;
  observedRoots: ObservedRootDraft[];
}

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
