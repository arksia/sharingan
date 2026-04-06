import type { FlowEdge, FlowNode } from '@/shared/types';

export type RuntimeNodeAttribution = 'direct' | 'inferred' | 'unresolved';

export interface RuntimeFlowNode extends FlowNode {
  causeIds: string[];
  attribution: RuntimeNodeAttribution;
  visibilityScore: number;
  summary: string;
  evidence: unknown[];
}

export interface RuntimeFlowEdge extends FlowEdge {
  kind: 'causal';
}

export interface FlowGraphSnapshot {
  nodes: RuntimeFlowNode[];
  edges: RuntimeFlowEdge[];
}

export interface FlowGraph {
  appendNode(node: RuntimeFlowNode): void;
  appendEdge(edge: RuntimeFlowEdge): void;
  getNode(nodeId: string): RuntimeFlowNode | undefined;
  getOutgoing(nodeId: string): string[];
  getIncoming(nodeId: string): string[];
  snapshot(): FlowGraphSnapshot;
}

export function createFlowGraph(): FlowGraph {
  const nodes = new Map<string, RuntimeFlowNode>();
  const edges: RuntimeFlowEdge[] = [];
  const edgeKeys = new Set<string>();
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  const link = (sourceId: string, targetId: string): void => {
    const edgeKey = `${sourceId}->${targetId}`;
    if (edgeKeys.has(edgeKey)) {
      return;
    }

    edgeKeys.add(edgeKey);
    edges.push({
      sourceId,
      targetId,
      kind: 'causal',
    });

    if (!outgoing.has(sourceId)) {
      outgoing.set(sourceId, new Set());
    }
    outgoing.get(sourceId)!.add(targetId);

    if (!incoming.has(targetId)) {
      incoming.set(targetId, new Set());
    }
    incoming.get(targetId)!.add(sourceId);
  };

  return {
    appendNode(node): void {
      nodes.set(node.id, node);
      node.causeIds.forEach((causeId) => {
        link(causeId, node.id);
      });
    },

    appendEdge(edge): void {
      link(edge.sourceId, edge.targetId);
    },

    getNode(nodeId): RuntimeFlowNode | undefined {
      return nodes.get(nodeId);
    },

    getOutgoing(nodeId): string[] {
      return Array.from(outgoing.get(nodeId) ?? []);
    },

    getIncoming(nodeId): string[] {
      return Array.from(incoming.get(nodeId) ?? []);
    },

    snapshot(): FlowGraphSnapshot {
      return {
        nodes: Array.from(nodes.values()),
        edges: edges.slice(),
      };
    },
  };
}

export const FLOW_GRAPH_RUNTIME_SOURCE = createFlowGraph.toString();
