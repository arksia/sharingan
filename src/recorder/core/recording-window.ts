import { resolveAttribution } from './attribution-engine';
import { createDomInstrumentation } from './dom-instrumentation';
import { createRecorderEmitter } from './emitter';
import { createEventWiring } from './event-wiring';
import { createNodeRegistry } from './node-registry';
import { createObservedScope } from './observed-scope';
import { createRuntimeContextTracker } from './runtime-context';
import { installSchedulerInstrumentation, type SchedulerTarget } from './scheduler-instrumentation';
import { createFlowGraph, type FlowGraphSnapshot } from './flow-graph';
import type { DomNodeSnapshot, FlowEdge, FlowNode } from '@/shared/types';
import { getEvidenceVisibilityScore, synthesizeVisibleEffect } from './visibility-engine';
import {
  createAsyncProbe,
  type AsyncProbeRuntime,
  type TaskEvidence,
} from '../probes/async-probe';
import {
  createEventProbe,
  type EventEvidence,
  type EventProbeRuntime,
} from '../probes/event-probe';
import {
  createMutationProbe,
  type DomChangeEvidence,
  type MutationProbeRuntime,
} from '../probes/mutation-probe';
import {
  createInlineStyleProbe,
  type InlineStyleEvidence,
  type InlineStyleProbeRuntime,
} from '../probes/inline-style-probe';
import {
  createStylesheetRuleProbe,
  type StylesheetRuleEvidence,
  type StylesheetRuleProbeRuntime,
} from '../probes/stylesheet-rule-probe';
import {
  createComputedStyleProbe,
  type ComputedStyleEvidence,
  type ComputedStyleProbeRuntime,
} from '../probes/computed-style-probe';
import {
  createMotionProbe,
  type MotionEvidence,
  type MotionProbeRuntime,
} from '../probes/motion-probe';

export interface InstallRecorderRuntimeOptions {
  activationTokenAttribute?: string;
  mainWorldMessageSource?: string;
  rootCaptureActivateEvent?: string;
}

export interface RecordingWindowRuntime {
  install(): void;
  activate(root: Element, activationToken: string): void;
  deactivate(): void;
  dispose(): void;
}

interface RecordingWindowRuntimeDependencies {
  createAsyncProbe?: typeof createAsyncProbe;
  createComputedStyleProbe?: typeof createComputedStyleProbe;
  createDomInstrumentation?: typeof createDomInstrumentation;
  createEmitter?: typeof createRecorderEmitter;
  createEventProbe?: typeof createEventProbe;
  createEventWiring?: typeof createEventWiring;
  createInlineStyleProbe?: typeof createInlineStyleProbe;
  createMotionProbe?: typeof createMotionProbe;
  createMutationProbe?: typeof createMutationProbe;
  createNodeRegistry?: typeof createNodeRegistry;
  createObservedScope?: typeof createObservedScope;
  createRuntimeContextTracker?: typeof createRuntimeContextTracker;
  createStylesheetRuleProbe?: typeof createStylesheetRuleProbe;
  installSchedulerInstrumentation?: typeof installSchedulerInstrumentation;
}

interface ResolvedRecordingWindowRuntimeDependencies {
  createAsyncProbe: typeof createAsyncProbe;
  createComputedStyleProbe: typeof createComputedStyleProbe;
  createDomInstrumentation: typeof createDomInstrumentation;
  createEmitter: typeof createRecorderEmitter;
  createEventProbe: typeof createEventProbe;
  createEventWiring: typeof createEventWiring;
  createInlineStyleProbe: typeof createInlineStyleProbe;
  createMotionProbe: typeof createMotionProbe;
  createMutationProbe: typeof createMutationProbe;
  createNodeRegistry: typeof createNodeRegistry;
  createObservedScope: typeof createObservedScope;
  createRuntimeContextTracker: typeof createRuntimeContextTracker;
  createStylesheetRuleProbe: typeof createStylesheetRuleProbe;
  installSchedulerInstrumentation: typeof installSchedulerInstrumentation;
}

interface RecorderFlowRuntime
  extends AsyncProbeRuntime,
    EventProbeRuntime,
    MutationProbeRuntime,
    InlineStyleProbeRuntime,
    StylesheetRuleProbeRuntime,
    ComputedStyleProbeRuntime,
    MotionProbeRuntime {
  deactivate(): void;
  reset(activationToken: string): void;
  snapshot(): FlowGraphSnapshot;
}

