import type { NodeRegistry } from './node-registry';

export interface ObservedScope {
  collectObservedElements(): Element[];
  findClassListTarget(tokenList: DOMTokenList): Element | null;
  findStyleDeclarationTarget(declaration: CSSStyleDeclaration): Element | null;
  isNodeInObservedScope(node: Node): boolean;
}

export function createObservedScope(nodeRegistry: NodeRegistry): ObservedScope {
  const collectObservedElements = (): Element[] => {
    const activeRoot = nodeRegistry.getActiveRoot();
    if (!activeRoot) {
      return [];
    }

    const observedShadowRoots = nodeRegistry.getObservedShadowRoots();
    const elements: Element[] = [];
    const queue: Array<Element | ShadowRoot> = [activeRoot, ...observedShadowRoots];

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) {
        continue;
      }

      if (current instanceof Element) {
        elements.push(current);
      }

      Array.from(current.children).forEach((child) => {
        queue.push(child);
        if (child.shadowRoot && observedShadowRoots.includes(child.shadowRoot)) {
          queue.push(child.shadowRoot);
        }
      });
    }

    return elements;
  };

  return {
    collectObservedElements,

    findClassListTarget(tokenList): Element | null {
      const candidates = collectObservedElements();

      for (const element of candidates) {
        if (element.classList === tokenList) {
          return element;
        }
      }

      return null;
    },

    findStyleDeclarationTarget(declaration): Element | null {
      const candidates = collectObservedElements();

      for (const element of candidates) {
        const styleOwner = element as Element & { style?: CSSStyleDeclaration };
        if (styleOwner.style === declaration) {
          return element;
        }
      }

      return null;
    },

    isNodeInObservedScope(node): boolean {
      const activeRoot = nodeRegistry.getActiveRoot();
      if (!activeRoot) {
        return false;
      }

      const observedShadowRoots = nodeRegistry.getObservedShadowRoots();
      if (node instanceof ShadowRoot) {
        return observedShadowRoots.includes(node);
      }

      if (activeRoot.contains(node)) {
        return true;
      }

      const root = node.getRootNode();
      return root instanceof ShadowRoot && observedShadowRoots.includes(root);
    },
  };
}

export const OBSERVED_SCOPE_RUNTIME_SOURCE = createObservedScope.toString();
