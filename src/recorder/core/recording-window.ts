import {
  resolveAttribution,
  ATTRIBUTION_ENGINE_RUNTIME_SOURCE,
} from './attribution-engine';
import {
  createDomInstrumentation,
  DOM_INSTRUMENTATION_RUNTIME_SOURCE,
} from './dom-instrumentation';
import {
  createRecorderEmitter,
  RECORDER_EMITTER_RUNTIME_SOURCE,
} from './emitter';
import {
  createEventWiring,
  EVENT_WIRING_RUNTIME_SOURCE,
} from './event-wiring';
import {
  createNodeRegistry,
  NODE_REGISTRY_RUNTIME_SOURCE,
} from './node-registry';
import {
  createObservedScope,
  OBSERVED_SCOPE_RUNTIME_SOURCE,
} from './observed-scope';
import {
  createRuntimeContextTracker,
  RUNTIME_CONTEXT_RUNTIME_SOURCE,
} from './runtime-context';
import {
  installSchedulerInstrumentation,
  SCHEDULER_INSTRUMENTATION_RUNTIME_SOURCE,
  type SchedulerTarget,
} from './scheduler-instrumentation';
import {
  createFlowGraph,
  FLOW_GRAPH_RUNTIME_SOURCE,
  type FlowGraphSnapshot,
} from './flow-graph';
import type { FlowEdge, FlowNode } from '@/shared/types';
import {
  getEvidenceVisibilityScore,
  synthesizeVisibleEffect,
  VISIBILITY_ENGINE_RUNTIME_SOURCE,
} from './visibility-engine';
import {
  createAsyncProbe,
  ASYNC_PROBE_RUNTIME_SOURCE,
  type AsyncProbeRuntime,
  type TaskEvidence,
} from '../probes/async-probe';
import {
  createEventProbe,
  EVENT_PROBE_RUNTIME_SOURCE,
  type EventEvidence,
  type EventProbeRuntime,
} from '../probes/event-probe';
import {
  createMutationProbe,
  MUTATION_PROBE_RUNTIME_SOURCE,
  type DomChangeEvidence,
  type MutationProbeRuntime,
} from '../probes/mutation-probe';
import {
  createInlineStyleProbe,
  INLINE_STYLE_PROBE_RUNTIME_SOURCE,
  type InlineStyleEvidence,
  type InlineStyleProbeRuntime,
} from '../probes/inline-style-probe';
import {
  createStylesheetRuleProbe,
  STYLESHEET_RULE_PROBE_RUNTIME_SOURCE,
  type StylesheetRuleEvidence,
  type StylesheetRuleProbeRuntime,
} from '../probes/stylesheet-rule-probe';
import {
  createComputedStyleProbe,
  COMPUTED_STYLE_PROBE_RUNTIME_SOURCE,
  type ComputedStyleEvidence,
  type ComputedStyleProbeRuntime,
} from '../probes/computed-style-probe';
import {
  createMotionProbe,
  MOTION_PROBE_RUNTIME_SOURCE,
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
  reset(activationToken: string): void;
  snapshot(): FlowGraphSnapshot;
}