function createRecorderFlowRuntime({
  emitWindowUpdate,
  getDomTreeSnapshot,
  getNodeById,
}: {
  emitWindowUpdate: (
    activationToken: string,
    nodes: FlowNode[],
    edges: FlowEdge[],
    domTree?: DomNodeSnapshot
  ) => void;
  getDomTreeSnapshot: () => DomNodeSnapshot | null;
  getNodeById: (nodeId: string) => Node | null;
}): RecorderFlowRuntime {
  let activeActivationToken: string | null = null;
  let domChangeIndex = 0;
  let styleChangeIndex = 0;
  let motionIndex = 0;
  let effectIndex = 0;
  let flowGraph = createFlowGraph();
  let eventNodeIds = new Set<string>();
  let eventContextToNodeId = new Map<string, string>();
  let taskContextToNodeId = new Map<string, string>();
  let latestStyleNodeIdByTarget = new Map<string, string>();
  let latestEffectNodeIdByTarget = new Map<string, string>();
  let computedNodeIdsByBatchId = new Map<string, string[]>();
  let pendingEffectBatches = new Map<
    string,
    {
      activationToken: string;
      attribution: 'direct' | 'inferred' | 'unresolved';
      evidence: ComputedStyleEvidence;
    }
  >();
  let scheduledEffectBatchIds = new Set<string>();
  let recentStyleEvidence: InlineStyleEvidence[] = [];
  let recentComputedEvidence: ComputedStyleEvidence[] = [];
  let recentRuleEvidence: StylesheetRuleEvidence[] = [];

  const pushRecentEvidence = <Evidence>(bucket: Evidence[], evidence: Evidence): void => {
    bucket.push(evidence);
    if (bucket.length > 20) {
      bucket.splice(0, bucket.length - 20);
    }
  };

  const sharesAttribution = (
    left: { contextId?: string; rootEventId?: string },
    right: { contextId?: string; rootEventId?: string }
  ): boolean => {
    if (left.contextId && right.contextId) {
      return left.contextId === right.contextId;
    }

    return Boolean(left.rootEventId && right.rootEventId && left.rootEventId === right.rootEventId);
  };

  const resolveCauseIds = ({
    contextId,
    preferredCauseIds = [],
    rootEventId,
  }: {
    contextId?: string;
    preferredCauseIds?: string[];
    rootEventId?: string;
  }) => {
    const preferredNodeIds = preferredCauseIds
      .map((causeId) => taskContextToNodeId.get(causeId) ?? eventContextToNodeId.get(causeId) ?? null)
      .filter((causeId): causeId is string => causeId !== null);
    if (preferredNodeIds.length > 0) {
      return resolveAttribution(preferredNodeIds, 'direct');
    }

    if (contextId) {
      const taskNodeId = taskContextToNodeId.get(contextId);
      if (taskNodeId) {
        return resolveAttribution([taskNodeId], 'direct');
      }

      const eventNodeId = eventContextToNodeId.get(contextId);
      if (eventNodeId) {
        return resolveAttribution([eventNodeId], 'direct');
      }
    }

    if (rootEventId && eventNodeIds.has(rootEventId)) {
      return resolveAttribution([rootEventId], 'direct');
    }

    return resolveAttribution([], 'unresolved');
  };

  const collectEffectEvidence = (evidence: ComputedStyleEvidence) => {
    const relatedComputedStyleEvidence = recentComputedEvidence.filter(
      (entry) =>
        entry.targetNodeId === evidence.targetNodeId &&
        (evidence.batchId && entry.batchId
          ? entry.batchId === evidence.batchId
          : sharesAttribution(entry, evidence))
    );
    const visibleComputedProperties = new Set(
      relatedComputedStyleEvidence.map((entry) => entry.property)
    );
    const targetNode = getNodeById(evidence.targetNodeId);
    const relatedStyleEvidence = recentStyleEvidence.filter(
      (entry) => entry.targetNodeId === evidence.targetNodeId && sharesAttribution(entry, evidence)
    );
    const relatedRuleEvidence = recentRuleEvidence.filter(
      (entry) =>
        sharesAttribution(entry, evidence) &&
        targetNode instanceof Element &&
        (() => {
          try {
            return targetNode.matches(entry.selectorText);
          } catch {
            return false;
          }
        })() &&
        (entry.property
          ? visibleComputedProperties.has(entry.property)
          : (() => {
              const declarationText = `${entry.oldValue ?? ''} ${entry.newValue ?? ''}`;
              const declarationNames = Array.from(
                declarationText.matchAll(/([a-z-]+)\s*:/gi),
                (match) => match[1].toLowerCase()
              );
              return declarationNames.some((property) => visibleComputedProperties.has(property));
            })())
    );

    return [
      ...relatedStyleEvidence.slice(-3),
      ...relatedRuleEvidence.slice(-3),
      ...relatedComputedStyleEvidence.slice(-3),
    ];
  };

  const scheduleEffectFlush =
    typeof queueMicrotask === 'function'
      ? queueMicrotask.bind(globalThis)
      : (callback: () => void) => Promise.resolve().then(callback);

  const flushEffectBatch = (batchId: string): void => {
    scheduledEffectBatchIds.delete(batchId);

    const pendingBatch = pendingEffectBatches.get(batchId);
    if (!pendingBatch || pendingBatch.activationToken !== activeActivationToken) {
      pendingEffectBatches.delete(batchId);
      computedNodeIdsByBatchId.delete(batchId);
      return;
    }

    const { attribution, evidence } = pendingBatch;
    const causeIds = computedNodeIdsByBatchId.get(batchId) ?? [];
    const effectNode = synthesizeVisibleEffect(collectEffectEvidence(evidence), {
      id: `effect-${++effectIndex}`,
      timestamp: evidence.timestamp,
      targetNodeId: evidence.targetNodeId,
      causeIds,
      attribution,
    });

    pendingEffectBatches.delete(batchId);
    computedNodeIdsByBatchId.delete(batchId);

    if (effectNode) {
      appendFlowNode(activeActivationToken, effectNode);
      latestEffectNodeIdByTarget.set(evidence.targetNodeId, effectNode.id);
    }
  };

  const appendFlowNode = (activationToken: string, node: Parameters<typeof flowGraph.appendNode>[0]): void => {
    flowGraph.appendNode(node);
    emitWindowUpdate(
      activationToken,
      [node],
      node.causeIds.map((causeId) => ({
        sourceId: causeId,
        targetId: node.id,
        kind: 'causal' as const,
      })),
      getDomTreeSnapshot() ?? undefined
    );
  };

  return {
    deactivate(): void {
      activeActivationToken = null;
    },

    recordEventEvidence(activationToken: string, evidence: EventEvidence): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }
      eventNodeIds.add(evidence.eventId);
      eventContextToNodeId.set(evidence.contextId, evidence.eventId);

      appendFlowNode(activationToken, {
        id: evidence.eventId,
        kind: 'event',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: [],
        attribution: 'direct',
        visibilityScore: 0,
        summary: `event:${evidence.eventType}`,
        evidence: [evidence],
      });
    },

    recordTaskEvidence(activationToken: string, evidence: TaskEvidence): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }
      const attribution = resolveCauseIds({
        preferredCauseIds: evidence.causeIds,
        rootEventId: evidence.rootEventId,
      });

      taskContextToNodeId.set(evidence.contextId, evidence.contextId);
      appendFlowNode(activationToken, {
        id: evidence.contextId,
        kind: 'task',
        timestamp: evidence.timestamp,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: 0,
        summary: `task:${evidence.taskKind}`,
        evidence: [evidence],
      });
    },

    recordDomChangeEvidence(activationToken: string, evidence: DomChangeEvidence): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }
      domChangeIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });

      appendFlowNode(activationToken, {
        id: `dom-change-${domChangeIndex}`,
        kind: 'dom-change',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: 1,
        summary: `dom-change:${evidence.mutationType}`,
        evidence: [evidence],
      });
    },

    recordStyleChangeEvidence(activationToken: string, evidence: InlineStyleEvidence): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }

      styleChangeIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });

      const nodeId = `style-change-${styleChangeIndex}`;
      appendFlowNode(activationToken, {
        id: nodeId,
        kind: 'style-change',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary: `style:${evidence.source}:${evidence.property}`,
        evidence: [evidence],
      });

      latestStyleNodeIdByTarget.set(evidence.targetNodeId, nodeId);
      pushRecentEvidence(recentStyleEvidence, evidence);
    },

    recordStylesheetRuleEvidence(activationToken: string, evidence: StylesheetRuleEvidence): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }

      styleChangeIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });

      appendFlowNode(activationToken, {
        id: `style-change-${styleChangeIndex}`,
        kind: 'style-change',
        timestamp: evidence.timestamp,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary: `rule:${evidence.source}:${evidence.selectorText}`,
        evidence: [evidence],
      });

      pushRecentEvidence(recentRuleEvidence, evidence);
    },

    recordComputedStyleEvidence(
      activationToken: string,
      evidence: ComputedStyleEvidence,
      options?: { finalizeBatch?: boolean }
    ): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }

      styleChangeIndex += 1;
      const preferredCauseId = latestStyleNodeIdByTarget.get(evidence.targetNodeId);
      const attribution = preferredCauseId
        ? resolveAttribution([preferredCauseId], 'direct')
        : resolveCauseIds({
            contextId: evidence.contextId,
            rootEventId: evidence.rootEventId,
          });
      const nodeId = `style-change-${styleChangeIndex}`;

      appendFlowNode(activationToken, {
        id: nodeId,
        kind: 'style-change',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary: `computed:${evidence.property}:${evidence.beforeValue}->${evidence.afterValue}`,
        evidence: [evidence],
      });

      if (evidence.batchId) {
        computedNodeIdsByBatchId.set(evidence.batchId, [
          ...(computedNodeIdsByBatchId.get(evidence.batchId) ?? []),
          nodeId,
        ]);
      }

      pushRecentEvidence(recentComputedEvidence, evidence);

      if (!options?.finalizeBatch) {
        return;
      }

      if (evidence.batchId) {
        pendingEffectBatches.set(evidence.batchId, {
          activationToken,
          attribution: attribution.attribution,
          evidence,
        });

        if (!scheduledEffectBatchIds.has(evidence.batchId)) {
          scheduledEffectBatchIds.add(evidence.batchId);
          // Flush once per computed batch so same-turn rule evidence can join the effect.
          scheduleEffectFlush(() => {
            flushEffectBatch(evidence.batchId!);
          });
        }

        return;
      }

      const effectNode = synthesizeVisibleEffect(collectEffectEvidence(evidence), {
        id: `effect-${++effectIndex}`,
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: [nodeId],
        attribution: attribution.attribution,
      });

      if (effectNode) {
        appendFlowNode(activeActivationToken, effectNode);
        latestEffectNodeIdByTarget.set(evidence.targetNodeId, effectNode.id);
      }
    },

    recordMotionEvidence(activationToken: string, evidence: MotionEvidence): void {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }

      motionIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });
      const preferredCauseId =
        latestEffectNodeIdByTarget.get(evidence.targetNodeId) ??
        latestStyleNodeIdByTarget.get(evidence.targetNodeId);

      appendFlowNode(activationToken, {
        id: `motion-${motionIndex}`,
        kind: 'motion',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: preferredCauseId ? [preferredCauseId] : attribution.causeIds,
        attribution: preferredCauseId ? 'direct' : attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary:
          evidence.motionType === 'transition'
            ? `transition:${(evidence.properties ?? []).join(',')}`
            : `animation:${evidence.animationName ?? 'animation'}`,
        evidence: [evidence],
      });
    },

    reset(activationToken: string): void {
      activeActivationToken = activationToken;
      domChangeIndex = 0;
      styleChangeIndex = 0;
      motionIndex = 0;
      effectIndex = 0;
      flowGraph = createFlowGraph();
      eventNodeIds = new Set<string>();
      eventContextToNodeId = new Map<string, string>();
      taskContextToNodeId = new Map<string, string>();
      latestStyleNodeIdByTarget = new Map<string, string>();
      latestEffectNodeIdByTarget = new Map<string, string>();
      computedNodeIdsByBatchId = new Map<string, string[]>();
      pendingEffectBatches = new Map();
      scheduledEffectBatchIds = new Set<string>();
      recentStyleEvidence = [];
      recentComputedEvidence = [];
      recentRuleEvidence = [];
    },

    snapshot(): FlowGraphSnapshot {
      return flowGraph.snapshot();
    },
  };
}

