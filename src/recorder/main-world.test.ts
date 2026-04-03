// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import {
  MAIN_WORLD_MESSAGE_SOURCE,
  ROOT_CAPTURE_ACTIVATE_EVENT,
  collectObservedRoots,
  installMainWorldRecorder,
} from './main-world';

describe('collectObservedRoots', () => {
  it('includes the selected root and only nested open shadow roots', () => {
    const selectedRoot = document.createElement('section');
    selectedRoot.id = 'selected-root';

    const nestedHost = document.createElement('card-panel');
    const nestedShadow = nestedHost.attachShadow({ mode: 'open' });
    nestedShadow.innerHTML = `
      <button class="cta">Open</button>
      <div class="panel"></div>
    `;

    const outsideHost = document.createElement('outside-panel');
    outsideHost.attachShadow({ mode: 'open' }).innerHTML = `
      <p>Ignore me</p>
    `;

    selectedRoot.appendChild(nestedHost);
    document.body.append(selectedRoot, outsideHost);

    const roots = collectObservedRoots(selectedRoot);

    expect(roots).toHaveLength(2);
    expect(roots[0]).toMatchObject({
      kind: 'selected-root',
      label: 'section#selected-root',
    });
    expect(roots[1]).toMatchObject({
      kind: 'shadow-root',
      label: 'card-panel#shadow-root(open)',
    });
    expect(roots.every((root) => root.label !== 'outside-panel#shadow-root(open)')).toBe(true);
  });
});

describe('installMainWorldRecorder', () => {
  it('posts recorder ready and observed roots messages for the activated element', () => {
    const selectedRoot = document.createElement('section');
    selectedRoot.id = 'selected-root';

    const nestedHost = document.createElement('card-panel');
    nestedHost.attachShadow({ mode: 'open' }).innerHTML = '<button>Open</button>';
    selectedRoot.appendChild(nestedHost);
    document.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(window, 'postMessage');

    installMainWorldRecorder(window);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-1' },
      })
    );

    expect(postMessage).toHaveBeenNthCalledWith(
      1,
      {
        source: MAIN_WORLD_MESSAGE_SOURCE,
        type: 'RECORDER_READY',
        payload: { activationToken: 'activation-1' },
      },
      '*'
    );
    expect(postMessage).toHaveBeenNthCalledWith(
      2,
      {
        source: MAIN_WORLD_MESSAGE_SOURCE,
        type: 'RECORDER_OBSERVED_ROOTS',
        payload: {
          activationToken: 'activation-1',
          observedRoots: [
            expect.objectContaining({
              kind: 'selected-root',
              label: 'section#selected-root',
            }),
            expect.objectContaining({
              kind: 'shadow-root',
              label: 'card-panel#shadow-root(open)',
            }),
          ],
        },
      },
      '*'
    );
  });
});
