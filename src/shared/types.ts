import type {
  DomNodeSnapshot,
  FlowEdge,
  FlowNode,
  RecordingWindow,
} from './flow-types';

export type {
  DomNodeSnapshot,
  FlowEdge,
  FlowNode,
  RecordingWindow,
  RecordingWindowFrame,
} from './flow-types';
export { createEmptyRecordingWindow } from './flow-types';

export type Timestamp = number;

export type SessionStatus =
  | 'idle'
  | 'picking'
  | 'standby'
  | 'recording'
  | 'ready'
  | 'stopped'
  | 'selecting';

export type InstrumentationHealth = 'selection-only' | 'planned' | 'partial';

export interface SessionRecord {
  sessionId: string;
  tabId: number;
  status: SessionStatus;
  startedAt: Timestamp;
  stoppedAt?: Timestamp;
  activationToken?: string;
  recordingWindowId?: string;
  targetRootNodeId?: string;
  targetRootLabel?: string;
  targetRootSelectorPreview?: string;
  instrumentationHealth: InstrumentationHealth;
}

export interface SessionStatusSnapshot {
  session: SessionRecord | null;
  phaseLabel: string;
  recorder: RecorderSummary;
  recordingWindow?: RecordingWindow | null;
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
  asyncContextCount?: number;
  mutationCount?: number;
  styleChangeCount?: number;
  computedStyleDiffCount?: number;
  stylesheetRuleChangeCount?: number;
  recentAsyncContextKinds?: AsyncContextKind[];
  recentRootEvents?: RecorderTimelineSummaryItem[];
  recentMutations?: RecorderMutationSummaryItem[];
  recentStyleChanges?: RecorderStyleSummaryItem[];
  recentComputedStyleDiffs?: RecorderComputedStyleSummaryItem[];
  recentStylesheetRuleChanges?: RecorderStylesheetRuleSummaryItem[];
}

export interface RootEventDraft {
  eventId: string;
  type: string;
  timestamp: number;
  targetNodeKey: string;
  targetLabel: string;
}

export interface ExecutionContextDraft {
  contextId: string;
  rootEventId: string;
  parentContextId?: string;
  kind: ExecutionContextKind;
  scheduledAt?: number;
  startedAt: number;
}

export interface RecorderRootEventsPayload {
  activationToken: string;
  rootEvents: RootEventDraft[];
  contexts: ExecutionContextDraft[];
}

export interface RecorderContextsPayload {
  activationToken: string;
  contexts: ExecutionContextDraft[];
}

export interface RecorderWindowUpdatePayload {
  activationToken: string;
  domTree?: DomNodeSnapshot;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface StylesheetRuleChangeDraft {
  timestamp: Timestamp;
  selectorText: string;
  ruleIndex: number;
  targetNodeIds?: string[];
  source:
    | 'insert-rule'
    | 'delete-rule'
    | 'rule-style-set-property'
    | 'rule-style-remove-property';
  property?: string;
  oldValue?: string;
  newValue?: string;
  rootEventId?: string;
  contextId?: string;
}

export interface RecorderStylesheetRuleChangesPayload {
  activationToken: string;
  stylesheetRuleChanges: StylesheetRuleChangeDraft[];
}

export interface MutationDraft {
  rootEventId?: string;
  contextId?: string;
  timestamp: Timestamp;
  type: 'childList' | 'attributes' | 'characterData';
  targetNodeKey: string;
  addedNodeKeys?: string[];
  removedNodeKeys?: string[];
  attributeName?: string;
  oldValue?: string | null;
  newValue?: string | null;
}

export interface RecorderMutationsPayload {
  activationToken: string;
  mutations: MutationDraft[];
}

export interface StyleChangeDraft {
  rootEventId?: string;
  contextId?: string;
  timestamp: Timestamp;
  targetNodeKey: string;
  source: StyleChangeLog['source'];
  property: string;
  oldValue: string;
  newValue: string;
}

export interface RecorderStyleChangesPayload {
  activationToken: string;
  styleChanges: StyleChangeDraft[];
}

export interface ComputedStyleDiffDraft {
  rootEventId?: string;
  contextId?: string;
  timestamp: Timestamp;
  targetNodeKey: string;
  source: StyleChangeLog['source'];
  property: string;
  oldValue: string;
  newValue: string;
}

export interface RecorderComputedStyleDiffsPayload {
  activationToken: string;
  diffs: ComputedStyleDiffDraft[];
}

export interface StylesheetRuleChangeLog {
  stylesheetRuleChangeId: string;
  sessionId: string;
  timestamp: Timestamp;
  selectorText: string;
  ruleIndex: number;
  targetNodeIds?: string[];
  source: StylesheetRuleChangeDraft['source'];
  property?: string;
  oldValue?: string;
  newValue?: string;
  rootEventId?: string;
  contextId?: string;
}

export interface RecorderTimelineSummaryItem {
  eventId: string;
  type: string;
  timestamp: Timestamp;
  targetLabel: string;
}

export interface RecorderMutationSummaryItem {
  mutationId: string;
  type: MutationRecordLog['type'];
  timestamp: Timestamp;
  targetLabel: string;
  hasAttribution: boolean;
}

export interface RecorderStyleSummaryItem {
  styleChangeId: string;
  source: StyleChangeLog['source'];
  property: string;
  timestamp: Timestamp;
  targetLabel: string;
  hasAttribution: boolean;
}

export interface RecorderComputedStyleSummaryItem {
  computedStyleDiffId: string;
  source: StyleChangeLog['source'];
  property: string;
  oldValue: string;
  newValue: string;
  timestamp: Timestamp;
  targetLabel: string;
  hasAttribution: boolean;
}

export interface RecorderStylesheetRuleSummaryItem {
  stylesheetRuleChangeId: string;
  source: StylesheetRuleChangeLog['source'];
  selectorText: string;
  property?: string;
  timestamp: Timestamp;
  hasAttribution: boolean;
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
  kind: ExecutionContextKind;
  scheduledAt?: Timestamp;
  startedAt: Timestamp;
}

export type ExecutionContextKind =
  | 'event-sync'
  | 'timeout'
  | 'raf'
  | 'message-channel'
  | 'promise-then'
  | 'promise-catch'
  | 'promise-finally'
  | 'microtask';

export type AsyncContextKind = Exclude<ExecutionContextKind, 'event-sync'>;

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
    | 'cssom-remove-property'
    | 'computed-style-sample';
  property: string;
  oldValue: string;
  newValue: string;
}

export interface ComputedStyleDiffLog {
  computedStyleDiffId: string;
  sessionId: string;
  rootEventId?: string;
  contextId?: string;
  timestamp: Timestamp;
  targetNodeId: string;
  source: StyleChangeLog['source'];
  property: string;
  oldValue: string;
  newValue: string;
}

export type MessageType =
  | 'REQUEST_TARGET_SELECTION'
  | 'START_RECORDING'
  | 'ENTER_TARGET_SELECTION'
  | 'EXIT_TARGET_SELECTION'
  | 'TARGET_SELECTED'
  | 'ACTIVATE_ROOT_CAPTURE'
  | 'RECORDER_READY'
  | 'RECORDER_OBSERVED_ROOTS'
  | 'RECORDER_WINDOW_UPDATE'
  | 'RECORDER_ROOT_EVENTS'
  | 'RECORDER_CONTEXTS'
  | 'RECORDER_MUTATIONS'
  | 'RECORDER_STYLE_CHANGES'
  | 'RECORDER_COMPUTED_STYLE_DIFFS'
  | 'RECORDER_STYLESHEET_RULE_CHANGES'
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