function createInstalledRecordingWindowRuntime(
  targetWindow: Window = window,
  {
    activationTokenAttribute = 'data-sharingan-activation-token',
    mainWorldMessageSource = 'sharingan:main-world',
    rootCaptureActivateEvent = 'sharingan:activate-root-capture',
  }: InstallRecorderRuntimeOptions = {},
  dependencies: ResolvedRecordingWindowRuntimeDependencies
): {
  activate: (root: Element, activationToken: string) => void;
  deactivate: () => void;
  dispose: () => void;
  getFlowSnapshot: () => FlowGraphSnapshot;
} {
  let activeActivationEpoch = 0;
  let contextIndex = 0;
  let rootEventIndex = 0;
  let activeActivationToken: string | null = null;
  const installedListenerTargets = new Set<Document | ShadowRoot>();
  let disposed = false;

  const getNextContextId = (): string => {
    contextIndex += 1;
    return `context-${contextIndex}`;
  };

  const getNextRootEventId = (): string => {
    rootEventIndex += 1;
    return `root-event-${rootEventIndex}`;
  };

  const schedulerHost = globalThis as typeof globalThis & {
    setTimeout: Window['setTimeout'];
    queueMicrotask?: Window['queueMicrotask'];
    requestAnimationFrame?: Window['requestAnimationFrame'];
  };
  const nativeSetTimeout = schedulerHost.setTimeout.bind(schedulerHost);
  const nativeMessagePort =
    typeof globalThis.MessagePort === 'function' ? globalThis.MessagePort : null;
  const nativeCssStyleDeclaration =
    typeof globalThis.CSSStyleDeclaration === 'function' ? globalThis.CSSStyleDeclaration : null;
  const nativeCssStyleSheet =
    typeof globalThis.CSSStyleSheet === 'function'
      ? globalThis.CSSStyleSheet
      : document.defaultView?.CSSStyleSheet ?? null;
  const nativeElement = typeof globalThis.Element === 'function' ? globalThis.Element : null;
  const nativeDomTokenList =
    typeof globalThis.DOMTokenList === 'function' ? globalThis.DOMTokenList : null;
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

  const emitter = dependencies.createEmitter(targetWindow, mainWorldMessageSource);
  const nodeRegistry = dependencies.createNodeRegistry();
  const flowRuntime = createRecorderFlowRuntime({
    emitWindowUpdate: emitter.emitWindowUpdate,
    getDomTreeSnapshot: nodeRegistry.snapshotDomTree,
    getNodeById: nodeRegistry.getNode,
  });

  const observedScope = dependencies.createObservedScope(nodeRegistry);
  const runtimeContextTracker = dependencies.createRuntimeContextTracker({
    emitContexts: emitter.emitContexts,
    getCurrentActivationEpoch: () => activeActivationEpoch,
    isActivationActive: (activationToken, activationEpoch) =>
      activeActivationToken === activationToken && activeActivationEpoch === activationEpoch,
    queueMicrotask: nativeQueueMicrotask,
    setTimeout: nativeSetTimeout,
  });
  const inlineStyleProbe = dependencies.createInlineStyleProbe({
    runtime: flowRuntime,
  });
  const stylesheetRuleProbe = dependencies.createStylesheetRuleProbe({
    runtime: flowRuntime,
  });
  const computedStyleProbe = dependencies.createComputedStyleProbe({
    runtime: flowRuntime,
  });
  const motionProbe = dependencies.createMotionProbe({
    getActiveActivationToken: () => activeActivationToken,
    nodeRegistry,
    observedScope,
    runtime: flowRuntime,
    runtimeContextTracker,
    targetWindow,
  });
  const eventProbe = dependencies.createEventProbe(
    {
      emitter,
      getActiveActivationToken: () => activeActivationToken,
      getNextContextId,
      getNextRootEventId,
      nodeRegistry,
      rootEventTypes: [
        'click',
        'input',
        'change',
        'keydown',
        'keyup',
        'submit',
        'focusin',
        'focusout',
      ],
      runtime: flowRuntime,
      runtimeContextTracker,
    },
    {
      createEventWiring: dependencies.createEventWiring,
    }
  );
  const schedulerTarget =
    typeof targetWindow.setTimeout === 'function' &&
    typeof targetWindow.queueMicrotask === 'function'
      ? (targetWindow as SchedulerTarget)
      : (schedulerHost as SchedulerTarget);
  const asyncProbe = dependencies.createAsyncProbe(
    {
      getNextContextId,
      nativeMessagePort,
      nativePromiseCatch,
      nativePromiseFinally,
      nativePromiseThen,
      nativeQueueMicrotask,
      nativeRequestAnimationFrame,
      nativeSetTimeout,
      runtime: flowRuntime,
      schedulerTarget,
    },
    {
      installSchedulerInstrumentation: dependencies.installSchedulerInstrumentation,
    }
  );
  const mutationProbe = dependencies.createMutationProbe(
    {
      activationTokenAttribute,
      emitter,
      getActiveActivationToken: () => activeActivationToken,
      nativeCssStyleDeclaration,
      nativeCssStyleSheet,
      nativeDomTokenList,
      nativeElement,
      nodeRegistry,
      onComputedStyleDiffs: computedStyleProbe.handleComputedStyleDiffs,
      onStyleChanges: inlineStyleProbe.handleStyleChanges,
      onStylesheetRuleChanges: stylesheetRuleProbe.handleStylesheetRuleChanges,
      observedScope,
      runtime: flowRuntime,
      runtimeContextTracker,
      targetWindow,
    },
    {
      createDomInstrumentation: dependencies.createDomInstrumentation,
    }
  );

  asyncProbe.install({
    emitter,
    runtimeContextTracker,
  });
  mutationProbe.install();
  mutationProbe.hydrateDetachedStylesheets();

  const activate = (activatedRoot: Element, activationToken: string): void => {
    if (disposed) {
      return;
    }

    mutationProbe.hydrateDetachedStylesheets();

    activeActivationEpoch += 1;
    activeActivationToken = activationToken;
    runtimeContextTracker.reset();
    flowRuntime.reset(activationToken);
    const observedRoots = nodeRegistry.activate(activatedRoot);
    const shadowRoots = nodeRegistry.getObservedShadowRoots();
    const nextShadowRoots = new Set(shadowRoots);

    Array.from(installedListenerTargets).forEach((target) => {
      if (target instanceof ShadowRoot && !nextShadowRoots.has(target)) {
        eventProbe.uninstallRootEventListeners(target);
        motionProbe.uninstallRootListeners(target);
        installedListenerTargets.delete(target);
      }
    });

    shadowRoots.forEach((shadowRoot) => {
      if (!installedListenerTargets.has(shadowRoot)) {
        eventProbe.installRootEventListeners(shadowRoot);
        motionProbe.installRootListeners(shadowRoot);
        installedListenerTargets.add(shadowRoot);
      }
    });

    mutationProbe.installMutationObserver(activatedRoot, shadowRoots);

    if (!installedListenerTargets.has(targetWindow.document)) {
      eventProbe.installRootEventListeners(targetWindow.document);
      motionProbe.installRootListeners(targetWindow.document);
      installedListenerTargets.add(targetWindow.document);
    }

    emitter.emitReady(activationToken);
    emitter.emitObservedRoots(activationToken, observedRoots);
  };

  const handleRootCaptureActivate = (event: Event): void => {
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

    activate(activatedRoot, activationToken);
  };

  targetWindow.document.addEventListener(rootCaptureActivateEvent, handleRootCaptureActivate, true);

  const deactivate = (): void => {
    activeActivationToken = null;
    flowRuntime.deactivate();
    mutationProbe.stopMutationObserver();
  };

  const dispose = (): void => {
    if (disposed) {
      return;
    }

    deactivate();
    disposed = true;
    asyncProbe.uninstall();
    mutationProbe.uninstall();
    installedListenerTargets.forEach((target) => {
      eventProbe.uninstallRootEventListeners(target);
      motionProbe.uninstallRootListeners(target);
    });
    installedListenerTargets.clear();
    targetWindow.document.removeEventListener(
      rootCaptureActivateEvent,
      handleRootCaptureActivate,
      true
    );
  };

  return {
    activate,
    deactivate,
    dispose,
    getFlowSnapshot: () => flowRuntime.snapshot(),
  };
}

