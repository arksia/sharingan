import type { ExecutionContextDraft, ObservedRootDraft, RootEventDraft } from '@/shared/types';
export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT } from '@/shared/recorder-protocol';

const ROOT_EVENT_TYPES = [
  'click',
  'input',
  'change',
  'keydown',
  'keyup',
  'submit',
  'focusin',
  'focusout',
] as const;

function countNodes(root: Node): number {
  let count = 1;
  root.childNodes.forEach((child) => {
    if (child instanceof Element && child.shadowRoot) {
      count += countNodes(child.shadowRoot);
    }

    if (child.hasChildNodes()) {
      count += countNodes(child);
    }
  });

  return count;
}

function formatElementLabel(element: Element): string {
  let label = element.tagName.toLowerCase();
  if (element.id) {
    label += `#${element.id}`;
  }

  return label;
}

function formatNodeLabel(node: Node): string {
  if (node instanceof Element) {
    return formatElementLabel(node);
  }

  if (node instanceof ShadowRoot) {
    return `${node.host.tagName.toLowerCase()}#shadow-root(open)`;
  }

  if (node.nodeType === Node.DOCUMENT_NODE) {
    return 'document';
  }

  if (node.nodeType === Node.TEXT_NODE) {
    return '#text';
  }

  return 'node';
}

export function collectObservedRoots(root: Element): ObservedRootDraft[] {
  const observedRoots: ObservedRootDraft[] = [
    {
      kind: 'selected-root',
      label: formatElementLabel(root),
      nodeCount: countNodes(root),
      rootNodeKey: 'selected-root',
    },
  ];

  const queue: Element[] = [root];
  let shadowRootIndex = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current.shadowRoot) {
      shadowRootIndex += 1;
      // Only open shadow roots are observable here.
      observedRoots.push({
        kind: 'shadow-root',
        label: `${current.tagName.toLowerCase()}#shadow-root(open)`,
        nodeCount: countNodes(current.shadowRoot),
        rootNodeKey: `shadow-root-${shadowRootIndex}`,
        hostNodeKey: `shadow-host-${shadowRootIndex}`,
      });

      Array.from(current.shadowRoot.children).forEach((element) => {
        queue.push(element);
      });
    }

    Array.from(current.children).forEach((element) => {
      queue.push(element);
    });
  }

  return observedRoots;
}