function createRecorderFlowRuntime({
  emitWindowUpdate,
  getNodeById,
}: {
  emitWindowUpdate: (activationToken: string, nodes: FlowNode[], edges: FlowEdge[]) => void;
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
      }))
    );
  };

  return {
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
const RECORDER_FLOW_RUNTIME_SOURCE = `
function createRecorderFlowRuntime({ emitWindowUpdate, getNodeById }) {
  let activeActivationToken = null;
  let domChangeIndex = 0;
  let styleChangeIndex = 0;
  let motionIndex = 0;
  let effectIndex = 0;
  let flowGraph = createFlowGraph();
  let eventNodeIds = new Set();
  let eventContextToNodeId = new Map();
  let taskContextToNodeId = new Map();
  let latestStyleNodeIdByTarget = new Map();
  let latestEffectNodeIdByTarget = new Map();
  let computedNodeIdsByBatchId = new Map();
  let pendingEffectBatches = new Map();
  let scheduledEffectBatchIds = new Set();
  let recentStyleEvidence = [];
  let recentComputedEvidence = [];
  let recentRuleEvidence = [];

  const pushRecentEvidence = (bucket, evidence) => {
    bucket.push(evidence);
    if (bucket.length > 20) {
      bucket.splice(0, bucket.length - 20);
    }
  };

  const sharesAttribution = (left, right) => {
    if (left.contextId && right.contextId) {
      return left.contextId === right.contextId;
    }

    return Boolean(left.rootEventId && right.rootEventId && left.rootEventId === right.rootEventId);
  };

  const resolveCauseIds = ({ contextId, preferredCauseIds = [], rootEventId }) => {
    const preferredNodeIds = preferredCauseIds
      .map((causeId) => taskContextToNodeId.get(causeId) ?? eventContextToNodeId.get(causeId) ?? null)
      .filter((causeId) => causeId !== null);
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

  const collectEffectEvidence = (evidence) => {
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
              const declarationText = \`\${entry.oldValue ?? ''} \${entry.newValue ?? ''}\`;
              const declarationNames = Array.from(
                declarationText.matchAll(/([a-z-]+)\\s*:/gi),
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
      : (callback) => Promise.resolve().then(callback);

  const flushEffectBatch = (batchId) => {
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
      id: \`effect-\${++effectIndex}\`,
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

  const appendFlowNode = (activationToken, node) => {
    flowGraph.appendNode(node);
    emitWindowUpdate(
      activationToken,
      [node],
      node.causeIds.map((causeId) => ({
        sourceId: causeId,
        targetId: node.id,
        kind: 'causal',
      }))
    );
  };

  return {
    recordEventEvidence(activationToken, evidence) {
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
        summary: \`event:\${evidence.eventType}\`,
        evidence: [evidence],
      });
    },

    recordTaskEvidence(activationToken, evidence) {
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
        summary: \`task:\${evidence.taskKind}\`,
        evidence: [evidence],
      });
    },

    recordDomChangeEvidence(activationToken, evidence) {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }
      domChangeIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });

      appendFlowNode(activationToken, {
        id: \`dom-change-\${domChangeIndex}\`,
        kind: 'dom-change',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: 1,
        summary: \`dom-change:\${evidence.mutationType}\`,
        evidence: [evidence],
      });
    },

    recordStyleChangeEvidence(activationToken, evidence) {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }

      styleChangeIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });

      const nodeId = \`style-change-\${styleChangeIndex}\`;
      appendFlowNode(activationToken, {
        id: nodeId,
        kind: 'style-change',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary: \`style:\${evidence.source}:\${evidence.property}\`,
        evidence: [evidence],
      });

      latestStyleNodeIdByTarget.set(evidence.targetNodeId, nodeId);
      pushRecentEvidence(recentStyleEvidence, evidence);
    },

    recordStylesheetRuleEvidence(activationToken, evidence) {
      if (!activeActivationToken || activationToken !== activeActivationToken) {
        return;
      }

      styleChangeIndex += 1;
      const attribution = resolveCauseIds({
        contextId: evidence.contextId,
        rootEventId: evidence.rootEventId,
      });

      appendFlowNode(activationToken, {
        id: \`style-change-\${styleChangeIndex}\`,
        kind: 'style-change',
        timestamp: evidence.timestamp,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary: \`rule:\${evidence.source}:\${evidence.selectorText}\`,
        evidence: [evidence],
      });

      pushRecentEvidence(recentRuleEvidence, evidence);
    },

    recordComputedStyleEvidence(activationToken, evidence, options = {}) {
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
      const nodeId = \`style-change-\${styleChangeIndex}\`;

      appendFlowNode(activationToken, {
        id: nodeId,
        kind: 'style-change',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: attribution.causeIds,
        attribution: attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary: \`computed:\${evidence.property}:\${evidence.beforeValue}->\${evidence.afterValue}\`,
        evidence: [evidence],
      });

      if (evidence.batchId) {
        computedNodeIdsByBatchId.set(evidence.batchId, [
          ...(computedNodeIdsByBatchId.get(evidence.batchId) ?? []),
          nodeId,
        ]);
      }

      pushRecentEvidence(recentComputedEvidence, evidence);

      if (!options.finalizeBatch) {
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
          scheduleEffectFlush(() => {
            flushEffectBatch(evidence.batchId);
          });
        }

        return;
      }

      const effectNode = synthesizeVisibleEffect(collectEffectEvidence(evidence), {
        id: \`effect-\${++effectIndex}\`,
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

    recordMotionEvidence(activationToken, evidence) {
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
        id: \`motion-\${motionIndex}\`,
        kind: 'motion',
        timestamp: evidence.timestamp,
        targetNodeId: evidence.targetNodeId,
        causeIds: preferredCauseId ? [preferredCauseId] : attribution.causeIds,
        attribution: preferredCauseId ? 'direct' : attribution.attribution,
        visibilityScore: getEvidenceVisibilityScore(evidence, attribution.attribution),
        summary:
          evidence.motionType === 'transition'
            ? \`transition:\${(evidence.properties ?? []).join(',')}\`
            : \`animation:\${evidence.animationName ?? 'animation'}\`,
        evidence: [evidence],
      });
    },

    reset(activationToken) {
      activeActivationToken = activationToken;
      domChangeIndex = 0;
      styleChangeIndex = 0;
      motionIndex = 0;
      effectIndex = 0;
      flowGraph = createFlowGraph();
      eventNodeIds = new Set();
      eventContextToNodeId = new Map();
      taskContextToNodeId = new Map();
      latestStyleNodeIdByTarget = new Map();
      latestEffectNodeIdByTarget = new Map();
      computedNodeIdsByBatchId = new Map();
      pendingEffectBatches = new Map();
      scheduledEffectBatchIds = new Set();
      recentStyleEvidence = [];
      recentComputedEvidence = [];
      recentRuleEvidence = [];
    },

    snapshot() {
      return flowGraph.snapshot();
    },
  };
}
`;

function installRecordingWindowRuntime(
  targetWindow: Window = window,
  {
    activationTokenAttribute = 'data-sharingan-activation-token',
    mainWorldMessageSource = 'sharingan:main-world',
    rootCaptureActivateEvent = 'sharingan:activate-root-capture',
  }: InstallRecorderRuntimeOptions = {},
  dependencies: ResolvedRecordingWindowRuntimeDependencies
): void {
  let contextIndex = 0;
  let rootEventIndex = 0;
  let activeActivationToken: string | null = null;
  let rootEventListenersInstalled = false;
  const installedShadowRootListeners = new WeakSet<ShadowRoot>();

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

  const recorderWindow = targetWindow as Window & {
    __SHARINGAN_MAIN_WORLD_RECORDER__?: {
      document?: Document;
      getFlowSnapshot?: () => FlowGraphSnapshot;
      installed: boolean;
    };
  };
  const existingRecorder = recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__;
  if (existingRecorder?.installed && existingRecorder.document === targetWindow.document) {
    return;
  }

  const emitter = dependencies.createEmitter(targetWindow, mainWorldMessageSource);
  const nodeRegistry = dependencies.createNodeRegistry();
  const flowRuntime = createRecorderFlowRuntime({
    emitWindowUpdate: emitter.emitWindowUpdate,
    getNodeById: nodeRegistry.getNode,
  });
  recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__ = {
    installed: true,
    document: targetWindow.document,
    getFlowSnapshot: () => flowRuntime.snapshot(),
  };

  const observedScope = dependencies.createObservedScope(nodeRegistry);
  const runtimeContextTracker = dependencies.createRuntimeContextTracker({
    emitContexts: emitter.emitContexts,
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

  targetWindow.document.addEventListener(
    rootCaptureActivateEvent,
    (event) => {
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

      mutationProbe.hydrateDetachedStylesheets();

      activeActivationToken = activationToken;
      runtimeContextTracker.reset();
      flowRuntime.reset(activationToken);
      const observedRoots = nodeRegistry.activate(activatedRoot);
      const shadowRoots = nodeRegistry.getObservedShadowRoots();

      shadowRoots.forEach((shadowRoot) => {
        if (!installedShadowRootListeners.has(shadowRoot)) {
          eventProbe.installRootEventListeners(shadowRoot);
          motionProbe.installRootListeners(shadowRoot);
          installedShadowRootListeners.add(shadowRoot);
        }
      });

      mutationProbe.installMutationObserver(activatedRoot, shadowRoots);

      if (!rootEventListenersInstalled) {
        eventProbe.installRootEventListeners(targetWindow.document);
        motionProbe.installRootListeners(targetWindow.document);
        rootEventListenersInstalled = true;
      }

      emitter.emitReady(activationToken);
      emitter.emitObservedRoots(activationToken, observedRoots);
    },
    true
  );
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
  return {
    install(): void {
      installRecordingWindowRuntime(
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
    },
  };
}

export function installMainWorldRecorderRuntime(
  targetWindow: Window = window,
  options: InstallRecorderRuntimeOptions = {}
): void {
  createRecordingWindowRuntime(targetWindow, options).install();
}

const INSTALL_RECORDING_WINDOW_RUNTIME_SOURCE = installRecordingWindowRuntime.toString();

const CREATE_STANDALONE_RECORDING_WINDOW_RUNTIME_SOURCE = `
function createStandaloneRecordingWindowRuntime(targetWindow = window, options = {}) {
  return {
    install() {
      installRecordingWindowRuntime(targetWindow, options, {
        createAsyncProbe,
        createComputedStyleProbe,
        createDomInstrumentation,
        createEmitter: createRecorderEmitter,
        createEventProbe,
        createEventWiring,
        createInlineStyleProbe,
        createMotionProbe,
        createMutationProbe,
        createNodeRegistry,
        createObservedScope,
        createRuntimeContextTracker,
        createStylesheetRuleProbe,
        installSchedulerInstrumentation,
      });
    },
  };
}
`;

const INSTALL_STANDALONE_MAIN_WORLD_RECORDER_RUNTIME_SOURCE = `
function installStandaloneMainWorldRecorderRuntime(targetWindow = window, options = {}) {
  createStandaloneRecordingWindowRuntime(targetWindow, options).install();
}
`;

export const MAIN_WORLD_RECORDER_RUNTIME_SOURCE = [
  ATTRIBUTION_ENGINE_RUNTIME_SOURCE,
  FLOW_GRAPH_RUNTIME_SOURCE,
  VISIBILITY_ENGINE_RUNTIME_SOURCE,
  RECORDER_EMITTER_RUNTIME_SOURCE,
  NODE_REGISTRY_RUNTIME_SOURCE,
  OBSERVED_SCOPE_RUNTIME_SOURCE,
  RUNTIME_CONTEXT_RUNTIME_SOURCE,
  EVENT_WIRING_RUNTIME_SOURCE,
  SCHEDULER_INSTRUMENTATION_RUNTIME_SOURCE,
  DOM_INSTRUMENTATION_RUNTIME_SOURCE,
  EVENT_PROBE_RUNTIME_SOURCE,
  ASYNC_PROBE_RUNTIME_SOURCE,
  INLINE_STYLE_PROBE_RUNTIME_SOURCE,
  STYLESHEET_RULE_PROBE_RUNTIME_SOURCE,
  COMPUTED_STYLE_PROBE_RUNTIME_SOURCE,
  MOTION_PROBE_RUNTIME_SOURCE,
  MUTATION_PROBE_RUNTIME_SOURCE,
  RECORDER_FLOW_RUNTIME_SOURCE,
  INSTALL_RECORDING_WINDOW_RUNTIME_SOURCE,
  CREATE_STANDALONE_RECORDING_WINDOW_RUNTIME_SOURCE,
  INSTALL_STANDALONE_MAIN_WORLD_RECORDER_RUNTIME_SOURCE,
  'return installStandaloneMainWorldRecorderRuntime;',
].join('\n');