export function createRecordingWindowRuntime(
  targetWindow: Window = window,
  {
    activationTokenAttribute = 'data-sharingan-activation-token',
    mainWorldMessageSource = 'sharingan:main-world',
    rootCaptureActivateEvent = 'sharingan:activate-root-capture',
  }: InstallRecorderRuntimeOptions = {},
  {
    createAsyncProbe: createAsyncProbeImpl = createAsyncProbe,
    createComputedStyleProbe: createComputedStyleProbeImpl = createComputedStyleProbe,
    createDomInstrumentation: createDomInstrumentationImpl = createDomInstrumentation,
    createEmitter: createEmitterImpl = createRecorderEmitter,
    createEventProbe: createEventProbeImpl = createEventProbe,
    createEventWiring: createEventWiringImpl = createEventWiring,
    createInlineStyleProbe: createInlineStyleProbeImpl = createInlineStyleProbe,
    createMotionProbe: createMotionProbeImpl = createMotionProbe,
    createMutationProbe: createMutationProbeImpl = createMutationProbe,
    createNodeRegistry: createNodeRegistryImpl = createNodeRegistry,
    createObservedScope: createObservedScopeImpl = createObservedScope,
    createRuntimeContextTracker: createRuntimeContextTrackerImpl = createRuntimeContextTracker,
    createStylesheetRuleProbe: createStylesheetRuleProbeImpl = createStylesheetRuleProbe,
    installSchedulerInstrumentation: installSchedulerInstrumentationImpl =
      installSchedulerInstrumentation,
  }: RecordingWindowRuntimeDependencies = {}
): RecordingWindowRuntime {
  const recorderWindow = targetWindow as Window & {
    __SHARINGAN_MAIN_WORLD_RECORDER__?: {
      document?: Document;
      getFlowSnapshot?: () => FlowGraphSnapshot;
      installed: boolean;
      runtime?: RecordingWindowRuntime;
    };
  };
  let installedRuntime:
    | {
        activate: (root: Element, activationToken: string) => void;
        deactivate: () => void;
        dispose: () => void;
        getFlowSnapshot: () => FlowGraphSnapshot;
      }
    | null = null;

  const runtime: RecordingWindowRuntime = {
    install(): void {
      if (installedRuntime) {
        return;
      }

      installedRuntime = createInstalledRecordingWindowRuntime(
        targetWindow,
        {
          activationTokenAttribute,
          mainWorldMessageSource,
          rootCaptureActivateEvent,
        },
        {
          createAsyncProbe: createAsyncProbeImpl,
          createComputedStyleProbe: createComputedStyleProbeImpl,
          createDomInstrumentation: createDomInstrumentationImpl,
          createEmitter: createEmitterImpl,
          createEventProbe: createEventProbeImpl,
          createEventWiring: createEventWiringImpl,
          createInlineStyleProbe: createInlineStyleProbeImpl,
          createMotionProbe: createMotionProbeImpl,
          createMutationProbe: createMutationProbeImpl,
          createNodeRegistry: createNodeRegistryImpl,
          createObservedScope: createObservedScopeImpl,
          createRuntimeContextTracker: createRuntimeContextTrackerImpl,
          createStylesheetRuleProbe: createStylesheetRuleProbeImpl,
          installSchedulerInstrumentation: installSchedulerInstrumentationImpl,
        }
      );

      recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__ = {
        installed: true,
        document: targetWindow.document,
        runtime,
        getFlowSnapshot: installedRuntime.getFlowSnapshot,
      };
    },

    activate(root: Element, activationToken: string): void {
      runtime.install();
      installedRuntime?.activate(root, activationToken);
    },

    deactivate(): void {
      installedRuntime?.deactivate();
    },

    dispose(): void {
      installedRuntime?.dispose();
      installedRuntime = null;
      if (recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__?.runtime === runtime) {
        delete recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__;
      }
    },
  };

  return runtime;
}

export function installMainWorldRecorderRuntime(
  targetWindow: Window = window,
  options: InstallRecorderRuntimeOptions = {}
): void {
  createRecordingWindowRuntime(targetWindow, options).install();
}
