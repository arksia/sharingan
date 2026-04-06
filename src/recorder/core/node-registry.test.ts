// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { createNodeRegistry } from './node-registry';

describe('createNodeRegistry', () => {
  it('keeps stable node ids for activated roots and shadow hosts', () => {
    const registry = createNodeRegistry();
    const root = document.createElement('section');
    root.id = 'selected-root';
    const host = document.createElement('card-panel');
    host.id = 'host';
    host.attachShadow({ mode: 'open' }).innerHTML = '<button>Shadow</button>';
    root.appendChild(host);

    const observedRoots = registry.activate(root);
    const selectedRootEntry = observedRoots.find((entry) => entry.kind === 'selected-root');
    const shadowRootEntry = observedRoots.find((entry) => entry.kind === 'shadow-root');

    expect(selectedRootEntry?.rootNodeKey).toBe(registry.getNodeId(root));
    expect(shadowRootEntry?.hostNodeKey).toBe(registry.getNodeId(host));
  });
});
