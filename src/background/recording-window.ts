import type { FlowEdge, FlowNode, RecorderWindowUpdatePayload, SessionRecord } from '@/shared/types';

export function hasMatchingRecordingWindowSession(
  session: SessionRecord | null,
  activationToken: string | undefined
): session is SessionRecord & { recordingWindowId: string } {
  return (
    !!session &&
    session.status === 'recording' &&
    !!session.recordingWindowId &&
    !!activationToken &&
    session.activationToken === activationToken
  );
}

export async function persistRecordingWindowUpdate({
  payload,
  session,
  sessionStore,
}: {
  payload: RecorderWindowUpdatePayload;
  session: SessionRecord | null;
  sessionStore: {
    appendWindowNodes(windowId: string, nodes: FlowNode[], edges: FlowEdge[]): Promise<void>;
  };
}): Promise<boolean> {
  if (
    !hasMatchingRecordingWindowSession(session, payload.activationToken) ||
    (payload.nodes.length === 0 && payload.edges.length === 0)
  ) {
    return false;
  }

  await sessionStore.appendWindowNodes(session.recordingWindowId, payload.nodes, payload.edges);
  return true;
}
