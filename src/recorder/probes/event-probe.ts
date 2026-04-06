import type { ExecutionContextDraft, RootEventDraft } from '@/shared/types';
import { createEventWiring } from '../core/event-wiring';
import type { RecorderEmitter } from '../core/emitter';
import type { NodeRegistry } from '../core/node-registry';
import type { RuntimeContextTracker } from '../core/runtime-context';

export interface EventEvidence {
  kind: 'event';
  eventId: string;
  contextId: string;
  eventType: string;
  timestamp: number;
  targetNodeId: string;
  targetLabel: string;
}

export interface EventProbeRuntime {
  recordEventEvidence(activationToken: string, evidence: EventEvidence): void;
}

export interface EventProbe {
  installRootEventListeners(target: Document | ShadowRoot): void;
}

export function toEventEvidence(
  rootEvent: RootEventDraft,
  context: Pick<ExecutionContextDraft, 'contextId'>
): EventEvidence {
  return {
    kind: 'event',
    eventId: rootEvent.eventId,
    contextId: context.contextId,
    eventType: rootEvent.type,
    timestamp: rootEvent.timestamp,
    targetNodeId: rootEvent.targetNodeKey,
    targetLabel: rootEvent.targetLabel,
  };
}

export function createEventProbe(
  {
    emitter,
    getActiveActivationToken,
    getNextContextId,
    getNextRootEventId,
    nodeRegistry,
    rootEventTypes,
    runtime,
    runtimeContextTracker,
  }: {
    emitter: RecorderEmitter;
    getActiveActivationToken: () => string | null;
    getNextContextId: () => string;
    getNextRootEventId: () => string;
    nodeRegistry: NodeRegistry;
    rootEventTypes: readonly string[];
    runtime: EventProbeRuntime;
    runtimeContextTracker: RuntimeContextTracker;
  },
  {
    createEventWiring: createEventWiringImpl = createEventWiring,
  }: {
    createEventWiring?: typeof createEventWiring;
  } = {}
): EventProbe {
  const eventWiring = createEventWiringImpl({
    emitter,
    getActiveActivationToken,
    getNextContextId,
    getNextRootEventId,
    nodeRegistry,
    onRootEvent(rootEvent, context): void {
      const activationToken = getActiveActivationToken();
      if (!activationToken) {
        return;
      }
      runtime.recordEventEvidence(activationToken, toEventEvidence(rootEvent, context));
    },
    rootEventTypes,
    runtimeContextTracker,
  });

  return {
    installRootEventListeners: eventWiring.installRootEventListeners,
  };
}

export const EVENT_PROBE_RUNTIME_SOURCE = [
  toEventEvidence.toString(),
  `
function createEventProbe(
  {
    emitter,
    getActiveActivationToken,
    getNextContextId,
    getNextRootEventId,
    nodeRegistry,
    rootEventTypes,
    runtime,
    runtimeContextTracker,
  },
  dependencies = {}
) {
  const { createEventWiring: createEventWiringImpl = createEventWiring } = dependencies;
  const eventWiring = createEventWiringImpl({
    emitter,
    getActiveActivationToken,
    getNextContextId,
    getNextRootEventId,
    nodeRegistry,
    onRootEvent(rootEvent, context) {
      const activationToken = getActiveActivationToken();
      if (!activationToken) {
        return;
      }
      runtime.recordEventEvidence(activationToken, toEventEvidence(rootEvent, context));
    },
    rootEventTypes,
    runtimeContextTracker,
  });
  return {
    installRootEventListeners: eventWiring.installRootEventListeners,
  };
}
`,
].join('\n');
