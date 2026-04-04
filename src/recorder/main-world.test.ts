// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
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

function createTestWindow(): Window {
  const testDocument = document.implementation.createHTMLDocument('test');
  return {
    document: testDocument,
    postMessage: vi.fn(),
  } as unknown as Window;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('installMainWorldRecorder', () => {
  it('posts recorder ready and observed roots messages for the activated element', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';

    const nestedHost = testDocument.createElement('card-panel');
    nestedHost.attachShadow({ mode: 'open' }).innerHTML = '<button>Open</button>';
    selectedRoot.appendChild(nestedHost);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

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

  it('emits root events for in-scope clicks', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-2' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS')
      .filter((message) => {
        const payload = (message as { payload?: { rootEvents?: { type?: string }[] } }).payload;
        return payload?.rootEvents?.[0]?.type === 'click';
      });

    expect(rootEventMessages).toHaveLength(1);
    expect(rootEventMessages[0]).toMatchObject({
      source: MAIN_WORLD_MESSAGE_SOURCE,
      type: 'RECORDER_ROOT_EVENTS',
      payload: {
        activationToken: 'activation-2',
        rootEvents: [expect.objectContaining({ type: 'click' })],
      },
    });
  });

  it('does not emit root events for out-of-scope clicks', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const insideButton = testDocument.createElement('button');
    selectedRoot.appendChild(insideButton);

    const outsideButton = testDocument.createElement('button');
    outsideButton.id = 'outside';
    testDocument.body.append(selectedRoot, outsideButton);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-3' },
      })
    );

    outsideButton.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS');

    expect(rootEventMessages).toHaveLength(0);
  });

  it('includes one event-sync context with each root event payload', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-4' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS')
      .filter((message) => {
        const payload = (message as { payload?: { rootEvents?: { type?: string }[] } }).payload;
        return payload?.rootEvents?.[0]?.type === 'click';
      });

    expect(rootEventMessages).toHaveLength(1);
    const payload = (rootEventMessages[0] as {
      payload?: { rootEvents?: { eventId?: string }[]; contexts?: { rootEventId?: string; kind?: string }[] };
    }).payload;
    expect(payload?.rootEvents).toHaveLength(1);
    expect(payload?.contexts).toHaveLength(1);
    expect(payload?.contexts?.[0]).toMatchObject({ kind: 'event-sync' });
    expect(payload?.contexts?.[0]?.rootEventId).toBe(payload?.rootEvents?.[0]?.eventId);
  });

  it('emits exactly one root event for shadow-root clicks', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const host = testDocument.createElement('card-panel');
    const shadowRoot = host.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = '<button id="shadow-btn">Shadow</button>';
    selectedRoot.appendChild(host);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-shadow' },
      })
    );

    const shadowButton = shadowRoot.querySelector('#shadow-btn') as HTMLButtonElement;
    shadowButton.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS')
      .filter((message) => {
        const payload = (message as { payload?: { rootEvents?: { type?: string }[] } }).payload;
        return payload?.rootEvents?.[0]?.type === 'click';
      });

    expect(rootEventMessages).toHaveLength(1);
  });

  it('does not duplicate listeners on repeated activation', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const host = testDocument.createElement('card-panel');
    const shadowRoot = host.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = '<button id="shadow-btn">Shadow</button>';
    selectedRoot.appendChild(host);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-1' },
      })
    );
    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-2' },
      })
    );

    const shadowButton = shadowRoot.querySelector('#shadow-btn') as HTMLButtonElement;
    shadowButton.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS')
      .filter((message) => {
        const payload = (message as { payload?: { rootEvents?: { type?: string }[] } }).payload;
        return payload?.rootEvents?.[0]?.type === 'click';
      });

    expect(rootEventMessages).toHaveLength(1);
  });

  it('uses consistent node identities for observed roots and event targets', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const host = testDocument.createElement('card-panel');
    host.id = 'host';
    host.attachShadow({ mode: 'open' }).innerHTML = '<button id="shadow-btn">Shadow</button>';
    selectedRoot.appendChild(host);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-identity' },
      })
    );

    const observedRootsMessage = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => (message as { type?: string }).type === 'RECORDER_OBSERVED_ROOTS') as
      | { payload?: { observedRoots?: { kind?: string; rootNodeKey?: string; hostNodeKey?: string }[] } }
      | undefined;

    const observedRoots = observedRootsMessage?.payload?.observedRoots ?? [];
    const selectedRootEntry = observedRoots.find((root) => root.kind === 'selected-root');
    const shadowRootEntry = observedRoots.find((root) => root.kind === 'shadow-root');

    selectedRoot.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    host.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS')
      .map((message) => (message as { payload?: { rootEvents?: { targetLabel?: string; targetNodeKey?: string }[] } }).payload)
      .filter((payload): payload is { rootEvents: { targetLabel?: string; targetNodeKey?: string }[] } => !!payload?.rootEvents);

    const eventsByLabel = new Map(
      rootEventMessages.map((payload) => [payload.rootEvents[0]?.targetLabel, payload.rootEvents[0]?.targetNodeKey])
    );

    expect(eventsByLabel.get('section#selected-root')).toBe(selectedRootEntry?.rootNodeKey);
    expect(eventsByLabel.get('card-panel#host')).toBe(shadowRootEntry?.hostNodeKey);
  });
});
