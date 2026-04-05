import { generateId } from '@/shared/messaging';
import type {
  ComputedStyleDiffDraft,
  ComputedStyleDiffLog,
  ExecutionContextDraft,
  ExecutionContextRecord,
  MutationDraft,
  MutationRecordLog,
  ObservedRootDraft,
  ObservedRootRecord,
  RootEventDraft,
  RootEventRecord,
  StyleChangeDraft,
  StyleChangeLog,
  StylesheetRuleChangeDraft,
  StylesheetRuleChangeLog,
} from '@/shared/types';

export function createObservedRootRecords(
  sessionId: string,
  observedRoots: ObservedRootDraft[],
  createId: (prefix: string) => string = (prefix) => generateId(prefix)
): ObservedRootRecord[] {
  return observedRoots.map((root) => ({
    rootId: createId('root'),
    sessionId,
    kind: root.kind,
    rootNodeId: root.rootNodeKey,
    hostNodeId: root.hostNodeKey,
    label: root.label,
    nodeCount: root.nodeCount,
  }));
}

export function createRootEventRecords(
  sessionId: string,
  rootEvents: RootEventDraft[]
): RootEventRecord[] {
  return rootEvents.map((event) => ({
    eventId: event.eventId,
    sessionId,
    type: event.type,
    timestamp: event.timestamp,
    targetNodeId: event.targetNodeKey,
    targetLabel: event.targetLabel,
  }));
}

export function createExecutionContextRecords(
  sessionId: string,
  contexts: ExecutionContextDraft[]
): ExecutionContextRecord[] {
  return contexts.map((context) => ({
    contextId: context.contextId,
    sessionId,
    rootEventId: context.rootEventId,
    parentContextId: context.parentContextId,
    kind: context.kind,
    scheduledAt: context.scheduledAt,
    startedAt: context.startedAt,
  }));
}

export function createMutationRecords(
  sessionId: string,
  mutations: MutationDraft[],
  createId: (prefix: string) => string = (prefix) => generateId(prefix)
): MutationRecordLog[] {
  return mutations.map((mutation) => ({
    mutationId: createId('mutation'),
    sessionId,
    rootEventId: mutation.rootEventId,
    contextId: mutation.contextId,
    timestamp: mutation.timestamp,
    type: mutation.type,
    targetNodeId: mutation.targetNodeKey,
    addedNodeIds: mutation.addedNodeKeys,
    removedNodeIds: mutation.removedNodeKeys,
    attributeName: mutation.attributeName,
    oldValue: mutation.oldValue,
    newValue: mutation.newValue,
  }));
}

export function createStyleChangeRecords(
  sessionId: string,
  styleChanges: StyleChangeDraft[],
  createId: (prefix: string) => string = (prefix) => generateId(prefix)
): StyleChangeLog[] {
  return styleChanges.map((styleChange) => ({
    styleChangeId: createId('style-change'),
    sessionId,
    rootEventId: styleChange.rootEventId,
    contextId: styleChange.contextId,
    timestamp: styleChange.timestamp,
    targetNodeId: styleChange.targetNodeKey,
    source: styleChange.source,
    property: styleChange.property,
    oldValue: styleChange.oldValue,
    newValue: styleChange.newValue,
  }));
}

export function createStylesheetRuleChangeRecords(
  sessionId: string,
  drafts: StylesheetRuleChangeDraft[],
  createId: (prefix: string) => string = (prefix) => generateId(prefix)
): StylesheetRuleChangeLog[] {
  return drafts.map((draft) => ({
    stylesheetRuleChangeId: createId('stylesheet-rule-change'),
    sessionId,
    timestamp: draft.timestamp,
    selectorText: draft.selectorText,
    ruleIndex: draft.ruleIndex,
    source: draft.source,
    property: draft.property,
    oldValue: draft.oldValue,
    newValue: draft.newValue,
    rootEventId: draft.rootEventId,
    contextId: draft.contextId,
  }));
}

export function createComputedStyleDiffRecords(
  sessionId: string,
  diffs: ComputedStyleDiffDraft[],
  createId: (prefix: string) => string = (prefix) => generateId(prefix)
): ComputedStyleDiffLog[] {
  return diffs.map((diff) => ({
    computedStyleDiffId: createId('computed-style-diff'),
    sessionId,
    rootEventId: diff.rootEventId,
    contextId: diff.contextId,
    timestamp: diff.timestamp,
    targetNodeId: diff.targetNodeKey,
    source: diff.source,
    property: diff.property,
    oldValue: diff.oldValue,
    newValue: diff.newValue,
  }));
}
