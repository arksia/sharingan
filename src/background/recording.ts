import { generateId } from '@/shared/messaging';
import type { ObservedRootDraft, ObservedRootRecord } from '@/shared/types';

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
