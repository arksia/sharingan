import { describe, expect, it } from 'vitest';
import { createFlowGraph, type RuntimeFlowNode } from './flow-graph';

function createNode(
  overrides: Partial<RuntimeFlowNode> & Pick<RuntimeFlowNode, 'id' | 'kind' | 'timestamp' | 'summary'>
): RuntimeFlowNode {
  return {
    id: overrides.id,
    kind: overrides.kind,
    timestamp: overrides.timestamp,
    summary: overrides.summary,
    causeIds: overrides.causeIds ?? [],
    attribution: overrides.attribution ?? 'direct',
    visibilityScore: overrides.visibilityScore ?? 0,
    evidence: overrides.evidence ?? [],
    targetNodeId: overrides.targetNodeId,
  };
}

describe('createFlowGraph', () => {
  it('links a style change node to its event cause', () => {
    const graph = createFlowGraph();

    graph.appendNode(
      createNode({
        id: 'event-1',
        kind: 'event',
        timestamp: 100,
        summary: 'click button#open',
      })
    );
    graph.appendNode(
      createNode({
        id: 'style-1',
        kind: 'style-change',
        timestamp: 101,
        summary: 'opacity changed',
        causeIds: ['event-1'],
        visibilityScore: 1,
      })
    );

    expect(graph.getOutgoing('event-1')).toEqual(['style-1']);
    expect(graph.snapshot().edges).toEqual([
      {
        sourceId: 'event-1',
        targetId: 'style-1',
        kind: 'causal',
      },
    ]);
  });
});
