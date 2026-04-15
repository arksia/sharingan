import type { ExecutionContextDraft, RootEventDraft } from '@/shared/types';
import type { RecorderEmitter } from './emitter';
import type { NodeRegistry } from './node-registry';
import type { RuntimeContextTracker } from './runtime-context';

export function createEventWiring({
  emitter,
  getActiveActivationToken,
  getNextContextId,
  getNextRootEventId,
  nodeRegistry,
  onRootEvent,
  rootEventTypes,
  runtimeContextTracker,
}: {
  emitter: RecorderEmitter;
  getActiveActivationToken: () => string | null;
  getNextContextId: () => string;
  getNextRootEventId: () => string;
  nodeRegistry: NodeRegistry;
  onRootEvent?: (rootEvent: RootEventDraft, context: ExecutionContextDraft) => void;
  rootEventTypes: readonly string[];
  runtimeContextTracker: RuntimeContextTracker;
}) {
  const handledEvents = new WeakSet<Event>();
  const installedTargets = new Set<Document | ShadowRoot>();

  const isEventInScope = (event: Event): boolean => {
    const activeRoot = nodeRegistry.getActiveRoot();
    if (!activeRoot) {
      return false;
    }

    if (event.target instanceof Node && activeRoot.contains(event.target)) {
      return true;
    }

    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    for (const shadowRoot of nodeRegistry.getObservedShadowRoots()) {
      if (path.includes(shadowRoot) || path.includes(shadowRoot.host)) {
        return true;
      }
    }

    return false;
  };

  const handleRootEvent = (event: Event): void => {
    const activeActivationToken = getActiveActivationToken();
    if (!activeActivationToken || !nodeRegistry.getActiveRoot()) {
      return;
    }

    if (handledEvents.has(event) || !isEventInScope(event) || !(event.target instanceof Node)) {
      return;
    }

    handledEvents.add(event);

    const timestamp = Date.now();
    const eventId = getNextRootEventId();
    const rootEvent: RootEventDraft = {
      eventId,
      type: event.type,
      timestamp,
      targetNodeKey: nodeRegistry.getNodeId(event.target),
      targetLabel: nodeRegistry.formatNodeLabel(event.target),
    };
    const contextId = getNextContextId();
    const context: ExecutionContextDraft = {
      contextId,
      rootEventId: eventId,
      kind: 'event-sync',
      startedAt: timestamp,
    };

    emitter.emitRootEvents(activeActivationToken, [rootEvent], [context]);
    onRootEvent?.(rootEvent, context);
    runtimeContextTracker.runRootEventContext({
      activationToken: activeActivationToken,
      rootEventId: eventId,
      contextId,
    });
  };

  return {
    handleRootEvent,

    installRootEventListeners(target: Document | ShadowRoot): void {
      if (installedTargets.has(target)) {
        return;
      }

      rootEventTypes.forEach((type) => {
        target.addEventListener(type, handleRootEvent, true);
      });
      installedTargets.add(target);
    },

    uninstallRootEventListeners(target: Document | ShadowRoot): void {
      if (!installedTargets.has(target)) {
        return;
      }

      rootEventTypes.forEach((type) => {
        target.removeEventListener(type, handleRootEvent, true);
      });
      installedTargets.delete(target);
    },
  };
}
