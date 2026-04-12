import type { DomNodeSnapshot, ObservedRootDraft } from '@/shared/types';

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

function collectOpenShadowRoots(root: Element): ShadowRoot[] {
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
}

export function formatElementLabel(element: Element): string {
  let label = element.tagName.toLowerCase();
  if (element.id) {
    label += `#${element.id}`;
  }

  return label;
}

export function formatNodeLabel(node: Node): string {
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
    const current = queue.shift();
    if (!current) {
      continue;
    }

    if (current.shadowRoot) {
      shadowRootIndex += 1;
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

export interface NodeRegistry {
  activate(root: Element): ObservedRootDraft[];
  getActiveRoot(): Element | null;
  getNode(nodeId: string): Node | null;
  getNodeId(node: Node): string;
  getObservedShadowRoots(): ShadowRoot[];
  formatNodeLabel(node: Node): string;
  snapshotDomTree(): DomNodeSnapshot | null;
}

export function createNodeRegistry(): NodeRegistry {
  const nodeIds = new WeakMap<Node, string>();
  const nodesById = new Map<string, Node>();
  const observedShadowRoots = new Set<ShadowRoot>();
  let nodeIdIndex = 0;
  let activeRoot: Element | null = null;

  const getNodeId = (node: Node): string => {
    const existing = nodeIds.get(node);
    if (existing) {
      return existing;
    }

    nodeIdIndex += 1;
    const next = `node-${nodeIdIndex}`;
    nodeIds.set(node, next);
    nodesById.set(next, node);
    return next;
  };

  const snapshotNode = (node: Element | ShadowRoot): DomNodeSnapshot => {
    const children: DomNodeSnapshot[] = [];

    Array.from(node.children).forEach((child) => {
      children.push(snapshotNode(child));

      if (child.shadowRoot && observedShadowRoots.has(child.shadowRoot)) {
        children.push(snapshotNode(child.shadowRoot));
      }
    });

    return {
      nodeId: getNodeId(node),
      label: formatNodeLabel(node),
      markers: [],
      children,
    };
  };

  return {
    activate(root): ObservedRootDraft[] {
      activeRoot = root;
      observedShadowRoots.clear();
      getNodeId(root);

      const shadowRoots = collectOpenShadowRoots(root);
      shadowRoots.forEach((shadowRoot) => {
        observedShadowRoots.add(shadowRoot);
        getNodeId(shadowRoot);
        getNodeId(shadowRoot.host);
      });

      const observedRoots: ObservedRootDraft[] = [
        {
          kind: 'selected-root',
          label: formatElementLabel(root),
          nodeCount: countNodes(root),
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
            nodeCount: countNodes(current.shadowRoot),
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
    },

    getActiveRoot(): Element | null {
      return activeRoot;
    },

    getNode(nodeId): Node | null {
      return nodesById.get(nodeId) ?? null;
    },

    getNodeId,

    getObservedShadowRoots(): ShadowRoot[] {
      return Array.from(observedShadowRoots);
    },

    formatNodeLabel,

    snapshotDomTree(): DomNodeSnapshot | null {
      if (!activeRoot) {
        return null;
      }

      return snapshotNode(activeRoot);
    },
  };
}
