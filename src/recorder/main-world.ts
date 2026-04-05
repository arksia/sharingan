import type {
  ExecutionContextDraft,
  MutationDraft,
  ObservedRootDraft,
  RootEventDraft,
} from '@/shared/types';
export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT } from '@/shared/recorder-protocol';

type AsyncContextKind = Exclude<ExecutionContextDraft['kind'], 'event-sync'>;
type MutationAttributionState = {
  activationToken: string;
  rootEventId: string;
  contextId: string;
};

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
  const mainWorldMessageSource = 'sharingan:main-world';
  const rootCaptureActivateEvent = 'sharingan:activate-root-capture';
  const activationTokenAttribute = 'data-sharingan-activation-token';
  const rootEventTypes = [
    'click',
    'input',
    'change',
    'keydown',
    'keyup',
    'submit',
    'focusin',
    'focusout',
  ] as const;
  const schedulerHost = globalThis as typeof globalThis & {
    setTimeout: Window['setTimeout'];
    queueMicrotask?: Window['queueMicrotask'];
    requestAnimationFrame?: Window['requestAnimationFrame'];
  };
  const nativeSetTimeout = schedulerHost.setTimeout.bind(schedulerHost);
  const nativeMessagePort =
    typeof globalThis.MessagePort === 'function' ? globalThis.MessagePort : null;
  const nativeRequestAnimationFrame =
    typeof schedulerHost.requestAnimationFrame === 'function'
      ? schedulerHost.requestAnimationFrame.bind(schedulerHost)
      : null;
  const nativePromiseThen = Promise.prototype.then;
  const nativePromiseCatch = Promise.prototype.catch;
  const nativePromiseFinally = Promise.prototype.finally;
  const nativeQueueMicrotask: Window['queueMicrotask'] =
    typeof schedulerHost.queueMicrotask === 'function'
      ? schedulerHost.queueMicrotask.bind(schedulerHost)
      : (callback: VoidFunction): void => {
          nativePromiseThen.call(Promise.resolve(), callback);
        };

  const formatNodeLabelInPage = (node: Node): string => {
    if (node instanceof Element) {
      let label = node.tagName.toLowerCase();
      if (node.id) {
        label += `#${node.id}`;
      }
      return label;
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
  };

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
  let contextIndex = 0;
  let activeRoot: Element | null = null;
  let activeActivationToken: string | null = null;
  let activeContextActivationToken: string | null = null;
  let activeRootEventId: string | null = null;
  let activeContextId: string | null = null;
  let activeContextKind: ExecutionContextDraft['kind'] | null = null;
  let retainedMutationAttribution: MutationAttributionState | null = null;
  let activeMutationObserver: MutationObserver | null = null;
  let schedulerInstalled = false;
  const observedShadowRoots = new Set<ShadowRoot>();
  const installedShadowRootListeners = new WeakSet<ShadowRoot>();
  let rootEventListenersInstalled = false;
  const handledEvents = new WeakSet<Event>();

  const schedulerTarget =
    typeof targetWindow.setTimeout === 'function' && typeof targetWindow.queueMicrotask === 'function'
      ? (targetWindow as Window & typeof globalThis)
      : schedulerHost;

  const getNextContextId = (): string => {
    contextIndex += 1;
    return `context-${contextIndex}`;
  };

  const emitRecorderContexts = (activationToken: string, contexts: ExecutionContextDraft[]): void => {
    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_CONTEXTS',
        payload: {
          activationToken,
          contexts,
        },
      },
      '*'
    );
  };

  const runWithContext = <Args extends unknown[], ReturnValue>(
    state: { activationToken: string; rootEventId: string; parentContextId: string },
    kind: ExecutionContextDraft['kind'],
    contextId: string,
    callback: (...args: Args) => ReturnValue,
    thisValue: unknown,
    args: Args,
    scheduledAt?: number
  ): ReturnValue => {
    const context: ExecutionContextDraft = {
      contextId,
      rootEventId: state.rootEventId,
      parentContextId: state.parentContextId,
      kind,
      scheduledAt,
      startedAt: Date.now(),
    };

    emitRecorderContexts(state.activationToken, [context]);

    const previousRootEventId = activeRootEventId;
    const previousContextId = activeContextId;
    const previousActivationToken = activeContextActivationToken;
    const previousContextKind = activeContextKind;
    const shouldRetainAttribution =
      !previousActivationToken && !previousRootEventId && !previousContextId;
    activeContextActivationToken = state.activationToken;
    activeRootEventId = state.rootEventId;
    activeContextId = contextId;
    activeContextKind = kind;

    try {
      // Keep the current async callback active for mutation attribution only.
      return callback.apply(thisValue, args);
    } finally {
      nativeQueueMicrotask(() => {
        if (activeRootEventId === state.rootEventId && activeContextId === contextId) {
          if (shouldRetainAttribution) {
            retainMutationAttribution({
              activationToken: state.activationToken,
              rootEventId: state.rootEventId,
              contextId,
            });
          }
          activeContextActivationToken = previousActivationToken;
          activeRootEventId = previousRootEventId;
          activeContextId = previousContextId;
          activeContextKind = previousContextKind;
        }
      });
    }
  };

  const emitRecorderMutations = (activationToken: string, mutations: MutationDraft[]): void => {
    if (mutations.length === 0) {
      return;
    }

    targetWindow.postMessage(
      {
        source: mainWorldMessageSource,
        type: 'RECORDER_MUTATIONS',
        payload: {
          activationToken,
          mutations,
        },
      },
      '*'
    );
  };

  const retainMutationAttribution = (state: MutationAttributionState): void => {
    const retainedState = { ...state };
    retainedMutationAttribution = retainedState;

    nativeSetTimeout(() => {
      if (retainedMutationAttribution === retainedState) {
        retainedMutationAttribution = null;
      }
    }, 0);
  };

  const getCurrentMutationAttribution = (): MutationAttributionState | null => {
    if (activeContextActivationToken && activeRootEventId && activeContextId) {
      return {
        activationToken: activeContextActivationToken,
        rootEventId: activeRootEventId,
        contextId: activeContextId,
      };
    }

    return retainedMutationAttribution;
  };

  const getActiveScheduleState = (): { activationToken: string; rootEventId: string; parentContextId: string } | null => {
    if (
      !activeContextActivationToken ||
      !activeRootEventId ||
      !activeContextId ||
      activeContextKind !== 'event-sync'
    ) {
      return null;
    }

    return {
      activationToken: activeContextActivationToken,
      rootEventId: activeRootEventId,
      parentContextId: activeContextId,
    };
  };

  const wrapScheduledCallback = <Args extends unknown[], ReturnValue>(
    callback: (...args: Args) => ReturnValue,
    kind: AsyncContextKind,
    state: { activationToken: string; rootEventId: string; parentContextId: string }
  ): ((...args: Args) => ReturnValue) => {
    const contextId = getNextContextId();
    const scheduledAt = Date.now();

    return function wrappedCallback(this: unknown, ...args: Args): ReturnValue {
      return runWithContext(state, kind, contextId, callback, this, args, scheduledAt);
    };
  };

  const installSchedulerWrappers = (): void => {
    if (schedulerInstalled) {
      return;
    }

    schedulerInstalled = true;

    schedulerTarget.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]): number => {
      const state = getActiveScheduleState();
      if (!state || typeof handler !== 'function') {
        return nativeSetTimeout(handler, timeout, ...args);
      }

      const wrappedHandler = wrapScheduledCallback(handler as (...callbackArgs: unknown[]) => unknown, 'timeout', state);
      return nativeSetTimeout(wrappedHandler as TimerHandler, timeout, ...args);
    }) as Window['setTimeout'];

    schedulerTarget.queueMicrotask = ((callback: VoidFunction): void => {
      const state = getActiveScheduleState();
      if (!state) {
        nativeQueueMicrotask(callback);
        return;
      }

      const wrappedCallback = wrapScheduledCallback(callback as () => void, 'microtask', state);
      nativeQueueMicrotask(wrappedCallback as VoidFunction);
    }) as Window['queueMicrotask'];

    if (nativeRequestAnimationFrame) {
      schedulerTarget.requestAnimationFrame = ((callback: FrameRequestCallback): number => {
        const state = getActiveScheduleState();
        if (!state) {
          return nativeRequestAnimationFrame(callback);
        }

        const wrappedCallback = wrapScheduledCallback(
          callback as (timestamp: DOMHighResTimeStamp) => void,
          'raf',
          state
        );
        return nativeRequestAnimationFrame(wrappedCallback as FrameRequestCallback);
      }) as Window['requestAnimationFrame'];
    }

    Promise.prototype.then = (function <
      TResult1 = unknown,
      TResult2 = never
    >(
      this: Promise<unknown>,
      onFulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
      onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ): Promise<TResult1 | TResult2> {
      const state = getActiveScheduleState();
      if (!state) {
        return nativePromiseThen.call(this, onFulfilled, onRejected) as Promise<TResult1 | TResult2>;
      }

      const wrappedFulfilled =
        typeof onFulfilled === 'function'
          ? (wrapScheduledCallback(
              onFulfilled as (value: unknown) => TResult1 | PromiseLike<TResult1>,
              'promise-then',
              state
            ) as typeof onFulfilled)
          : onFulfilled;
      const wrappedRejected =
        typeof onRejected === 'function'
          ? (wrapScheduledCallback(
              onRejected as (reason: unknown) => TResult2 | PromiseLike<TResult2>,
              'promise-catch',
              state
            ) as typeof onRejected)
          : onRejected;

      return nativePromiseThen.call(this, wrappedFulfilled, wrappedRejected) as Promise<
        TResult1 | TResult2
      >;
    }) as typeof Promise.prototype.then;

    Promise.prototype.catch = (function <TResult = never>(
      this: Promise<unknown>,
      onRejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null
    ): Promise<unknown | TResult> {
      const state = getActiveScheduleState();
      if (!state) {
        return nativePromiseCatch.call(this, onRejected);
      }

      const wrappedRejected =
        typeof onRejected === 'function'
          ? (wrapScheduledCallback(
              onRejected as (reason: unknown) => TResult | PromiseLike<TResult>,
              'promise-catch',
              state
            ) as typeof onRejected)
          : onRejected;

      return nativePromiseCatch.call(this, wrappedRejected);
    }) as typeof Promise.prototype.catch;

    Promise.prototype.finally = (function (
      this: Promise<unknown>,
      onFinally?: (() => void) | null
    ): Promise<unknown> {
      const state = getActiveScheduleState();
      if (!state) {
        return nativePromiseFinally.call(this, onFinally);
      }

      const wrappedFinally =
        typeof onFinally === 'function'
          ? (wrapScheduledCallback(onFinally as () => void, 'promise-finally', state) as typeof onFinally)
          : onFinally;

      return nativePromiseFinally.call(this, wrappedFinally);
    }) as typeof Promise.prototype.finally;

    if (nativeMessagePort) {
      const nativePortPostMessage = nativeMessagePort.prototype.postMessage;

      nativeMessagePort.prototype.postMessage = function postMessageWithAttribution(
        this: MessagePort,
        message: unknown,
        options?: StructuredSerializeOptions | Transferable[]
      ): void {
        const state = getActiveScheduleState();
        if (state) {
          const contextId = getNextContextId();
          const timestamp = Date.now();

          emitRecorderContexts(state.activationToken, [
            {
              contextId,
              rootEventId: state.rootEventId,
              parentContextId: state.parentContextId,
              kind: 'message-channel',
              scheduledAt: timestamp,
              startedAt: timestamp,
            },
          ]);

          retainMutationAttribution({
            activationToken: state.activationToken,
            rootEventId: state.rootEventId,
            contextId,
          });
        }

        (nativePortPostMessage as (message: unknown, options?: unknown) => void).call(
          this,
          message,
          options
        );
      };
    }
  };

  installSchedulerWrappers();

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
      targetLabel: formatNodeLabelInPage(event.target),
    };
    const contextId = getNextContextId();
    const context: ExecutionContextDraft = {
      contextId,
      rootEventId: eventId,
      kind: 'event-sync',
      startedAt: timestamp,
    };

    targetWindow.postMessage(
          {
            source: mainWorldMessageSource,
            type: 'RECORDER_ROOT_EVENTS',
            payload: {
              activationToken: activeActivationToken,
          rootEvents: [rootEvent],
          contexts: [context],
        },
      },
      '*'
    );

    const previousRootEventId = activeRootEventId;
    const previousContextId = activeContextId;
    const previousActivationToken = activeContextActivationToken;
    const previousContextKind = activeContextKind;
    const shouldRetainAttribution =
      !previousActivationToken && !previousRootEventId && !previousContextId;
    const eventActivationToken = activeActivationToken;
    activeContextActivationToken = eventActivationToken;
    activeRootEventId = eventId;
    activeContextId = contextId;
    activeContextKind = 'event-sync';
    // Clear event-sync state after the current dispatch completes, even if propagation is stopped.
    nativeQueueMicrotask(() => {
      if (activeRootEventId === eventId && activeContextId === contextId) {
        if (shouldRetainAttribution) {
          retainMutationAttribution({
            activationToken: eventActivationToken,
            rootEventId: eventId,
            contextId,
          });
        }
        activeContextActivationToken = previousActivationToken;
        activeRootEventId = previousRootEventId;
        activeContextId = previousContextId;
        activeContextKind = previousContextKind;
      }
    });
  };

  const isNodeInObservedScope = (node: Node): boolean => {
    if (!activeRoot) {
      return false;
    }

    if (node instanceof ShadowRoot) {
      return observedShadowRoots.has(node);
    }

    if (activeRoot.contains(node)) {
      return true;
    }

    const root = node.getRootNode();
    return root instanceof ShadowRoot && observedShadowRoots.has(root);
  };

  const toMutationDraft = (record: MutationRecord): MutationDraft | null => {
    if (!activeRoot || !activeActivationToken || !isNodeInObservedScope(record.target)) {
      return null;
    }

    if (record.type === 'attributes' && record.attributeName === activationTokenAttribute) {
      return null;
    }

    const attribution = getCurrentMutationAttribution();

    const draft: MutationDraft = {
      type: record.type,
      timestamp: Date.now(),
      targetNodeKey: getNodeId(record.target),
      rootEventId:
        attribution?.activationToken === activeActivationToken ? attribution.rootEventId : undefined,
      contextId:
        attribution?.activationToken === activeActivationToken ? attribution.contextId : undefined,
    };

    if (record.type === 'childList') {
      draft.addedNodeKeys = Array.from(record.addedNodes).map((node) => getNodeId(node));
      draft.removedNodeKeys = Array.from(record.removedNodes).map((node) => getNodeId(node));
      return draft;
    }

    if (record.type === 'attributes') {
      draft.attributeName = record.attributeName ?? undefined;
      draft.oldValue = record.oldValue;
      draft.newValue =
        record.target instanceof Element && record.attributeName
          ? record.target.getAttribute(record.attributeName)
          : null;
      return draft;
    }

    draft.oldValue = record.oldValue;
    draft.newValue = record.target.nodeValue;
    return draft;
  };

  const installMutationObserver = (root: Element, shadowRoots: ShadowRoot[]): void => {
    activeMutationObserver?.disconnect();

    const observer = new MutationObserver((records) => {
      if (!activeActivationToken) {
        return;
      }

      const mutations = records
        .map((record) => toMutationDraft(record))
        .filter((draft): draft is MutationDraft => draft !== null);

      emitRecorderMutations(activeActivationToken, mutations);
    });

    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
      attributeOldValue: true,
      characterDataOldValue: true,
    });

    shadowRoots.forEach((shadowRoot) => {
      observer.observe(shadowRoot, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
        attributeOldValue: true,
        characterDataOldValue: true,
      });
    });

    activeMutationObserver = observer;
  };

  const installRootEventListeners = (target: Document | ShadowRoot): void => {
    rootEventTypes.forEach((type) => {
      target.addEventListener(type, handleRootEvent, true);
    });
  };

  targetWindow.document.addEventListener(
    rootCaptureActivateEvent,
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
      if (!(activatedRoot instanceof Element)) {
        return;
      }

      const detail = (event as CustomEvent<{ activationToken?: string } | string>).detail;
      const activationToken =
        (typeof detail === 'string' ? detail : detail?.activationToken) ??
        activatedRoot.getAttribute(activationTokenAttribute);
      if (!activationToken) {
        return;
      }

      activeRoot = activatedRoot;
      activeActivationToken = activationToken;
      retainedMutationAttribution = null;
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

      installMutationObserver(activatedRoot, shadowRoots);

      if (!rootEventListenersInstalled) {
        installRootEventListeners(targetWindow.document);
        rootEventListenersInstalled = true;
      }

      // READY confirms boot; OBSERVED_ROOTS carries the first scope snapshot.
      targetWindow.postMessage(
        {
          source: mainWorldMessageSource,
          type: 'RECORDER_READY',
          payload: {
            activationToken,
          },
        },
        '*'
      );

      targetWindow.postMessage(
        {
          source: mainWorldMessageSource,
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