export function installMainWorldRecorder(targetWindow: Window = window): void {
  const recorderWindow = targetWindow as Window & {
    __SHARINGAN_MAIN_WORLD_RECORDER__?: {
      installed: boolean;
      document?: Document;
    };
  };

  const existingRecorder = recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__;
  if (existingRecorder?.installed && existingRecorder.document === targetWindow.document) {
    return;
  }

  // Keep repeated injections idempotent.
  recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__ = {
    installed: true,
    document: targetWindow.document,
  };

  const nodeIds = new WeakMap<Node, string>();
  let nodeIdIndex = 0;
  let rootEventIndex = 0;
  let activeRoot: Element | null = null;
  let activeActivationToken: string | null = null;
  const observedShadowRoots = new Set<ShadowRoot>();
  const installedShadowRootListeners = new WeakSet<ShadowRoot>();
  let rootEventListenersInstalled = false;
  const handledEvents = new WeakSet<Event>();

  const getNodeId = (node: Node): string => {
    const existing = nodeIds.get(node);
    if (existing) {
      return existing;
    }

    nodeIdIndex += 1;
    const next = `node-${nodeIdIndex}`;
    nodeIds.set(node, next);
    return next;
  };

  const collectOpenShadowRootsInPage = (root: Element): ShadowRoot[] => {
    const shadowRoots: ShadowRoot[] = [];
    const queue: Element[] = [root];

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) {
        continue;
      }

      if (current.shadowRoot) {
        shadowRoots.push(current.shadowRoot);
        Array.from(current.shadowRoot.children).forEach((element) => {
          queue.push(element);
        });
      }

      Array.from(current.children).forEach((element) => {
        queue.push(element);
      });
    }

    return shadowRoots;
  };

  const isEventInScope = (event: Event): boolean => {
    if (!activeRoot) {
      return false;
    }

    if (event.target instanceof Node && activeRoot.contains(event.target)) {
      return true;
    }

    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    for (const shadowRoot of observedShadowRoots) {
      if (path.includes(shadowRoot) || path.includes(shadowRoot.host)) {
        return true;
      }
    }

    return false;
  };

  const handleRootEvent = (event: Event): void => {
    if (!activeRoot || !activeActivationToken) {
      return;
    }

    if (handledEvents.has(event)) {
      return;
    }

    if (!isEventInScope(event)) {
      return;
    }

    if (!(event.target instanceof Node)) {
      return;
    }

    handledEvents.add(event);

    const timestamp = Date.now();
    rootEventIndex += 1;
    const eventId = `root-event-${rootEventIndex}`;
    const rootEvent: RootEventDraft = {
      eventId,
      type: event.type,
      timestamp,
      targetNodeKey: getNodeId(event.target),
      targetLabel: formatNodeLabel(event.target),
    };
    const context: ExecutionContextDraft = {
      rootEventId: eventId,
      kind: 'event-sync',
      startedAt: timestamp,
    };

    targetWindow.postMessage(
      {
        source: 'sharingan:main-world',
        type: 'RECORDER_ROOT_EVENTS',
        payload: {
          activationToken: activeActivationToken,
          rootEvents: [rootEvent],
          contexts: [context],
        },
      },
      '*'
    );
  };

  const installRootEventListeners = (target: Document | ShadowRoot): void => {
    ROOT_EVENT_TYPES.forEach((type) => {
      target.addEventListener(type, handleRootEvent, true);
    });
  };

  targetWindow.document.addEventListener(
    'sharingan:activate-root-capture',
    (event) => {
      const countNodesInPage = (root: Node): number => {
        let count = 1;
        root.childNodes.forEach((child) => {
          if (child instanceof Element && child.shadowRoot) {
            count += countNodesInPage(child.shadowRoot);
          }

          if (child.hasChildNodes()) {
            count += countNodesInPage(child);
          }
        });

        return count;
      };

      const formatElementLabelInPage = (element: Element): string => {
        let label = element.tagName.toLowerCase();
        if (element.id) {
          label += `#${element.id}`;
        }

        return label;
      };

      const collectObservedRootsInPage = (root: Element): ObservedRootDraft[] => {
        const observedRoots: ObservedRootDraft[] = [
          {
            kind: 'selected-root',
            label: formatElementLabelInPage(root),
            nodeCount: countNodesInPage(root),
            rootNodeKey: getNodeId(root),
          },
        ];

        const queue: Element[] = [root];
        while (queue.length > 0) {
          const current = queue.shift();
          if (!current) {
            continue;
          }

          if (current.shadowRoot) {
            observedRoots.push({
              kind: 'shadow-root',
              label: `${current.tagName.toLowerCase()}#shadow-root(open)`,
              nodeCount: countNodesInPage(current.shadowRoot),
              rootNodeKey: getNodeId(current.shadowRoot),
              hostNodeKey: getNodeId(current),
            });

            Array.from(current.shadowRoot.children).forEach((element) => {
              queue.push(element);
            });
          }

          Array.from(current.children).forEach((element) => {
            queue.push(element);
          });
        }

        return observedRoots;
      };

      const activatedRoot = event.target;
      const detail = (event as CustomEvent<{ activationToken?: string }>).detail;
      if (!detail?.activationToken || !(activatedRoot instanceof Element)) {
        return;
      }

      const activationToken = detail.activationToken;
      activeRoot = activatedRoot;
      activeActivationToken = activationToken;
      getNodeId(activatedRoot);

      observedShadowRoots.clear();
      const shadowRoots = collectOpenShadowRootsInPage(activatedRoot);
      shadowRoots.forEach((shadowRoot) => {
        observedShadowRoots.add(shadowRoot);
        getNodeId(shadowRoot);
        getNodeId(shadowRoot.host);
        if (!installedShadowRootListeners.has(shadowRoot)) {
          installRootEventListeners(shadowRoot);
          installedShadowRootListeners.add(shadowRoot);
        }
      });

      if (!rootEventListenersInstalled) {
        installRootEventListeners(targetWindow.document);
        rootEventListenersInstalled = true;
      }

      // READY confirms boot; OBSERVED_ROOTS carries the first scope snapshot.
      targetWindow.postMessage(
        {
          source: 'sharingan:main-world',
          type: 'RECORDER_READY',
          payload: {
            activationToken,
          },
        },
        '*'
      );

      targetWindow.postMessage(
        {
          source: 'sharingan:main-world',
          type: 'RECORDER_OBSERVED_ROOTS',
          payload: {
            activationToken,
            observedRoots: collectObservedRootsInPage(activatedRoot),
          },
        },
        '*'
      );
    },
    true
  );
}
