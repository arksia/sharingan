import { generateId } from '@/shared/messaging';
import type {
  ExecutionContextDraft,
  ExecutionContextRecord,
  ObservedRootDraft,
  ObservedRootRecord,
  RootEventDraft,
  RootEventRecord,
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
  contexts: ExecutionContextDraft[],
  createId: (prefix: string) => string = (prefix) => generateId(prefix)
): ExecutionContextRecord[] {
  return contexts.map((context) => ({
    contextId: createId('context'),
    sessionId,
    rootEventId: context.rootEventId,
    parentContextId: context.parentContextId,
    kind: context.kind,
    scheduledAt: context.scheduledAt,
    startedAt: context.startedAt,
  }));
}
