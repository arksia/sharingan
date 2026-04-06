// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAIN_WORLD_MESSAGE_SOURCE,
  MAIN_WORLD_RECORDER_RUNTIME_SOURCE,
  ROOT_CAPTURE_ACTIVATE_EVENT,
  collectObservedRoots,
  installMainWorldRecorder,
} from './main-world';

const defaultMainWorldRuntimeInstaller = (
  globalThis as typeof globalThis & {
    __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__?: (targetWindow?: Window) => void;
  }
).__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__;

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
    getComputedStyle: window.getComputedStyle.bind(window),
  } as unknown as Window;
}

function getFlowSnapshot(targetWindow: Window) {
  const recorder = (
    targetWindow as Window & {
      __SHARINGAN_MAIN_WORLD_RECORDER__?: {
        getFlowSnapshot?: () => {
          nodes: {
            id: string;
            kind: string;
            causeIds?: string[];
            targetNodeId?: string;
            summary?: string;
            visibilityScore?: number;
            evidence?: unknown[];
          }[];
          edges: {
            sourceId: string;
            targetId: string;
            kind: string;
          }[];
        };
      };
    }
  ).__SHARINGAN_MAIN_WORLD_RECORDER__;

  expect(recorder?.getFlowSnapshot).toBeTypeOf('function');
  return recorder!.getFlowSnapshot!();
}

afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(globalThis, {
    __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: defaultMainWorldRuntimeInstaller,
  });
  document.body.innerHTML = '';
});

describe('installMainWorldRecorder', () => {
  it('stays a thin assembly entrypoint and delegates runtime work', () => {
    const source = installMainWorldRecorder.toString();

    expect(source).toContain('__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__');
    expect(source).not.toContain('postMessage(');
    expect(source).not.toContain('collectObservedRootsInPage');
  });

  it('delegates to the registered global runtime installer', () => {
    const testWindow = createTestWindow();
    const runtimeInstaller = vi.fn();

    Object.assign(globalThis, {
      __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: runtimeInstaller,
    });

    installMainWorldRecorder(testWindow);

    expect(runtimeInstaller).toHaveBeenCalledWith(testWindow);
  });

  it('prefers a supplied runtime source over a pre-existing page-global installer', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.setAttribute('data-sharingan-activation-token', 'activation-source-wins');
    testDocument.body.appendChild(selectedRoot);

    const staleRuntimeInstaller = vi.fn();
    Object.assign(globalThis, {
      __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: staleRuntimeInstaller,
    });

    const serializedInstallMainWorldRecorder = new Function(
      `return (${installMainWorldRecorder.toString()});`
    )() as typeof installMainWorldRecorder;
    const postMessage = vi.spyOn(testWindow, 'postMessage');

    serializedInstallMainWorldRecorder(testWindow, MAIN_WORLD_RECORDER_RUNTIME_SOURCE);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
      })
    );

    expect(staleRuntimeInstaller).not.toHaveBeenCalled();
    expect(postMessage).toHaveBeenNthCalledWith(
      1,
      {
        source: MAIN_WORLD_MESSAGE_SOURCE,
        type: 'RECORDER_READY',
        payload: { activationToken: 'activation-source-wins' },
      },
      '*'
    );
    expect(
      (
        globalThis as typeof globalThis & {
          __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__?: unknown;
        }
      ).__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__
    ).not.toBe(staleRuntimeInstaller);
  });

  it('still activates after function serialization and reads the activation token from the target attribute', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    selectedRoot.setAttribute('data-sharingan-activation-token', 'activation-serialized');
    testDocument.body.appendChild(selectedRoot);

    const serializedInstallMainWorldRecorder = new Function(
      `return (${installMainWorldRecorder.toString()});`
    )() as typeof installMainWorldRecorder;

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    serializedInstallMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
      })
    );

    expect(postMessage).toHaveBeenNthCalledWith(
      1,
      {
        source: MAIN_WORLD_MESSAGE_SOURCE,
        type: 'RECORDER_READY',
        payload: { activationToken: 'activation-serialized' },
      },
      '*'
    );
  });

  it('reconstructs the runtime installer from source when serialized into main world without a registered global', () => {
    const selectedRoot = document.createElement('section');
    selectedRoot.id = 'selected-root';
    selectedRoot.setAttribute('data-sharingan-activation-token', 'activation-runtime-source');
    document.body.appendChild(selectedRoot);

    Object.assign(globalThis, {
      __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: undefined,
    });

    const serializedInstallMainWorldRecorder = new Function(
      `return (${installMainWorldRecorder.toString()});`
    )() as typeof installMainWorldRecorder;
    const postMessage = vi.spyOn(window, 'postMessage');

    serializedInstallMainWorldRecorder(MAIN_WORLD_RECORDER_RUNTIME_SOURCE);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
      })
    );

    expect(postMessage).toHaveBeenNthCalledWith(
      1,
      {
        source: MAIN_WORLD_MESSAGE_SOURCE,
        type: 'RECORDER_READY',
        payload: { activationToken: 'activation-runtime-source' },
      },
      '*'
    );
    expect(
      (
        globalThis as typeof globalThis & {
          __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__?: unknown;
        }
      ).__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__
    ).toBeTypeOf('function');
  });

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

  it('emits mutation drafts for in-scope DOM changes during an active root event', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      const badge = testDocument.createElement('span');
      badge.textContent = 'saved';
      selectedRoot.appendChild(badge);
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-mutation-sync' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const rootEventMessage = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS') as
      | {
          payload?: {
            rootEvents?: { eventId?: string }[];
            contexts?: { contextId?: string; kind?: string }[];
          };
        }
      | undefined;

    expect(rootEventMessage).toBeDefined();

    const rootEventId = rootEventMessage?.payload?.rootEvents?.[0]?.eventId;
    const contextId = rootEventMessage?.payload?.contexts?.find(
      (context) => context.kind === 'event-sync'
    )?.contextId;

    const mutationMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_MUTATIONS');

    expect(mutationMessages).toHaveLength(1);
    expect(mutationMessages[0]).toMatchObject({
      source: MAIN_WORLD_MESSAGE_SOURCE,
      type: 'RECORDER_MUTATIONS',
      payload: {
        activationToken: 'activation-mutation-sync',
        mutations: [
          expect.objectContaining({
            type: 'childList',
            targetNodeKey: expect.any(String),
            addedNodeKeys: [expect.any(String)],
            rootEventId,
            contextId,
          }),
        ],
      },
    });
  });

  it('does not guess mutation attribution after the event task has fully ended', async () => {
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
        detail: { activationToken: 'activation-mutation-late' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    postMessage.mockClear();

    const lateNode = testDocument.createElement('p');
    lateNode.textContent = 'late mutation';
    selectedRoot.appendChild(lateNode);
    await Promise.resolve();

    const mutationMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_MUTATIONS');

    expect(mutationMessages).toHaveLength(1);
    expect(mutationMessages[0]).toMatchObject({
      source: MAIN_WORLD_MESSAGE_SOURCE,
      type: 'RECORDER_MUTATIONS',
      payload: {
        activationToken: 'activation-mutation-late',
        mutations: [
          expect.objectContaining({
            type: 'childList',
            targetNodeKey: expect.any(String),
            addedNodeKeys: [expect.any(String)],
          }),
        ],
      },
    });
    expect(
      (mutationMessages[0] as {
        payload?: { mutations?: { rootEventId?: string; contextId?: string }[] };
      }).payload?.mutations?.[0]
    ).toMatchObject({
      rootEventId: undefined,
      contextId: undefined,
    });
  });

  it('keeps attribution when mutation observer delivery happens after event cleanup microtasks', async () => {
    const nativeMutationObserver = globalThis.MutationObserver;
    const observerCallbacks: MutationCallback[] = [];

    class DeferredMutationObserver {
      constructor(callback: MutationCallback) {
        observerCallbacks.push(callback);
      }

      observe(): void {}

      disconnect(): void {}
    }

    Object.assign(globalThis, {
      MutationObserver: DeferredMutationObserver as unknown as typeof MutationObserver,
    });

    try {
      const testWindow = createTestWindow();
      const { document: testDocument } = testWindow;
      const selectedRoot = testDocument.createElement('section');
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
          detail: { activationToken: 'activation-deferred-mutation' },
        })
      );

      button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await Promise.resolve();

      const rootEventMessage = postMessage.mock.calls
        .map(([message]) => message)
        .find((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS') as
        | {
            payload?: {
              rootEvents?: { eventId?: string }[];
              contexts?: { contextId?: string; kind?: string }[];
            };
          }
        | undefined;

      const rootEventId = rootEventMessage?.payload?.rootEvents?.[0]?.eventId;
      const contextId = rootEventMessage?.payload?.contexts?.find(
        (context) => context.kind === 'event-sync'
      )?.contextId;

      observerCallbacks[0]?.(
        [
          ({
            type: 'attributes',
            target: selectedRoot,
            attributeName: 'data-state',
            oldValue: null,
          } as unknown as MutationRecord),
        ],
        {} as MutationObserver
      );

      const mutationMessages = postMessage.mock.calls
        .map(([message]) => message)
        .filter((message) => (message as { type?: string }).type === 'RECORDER_MUTATIONS');

      expect(mutationMessages).toHaveLength(1);
      expect(mutationMessages[0]).toMatchObject({
        source: MAIN_WORLD_MESSAGE_SOURCE,
        type: 'RECORDER_MUTATIONS',
        payload: {
          activationToken: 'activation-deferred-mutation',
          mutations: [
            expect.objectContaining({
              type: 'attributes',
              rootEventId,
              contextId,
            }),
          ],
        },
      });
    } finally {
      Object.assign(globalThis, {
        MutationObserver: nativeMutationObserver,
      });
    }
  });

  it('emits style evidence for in-scope style and class changes during an active root event', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      selectedRoot.classList.add('is-active');
      selectedRoot.setAttribute('style', 'display: none;');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-style-attributes' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const rootEventMessage = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS') as
      | {
          payload?: {
            rootEvents?: { eventId?: string }[];
            contexts?: { contextId?: string; kind?: string }[];
          };
        }
      | undefined;

    const rootEventId = rootEventMessage?.payload?.rootEvents?.[0]?.eventId;
    const contextId = rootEventMessage?.payload?.contexts?.find(
      (context) => context.kind === 'event-sync'
    )?.contextId;

    const styleMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLE_CHANGES');

    const styleChanges = styleMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { styleChanges?: unknown[] };
      }).payload;
      return payload?.styleChanges ?? [];
    });

    expect(styleMessages.length).toBeGreaterThan(0);
    expect(styleChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'class-change',
          targetNodeKey: expect.any(String),
          rootEventId,
          contextId,
        }),
        expect.objectContaining({
          source: 'style-attribute',
          targetNodeKey: expect.any(String),
          rootEventId,
          contextId,
        }),
      ])
    );
  });

  it('emits cssom style evidence for property writes scheduled from a root event', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      selectedRoot.style.setProperty('color', 'red');
      selectedRoot.style.removeProperty('color');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-style-cssom' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const styleMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLE_CHANGES');

    const styleChanges = styleMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { styleChanges?: unknown[] };
      }).payload;
      return payload?.styleChanges ?? [];
    });

    expect(styleMessages.length).toBeGreaterThan(0);
    expect(styleChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'cssom-set-property',
          property: 'color',
          newValue: 'red',
        }),
        expect.objectContaining({
          source: 'cssom-remove-property',
          property: 'color',
        }),
      ])
    );
    expect(styleChanges).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'style-attribute',
          property: 'style',
        }),
      ])
    );
  });

  it('does not emit duplicate style-attribute evidence for cssText writes', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      selectedRoot.style.cssText = 'display: none; opacity: 0;';
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-style-css-text' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const styleChanges = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLE_CHANGES')
      .flatMap((message) => {
        const payload = (message as {
          payload?: { styleChanges?: Record<string, unknown>[] };
        }).payload;
        return payload?.styleChanges ?? [];
      });

    const styleAttributeChanges = styleChanges.filter(
      (change) => change.source === 'style-attribute' && change.property === 'style'
    );

    expect(styleAttributeChanges).toHaveLength(1);
  });

  it('does not guess style attribution after the event task has fully ended', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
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
        detail: { activationToken: 'activation-style-late' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    postMessage.mockClear();

    selectedRoot.style.setProperty('display', 'block');
    await Promise.resolve();

    const styleMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLE_CHANGES');

    const styleChanges = styleMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { styleChanges?: { source?: string; rootEventId?: string; contextId?: string }[] };
      }).payload;
      return payload?.styleChanges ?? [];
    });

    const cssomChange = styleChanges.find((styleChange) => styleChange.source === 'cssom-set-property');

    expect(styleMessages.length).toBeGreaterThan(0);
    expect(cssomChange).toMatchObject({
      rootEventId: undefined,
      contextId: undefined,
    });
  });

  it('emits computed style diffs for tracked properties during cssom writes', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      selectedRoot.style.setProperty('display', 'none');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-computed-cssom' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const diffMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_COMPUTED_STYLE_DIFFS');

    const diffs = diffMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { diffs?: unknown[] };
      }).payload;
      return payload?.diffs ?? [];
    });

    expect(diffMessages.length).toBeGreaterThan(0);
    expect(diffs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'cssom-set-property',
          property: 'display',
          oldValue: 'block',
          newValue: 'none',
        }),
      ])
    );
  });

  it('emits computed style diffs for classList mutators inside the selected scope', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        if (property === 'display') {
          return element.classList.contains('is-hidden') ? 'none' : 'block';
        }

        if (property === 'visibility') {
          return 'visible';
        }

        return '';
      },
    })) as unknown as Window['getComputedStyle'];
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      selectedRoot.classList.add('is-hidden');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-computed-classlist' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const diffMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_COMPUTED_STYLE_DIFFS');

    const diffs = diffMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { diffs?: { source?: string; property?: string }[] };
      }).payload;
      return payload?.diffs ?? [];
    });

    expect(diffMessages.length).toBeGreaterThan(0);
    expect(diffs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'class-change',
          property: 'display',
        }),
      ])
    );
  });

  it('does not guess computed diff attribution after the active task ends', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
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
        detail: { activationToken: 'activation-computed-late' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    postMessage.mockClear();

    selectedRoot.setAttribute('style', 'display: none;');
    await Promise.resolve();

    const diffMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_COMPUTED_STYLE_DIFFS');

    const diffs = diffMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { diffs?: { rootEventId?: string; contextId?: string }[] };
      }).payload;
      return payload?.diffs ?? [];
    });

    expect(diffMessages.length).toBeGreaterThan(0);
    expect(diffs[0]).toMatchObject({
      rootEventId: undefined,
      contextId: undefined,
    });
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

  it('attempts to emit async context metadata for scheduled callbacks', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      setTimeout(() => {
        // ensure the timeout callback runs
      }, 0);
      queueMicrotask(() => {
        // track microtask scheduling
      });
      Promise.resolve().then(() => {
        // track promise scheduling
      });
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-async' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const rootEventMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS')
      .filter((message) => {
        const payload = (message as { payload?: { rootEvents?: { type?: string }[] } }).payload;
        return payload?.rootEvents?.[0]?.type === 'click';
      });

    expect(rootEventMessages).toHaveLength(1);
    const rootEventId = (rootEventMessages[0] as {
      payload?: {
        rootEvents?: { eventId?: string }[];
        contexts?: { contextId?: string; kind?: string }[];
      };
    }).payload?.rootEvents?.[0]?.eventId;
    const eventSyncContextId = (rootEventMessages[0] as {
      payload?: {
        rootEvents?: { eventId?: string }[];
        contexts?: { contextId?: string; kind?: string }[];
      };
    }).payload?.contexts?.find((context) => context.kind === 'event-sync')?.contextId;

    const contextMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_CONTEXTS');

    expect(contextMessages.length).toBeGreaterThanOrEqual(3);

    const contexts = contextMessages
      .map((message) => {
        const payload = (message as {
          payload?: {
            activationToken?: string;
            contexts?: {
              kind?: string;
              contextId?: string;
              parentContextId?: string;
              rootEventId?: string;
            }[];
          };
        }).payload;
        return payload?.contexts ?? [];
      })
      .flat();

    const ensureAsyncContext = (kind: 'timeout' | 'microtask' | 'promise-then') => {
      const asyncContext = contexts.find((context) => context.kind === kind);
      expect(asyncContext).toBeDefined();
      expect(asyncContext).toMatchObject({
        kind,
        rootEventId,
        contextId: expect.any(String),
        parentContextId: eventSyncContextId,
      });
      expect(asyncContext?.parentContextId).toBe(eventSyncContextId);
    };

    ensureAsyncContext('timeout');
    ensureAsyncContext('microtask');
    ensureAsyncContext('promise-then');
  });

  it('does not attribute delayed message channel delivery from sender postMessage timing', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const channel = new MessageChannel();

    button.addEventListener('click', () => {
      channel.port1.onmessage = () => {
        selectedRoot.setAttribute('data-state', 'busy');
      };
      channel.port2.postMessage('tick');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-message-channel' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-message-channel-next' },
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    const emittedContexts = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_CONTEXTS')
      .flatMap((message) => {
        const payload = (message as {
          payload?: {
            contexts?: {
              contextId?: string;
              rootEventId?: string;
              kind?: string;
            }[];
          };
        }).payload;
        return payload?.contexts ?? [];
      });

    const messageChannelContexts = emittedContexts.filter(
      (context) => context.kind === 'message-channel'
    );
    expect(messageChannelContexts).toHaveLength(0);

    const mutationMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_MUTATIONS');

    expect(mutationMessages).toHaveLength(1);
    expect(mutationMessages[0]).toMatchObject({
      source: MAIN_WORLD_MESSAGE_SOURCE,
      type: 'RECORDER_MUTATIONS',
      payload: {
        activationToken: 'activation-message-channel-next',
        mutations: [
          expect.objectContaining({
            type: 'attributes',
            rootEventId: undefined,
            contextId: undefined,
          }),
        ],
      },
    });
  });

  it('does not keep propagating nested async callbacks beyond the first async hop', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      setTimeout(() => {
        setTimeout(() => {
          // second timer should not be tracked as another propagated context
        }, 0);
      }, 0);
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-nested-timeout' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const emittedContexts = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_CONTEXTS')
      .flatMap((message) => {
        const payload = (message as {
          payload?: { contexts?: { kind?: string }[] };
        }).payload;
        return payload?.contexts ?? [];
      });

    expect(emittedContexts.filter((context) => context.kind === 'timeout')).toHaveLength(1);
  });

  it('does not keep attributing an existing raf loop after the root event propagation ends', async () => {
    const testWindow = createTestWindow() as Window & {
      setTimeout: Window['setTimeout'];
      queueMicrotask: Window['queueMicrotask'];
      requestAnimationFrame: Window['requestAnimationFrame'];
    };
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const rafQueue: FrameRequestCallback[] = [];
    testWindow.setTimeout = globalThis.setTimeout.bind(globalThis);
    testWindow.queueMicrotask = globalThis.queueMicrotask.bind(globalThis);
    testWindow.requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
      rafQueue.push(callback);
      return rafQueue.length;
    });
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
    Object.assign(globalThis, {
      requestAnimationFrame: testWindow.requestAnimationFrame,
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    function loop(): void {
      testWindow.requestAnimationFrame(loop);
    }

    button.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    try {
      loop();

      installMainWorldRecorder(testWindow);
      postMessage.mockClear();

      selectedRoot.dispatchEvent(
        new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
          bubbles: true,
          composed: true,
          detail: { activationToken: 'activation-raf-loop' },
        })
      );

      button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await Promise.resolve();

      const firstFrame = rafQueue.shift();
      expect(firstFrame).toBeDefined();
      firstFrame?.(16);

      const secondFrame = rafQueue.shift();
      expect(secondFrame).toBeDefined();
      secondFrame?.(32);

      const contextMessages = postMessage.mock.calls
        .map(([message]) => message)
        .filter((message) => (message as { type?: string }).type === 'RECORDER_CONTEXTS');

      expect(contextMessages).toHaveLength(0);
    } finally {
      Object.assign(globalThis, {
        requestAnimationFrame: originalRequestAnimationFrame,
      });
    }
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

  it('emits stylesheet rule change messages for insert/delete operations during an active root event', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.dynamic-rule {}';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      if (!sheet) {
        return;
      }
      sheet.insertRule('.dynamic-rule { color: red; }', 0);
      sheet.deleteRule(0);
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');
    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-rule-insert-delete' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const rootEventMessage = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS') as
      | {
          payload?: {
            rootEvents?: { eventId?: string }[];
            contexts?: { contextId?: string; kind?: string }[];
          };
        }
      | undefined;

    const rootEventId = rootEventMessage?.payload?.rootEvents?.[0]?.eventId;
    const contextId = rootEventMessage?.payload?.contexts?.find(
      (context) => context.kind === 'event-sync'
    )?.contextId;

    const stylesheetRuleMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLESHEET_RULE_CHANGES');

    const stylesheetRuleChanges = stylesheetRuleMessages.flatMap((message) => {
      const payload = (message as {
        payload?: { stylesheetRuleChanges?: Record<string, unknown>[] };
      }).payload;
      return payload?.stylesheetRuleChanges ?? [];
    });

    expect(rootEventId).toBeDefined();
    expect(contextId).toBeDefined();
    expect(stylesheetRuleMessages.length).toBeGreaterThan(0);
    expect(stylesheetRuleChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'insert-rule',
          selectorText: expect.stringContaining('.dynamic-rule'),
          rootEventId,
          contextId,
        }),
        expect.objectContaining({
          source: 'delete-rule',
          selectorText: expect.stringContaining('.dynamic-rule'),
          rootEventId,
          contextId,
        }),
      ])
    );
  });

  it('emits rule-level changes for CSSStyleRule property mutations during an active root event', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.rule-level {}';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      const rule = sheet?.cssRules[0] as CSSStyleRule | undefined;
      if (!rule) {
        return;
      }
      rule.style.setProperty('color', 'blue');
      rule.style.removeProperty('color');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');
    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-rule-style' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const rootEventMessage = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS') as
      | {
          payload?: {
            rootEvents?: { eventId?: string }[];
            contexts?: { contextId?: string; kind?: string }[];
          };
        }
      | undefined;

    const rootEventId = rootEventMessage?.payload?.rootEvents?.[0]?.eventId;
    const contextId = rootEventMessage?.payload?.contexts?.find(
      (context) => context.kind === 'event-sync'
    )?.contextId;

    const stylesheetRuleChanges = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLESHEET_RULE_CHANGES')
      .flatMap((message) => {
        const payload = (message as {
          payload?: { stylesheetRuleChanges?: Record<string, unknown>[] };
        }).payload;
        return payload?.stylesheetRuleChanges ?? [];
      });

    expect(rootEventId).toBeDefined();
    expect(contextId).toBeDefined();
    expect(stylesheetRuleChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'rule-style-set-property',
          property: 'color',
          rootEventId,
          contextId,
        }),
        expect.objectContaining({
          source: 'rule-style-remove-property',
          property: 'color',
          rootEventId,
          contextId,
        }),
      ])
    );
  });

  it('does not attach attribution for stylesheet rule changes after the event task ends', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.late-rule {}';
    testDocument.head.appendChild(styleElement);

    const postMessage = vi.spyOn(testWindow, 'postMessage');
    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-rule-late' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    postMessage.mockClear();

    const sheet = styleElement.sheet as CSSStyleSheet | null;
    sheet?.insertRule('.late-rule { color: purple; }', 0);
    await Promise.resolve();

    const stylesheetRuleChanges = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLESHEET_RULE_CHANGES')
      .flatMap((message) => {
        const payload = (message as {
          payload?: { stylesheetRuleChanges?: Record<string, unknown>[] };
        }).payload;
        return payload?.stylesheetRuleChanges ?? [];
      });

    expect(stylesheetRuleChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'insert-rule',
          rootEventId: undefined,
          contextId: undefined,
        }),
      ])
    );
  });

  it('avoids duplicate stylesheet rule changes when the property does not actually change', async () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    selectedRoot.id = 'selected-root';
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.duplicate-rule {}';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      const rule = sheet?.cssRules[0] as CSSStyleRule | undefined;
      if (!rule) {
        return;
      }
      rule.style.setProperty('color', 'red');
      rule.style.setProperty('color', 'red');
    });

    const postMessage = vi.spyOn(testWindow, 'postMessage');
    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-rule-duplicate' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const rootEventMessage = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => (message as { type?: string }).type === 'RECORDER_ROOT_EVENTS') as
      | {
          payload?: {
            rootEvents?: { eventId?: string }[];
            contexts?: { contextId?: string; kind?: string }[];
          };
        }
      | undefined;

    const rootEventId = rootEventMessage?.payload?.rootEvents?.[0]?.eventId;
    const contextId = rootEventMessage?.payload?.contexts?.find(
      (context) => context.kind === 'event-sync'
    )?.contextId;

    const stylesheetRuleChanges = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_STYLESHEET_RULE_CHANGES')
      .flatMap((message) => {
        const payload = (message as {
          payload?: { stylesheetRuleChanges?: Record<string, unknown>[] };
        }).payload;
        return payload?.stylesheetRuleChanges ?? [];
      });

    const propertyChanges = stylesheetRuleChanges.filter(
      (change) => change.source === 'rule-style-set-property'
    );

    expect(propertyChanges).toHaveLength(1);
    expect(propertyChanges[0]).toMatchObject({
      property: 'color',
      newValue: 'red',
      rootEventId,
      contextId,
    });
  });

  it('adds an event flow node for an in-scope click', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-flow-event' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const snapshot = getFlowSnapshot(testWindow);
    expect(snapshot.nodes).toEqual([
      expect.objectContaining({
        kind: 'event',
        causeIds: [],
      }),
    ]);
  });

  it('emits recorder window updates when flow nodes are appended', () => {
    const testWindow = createTestWindow();
    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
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
        detail: { activationToken: 'activation-window-update' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    const windowUpdateMessages = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_WINDOW_UPDATE');

    expect(windowUpdateMessages.length).toBeGreaterThan(0);
    expect((windowUpdateMessages[0] as {
      payload?: { nodes?: Array<{ kind?: string }> };
    }).payload?.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'event',
        }),
      ])
    );
  });

  it('emits recorder window updates for synthesized effect nodes', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        const expanded = element.classList.contains('is-open');

        switch (property) {
          case 'display':
            return 'block';
          case 'visibility':
            return 'visible';
          case 'opacity':
            return expanded ? '1' : '0';
          case 'width':
            return '320px';
          case 'height':
            return expanded ? '320px' : '0px';
          case 'transform':
            return 'none';
          case 'color':
            return 'rgb(0, 0, 0)';
          case 'background-color':
            return 'rgba(0, 0, 0, 0)';
          default:
            return '';
        }
      },
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    panel.className = 'panel';
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    const postMessage = vi.spyOn(testWindow, 'postMessage');

    button.addEventListener('click', () => {
      panel.classList.add('is-open');
    });

    installMainWorldRecorder(testWindow);
    postMessage.mockClear();

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-effect-window-update' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const effectWindowUpdate = postMessage.mock.calls
      .map(([message]) => message)
      .filter((message) => (message as { type?: string }).type === 'RECORDER_WINDOW_UPDATE')
      .find((message) =>
        ((message as {
          payload?: { nodes?: Array<{ kind?: string }> };
        }).payload?.nodes ?? []).some((node) => node.kind === 'effect')
      );

    expect(effectWindowUpdate).toBeDefined();
  });

  it('links timeout task nodes back to the originating event node', async () => {
    const testWindow = createTestWindow() as Window & {
      setTimeout: Window['setTimeout'];
      queueMicrotask: Window['queueMicrotask'];
    };
    testWindow.setTimeout = globalThis.setTimeout.bind(globalThis);
    testWindow.queueMicrotask = globalThis.queueMicrotask.bind(globalThis);

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    selectedRoot.appendChild(button);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      testWindow.setTimeout(() => undefined, 0);
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-flow-timeout' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const snapshot = getFlowSnapshot(testWindow);
    const eventNode = snapshot.nodes.find((node) => node.kind === 'event');
    const taskNode = snapshot.nodes.find((node) => node.kind === 'task');

    expect(eventNode).toBeDefined();
    expect(taskNode).toMatchObject({
      causeIds: [eventNode?.id],
    });
    expect(snapshot.edges).toContainEqual({
      sourceId: eventNode?.id,
      targetId: taskNode?.id,
      kind: 'causal',
    });
  });

  it('links mutation nodes to the preceding task node when DOM work happens in a timeout', async () => {
    const testWindow = createTestWindow() as Window & {
      setTimeout: Window['setTimeout'];
      queueMicrotask: Window['queueMicrotask'];
    };
    testWindow.setTimeout = globalThis.setTimeout.bind(globalThis);
    testWindow.queueMicrotask = globalThis.queueMicrotask.bind(globalThis);

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      testWindow.setTimeout(() => {
        panel.appendChild(testDocument.createElement('span'));
      }, 0);
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-flow-mutation' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const taskNode = snapshot.nodes.find((node) => node.kind === 'task');
    const mutationNode = snapshot.nodes.find((node) => node.kind === 'dom-change');

    expect(taskNode).toBeDefined();
    expect(mutationNode).toMatchObject({
      causeIds: [taskNode?.id],
    });
    expect(snapshot.edges).toContainEqual({
      sourceId: taskNode?.id,
      targetId: mutationNode?.id,
      kind: 'causal',
    });
  });

  it('reconstructs the serialized runtime source with the same event-task-mutation flow path', async () => {
    const testWindow = createTestWindow() as Window & {
      setTimeout: Window['setTimeout'];
      queueMicrotask: Window['queueMicrotask'];
    };
    testWindow.setTimeout = globalThis.setTimeout.bind(globalThis);
    testWindow.queueMicrotask = globalThis.queueMicrotask.bind(globalThis);

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      testWindow.setTimeout(() => {
        panel.appendChild(testDocument.createElement('span'));
      }, 0);
    });

    Object.assign(globalThis, {
      __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: undefined,
    });

    const serializedInstallMainWorldRecorder = new Function(
      `return (${installMainWorldRecorder.toString()});`
    )() as typeof installMainWorldRecorder;

    serializedInstallMainWorldRecorder(testWindow, MAIN_WORLD_RECORDER_RUNTIME_SOURCE);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-serialized-flow' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const eventNode = snapshot.nodes.find((node) => node.kind === 'event');
    const taskNode = snapshot.nodes.find((node) => node.kind === 'task');
    const mutationNode = snapshot.nodes.find((node) => node.kind === 'dom-change');

    expect(eventNode).toBeDefined();
    expect(taskNode).toMatchObject({
      causeIds: [eventNode?.id],
    });
    expect(mutationNode).toMatchObject({
      causeIds: [taskNode?.id],
    });
    expect(snapshot.edges).toContainEqual({
      sourceId: eventNode?.id,
      targetId: taskNode?.id,
      kind: 'causal',
    });
    expect(snapshot.edges).toContainEqual({
      sourceId: taskNode?.id,
      targetId: mutationNode?.id,
      kind: 'causal',
    });
  });

  it('synthesizes a visible effect node when a class change produces visible computed-style changes', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        const expanded = element.classList.contains('is-open');

        switch (property) {
          case 'display':
            return 'block';
          case 'visibility':
            return 'visible';
          case 'opacity':
            return expanded ? '1' : '0';
          case 'width':
            return '320px';
          case 'height':
            return expanded ? '320px' : '0px';
          case 'transform':
            return 'none';
          case 'color':
            return 'rgb(0, 0, 0)';
          case 'background-color':
            return 'rgba(0, 0, 0, 0)';
          default:
            return '';
        }
      },
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    panel.className = 'panel';
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      panel.classList.add('is-open');
    });

    Object.assign(globalThis, {
      __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: undefined,
    });

    const serializedInstallMainWorldRecorder = new Function(
      `return (${installMainWorldRecorder.toString()});`
    )() as typeof installMainWorldRecorder;

    serializedInstallMainWorldRecorder(testWindow, MAIN_WORLD_RECORDER_RUNTIME_SOURCE);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-effect-class-change' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const computedNodes = snapshot.nodes.filter(
      (node) =>
        node.kind === 'style-change' &&
        Array.isArray(node.evidence) &&
        node.evidence.some(
          (evidence) =>
            typeof evidence === 'object' &&
            evidence !== null &&
            'kind' in evidence &&
            (evidence as { kind?: string }).kind === 'computed-style'
        )
    );
    const effectNodes = snapshot.nodes.filter((node) => node.kind === 'effect');
    const expandEffectNode = effectNodes.find((node) => node.summary?.includes('expand'));

    expect(computedNodes.length).toBeGreaterThan(1);
    expect(effectNodes).toHaveLength(1);
    expect(expandEffectNode).toMatchObject({
      kind: 'effect',
      targetNodeId: expect.any(String),
    });
    expect(expandEffectNode?.evidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'computed-style',
          property: 'opacity',
        }),
        expect.objectContaining({
          kind: 'computed-style',
          property: 'height',
        }),
      ])
    );
    expect((expandEffectNode as { summary?: string } | undefined)?.summary).toContain('expand');
  });

  it('does not attach unrelated stylesheet rule evidence to a visible effect', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        const expanded = element.classList.contains('is-open');

        switch (property) {
          case 'display':
            return 'block';
          case 'visibility':
            return 'visible';
          case 'opacity':
            return expanded ? '1' : '0';
          case 'width':
            return '320px';
          case 'height':
            return expanded ? '320px' : '0px';
          case 'transform':
            return 'none';
          case 'color':
            return 'rgb(0, 0, 0)';
          case 'background-color':
            return 'rgba(0, 0, 0, 0)';
          default:
            return '';
        }
      },
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const unrelatedPanel = testDocument.createElement('div');
    unrelatedPanel.className = 'rule-target';
    const effectPanel = testDocument.createElement('div');
    effectPanel.className = 'effect-panel';
    selectedRoot.append(button, unrelatedPanel, effectPanel);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.rule-target { color: black; }';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      const rule = sheet?.cssRules[0] as CSSStyleRule | undefined;
      rule?.style.setProperty('color', 'red');
      effectPanel.classList.add('is-open');
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-effect-rule-association' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const effectNode = snapshot.nodes.find(
      (node) => node.kind === 'effect' && node.summary?.includes('expand')
    ) as { evidence?: unknown[] } | undefined;

    expect(effectNode).toBeDefined();
    expect(effectNode?.evidence).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'stylesheet-rule',
          selectorText: '.rule-target',
        }),
      ])
    );
  });

  it('does not attach same-target rule evidence when the changed property is unrelated to the effect', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        const expanded = element.classList.contains('is-open');

        switch (property) {
          case 'display':
            return 'block';
          case 'visibility':
            return 'visible';
          case 'opacity':
            return expanded ? '1' : '0';
          case 'width':
            return '320px';
          case 'height':
            return expanded ? '320px' : '0px';
          case 'transform':
            return 'none';
          case 'color':
            return 'rgb(255, 0, 0)';
          case 'background-color':
            return 'rgba(0, 0, 0, 0)';
          default:
            return '';
        }
      },
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    panel.className = 'panel';
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.panel { color: black; }';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      panel.classList.add('is-open');
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      const rule = sheet?.cssRules[0] as CSSStyleRule | undefined;
      rule?.style.setProperty('color', 'red');
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-effect-rule-property-filter' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const effectNode = snapshot.nodes.find(
      (node) => node.kind === 'effect' && node.summary?.includes('expand')
    ) as { evidence?: unknown[] } | undefined;

    expect(effectNode).toBeDefined();
    expect(effectNode?.evidence).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'stylesheet-rule',
          property: 'color',
        }),
      ])
    );
  });

  it('does not attach insert-rule evidence when only declaration prefixes overlap', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        const expanded = element.classList.contains('is-open');

        switch (property) {
          case 'display':
            return 'block';
          case 'visibility':
            return 'visible';
          case 'opacity':
            return expanded ? '1' : '0';
          case 'width':
            return '320px';
          case 'height':
            return expanded ? '320px' : '0px';
          case 'transform':
            return 'none';
          case 'color':
            return 'rgb(0, 0, 0)';
          case 'background-color':
            return 'rgba(0, 0, 0, 0)';
          default:
            return '';
        }
      },
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    panel.className = 'panel';
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.panel {}';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      sheet?.insertRule('.panel.is-open { line-height: 1.2; }', 0);
      panel.classList.add('is-open');
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-effect-rule-prefix-filter' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const effectNode = snapshot.nodes.find(
      (node) => node.kind === 'effect' && node.summary?.includes('expand')
    ) as { evidence?: unknown[] } | undefined;

    expect(effectNode).toBeDefined();
    expect(effectNode?.evidence).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'stylesheet-rule',
          selectorText: '.panel.is-open',
          newValue: '.panel.is-open { line-height: 1.2; }',
        }),
      ])
    );
  });

  it('records transition parameters inside a motion node', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn(() => ({
      getPropertyValue() {
        return '';
      },
      transitionProperty: 'height, opacity',
      transitionDuration: '240ms, 180ms',
      transitionDelay: '40ms, 0ms',
      transitionTimingFunction: 'ease, ease-out',
      animationName: 'none',
      animationDuration: '0s',
      animationDelay: '0s',
      animationIterationCount: '1',
      animationFillMode: 'none',
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    button.addEventListener('click', () => {
      const transitionEvent = new Event('transitionrun', { bubbles: true });
      Object.defineProperty(transitionEvent, 'propertyName', {
        configurable: true,
        value: 'height',
      });
      panel.dispatchEvent(transitionEvent);
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-motion' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const motionNode = snapshot.nodes.find((node) => node.kind === 'motion') as
      | {
          evidence?: Array<{
            motionType?: string;
            properties?: string[];
            durations?: string[];
            delays?: string[];
          }>;
        }
      | undefined;

    expect(motionNode).toBeDefined();
    expect(motionNode?.evidence?.[0]).toMatchObject({
      motionType: 'transition',
      properties: ['height', 'opacity'],
      durations: ['240ms', '180ms'],
      delays: ['40ms', '0ms'],
    });
  });

  it('keeps rule changes as evidence while the main timeline is led by an effect node', async () => {
    const testWindow = createTestWindow();
    testWindow.getComputedStyle = vi.fn((element: Element) => ({
      getPropertyValue(property: string) {
        const expanded = element.classList.contains('is-open');

        switch (property) {
          case 'display':
            return 'block';
          case 'visibility':
            return 'visible';
          case 'opacity':
            return expanded ? '1' : '0';
          case 'width':
            return '320px';
          case 'height':
            return expanded ? '320px' : '0px';
          case 'transform':
            return 'none';
          case 'color':
            return 'rgb(0, 0, 0)';
          case 'background-color':
            return 'rgba(0, 0, 0, 0)';
          default:
            return '';
        }
      },
    })) as unknown as Window['getComputedStyle'];

    const { document: testDocument } = testWindow;
    const selectedRoot = testDocument.createElement('section');
    const button = testDocument.createElement('button');
    const panel = testDocument.createElement('div');
    panel.className = 'panel';
    selectedRoot.append(button, panel);
    testDocument.body.appendChild(selectedRoot);

    const styleElement = testDocument.createElement('style');
    styleElement.textContent = '.panel {}';
    testDocument.head.appendChild(styleElement);

    button.addEventListener('click', () => {
      const sheet = styleElement.sheet as CSSStyleSheet | null;
      sheet?.insertRule('.panel.is-open { height: 320px; opacity: 1; }', 0);
      panel.classList.add('is-open');
    });

    installMainWorldRecorder(testWindow);

    selectedRoot.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-rule-effect' },
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await Promise.resolve();

    const snapshot = getFlowSnapshot(testWindow);
    const ruleNode = snapshot.nodes.find(
      (node) =>
        node.kind === 'style-change' &&
        Array.isArray(node.evidence) &&
        node.evidence.some(
          (evidence) =>
            typeof evidence === 'object' &&
            evidence !== null &&
            'kind' in evidence &&
            (evidence as { kind?: string }).kind === 'stylesheet-rule'
        )
    );
    const effectNode = snapshot.nodes.find((node) => node.kind === 'effect') as
      | {
          visibilityScore?: number;
          evidence?: Array<{ kind?: string; source?: string }>;
        }
      | undefined;

    expect(ruleNode).toBeDefined();
    expect(effectNode).toBeDefined();
    expect(effectNode?.visibilityScore).toBeGreaterThan(ruleNode?.visibilityScore ?? -1);
    expect(effectNode?.evidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'stylesheet-rule',
          source: 'insert-rule',
        }),
      ])
    );
  });

  it('does not append stale timeout tasks from activation A into activation B flow', async () => {
    const testWindow = createTestWindow() as Window & {
      setTimeout: Window['setTimeout'];
      queueMicrotask: Window['queueMicrotask'];
    };
    testWindow.setTimeout = globalThis.setTimeout.bind(globalThis);
    testWindow.queueMicrotask = globalThis.queueMicrotask.bind(globalThis);

    const { document: testDocument } = testWindow;
    const rootA = testDocument.createElement('section');
    const buttonA = testDocument.createElement('button');
    rootA.appendChild(buttonA);
    const rootB = testDocument.createElement('section');
    testDocument.body.append(rootA, rootB);

    buttonA.addEventListener('click', () => {
      testWindow.setTimeout(() => undefined, 0);
    });

    installMainWorldRecorder(testWindow);

    rootA.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-a' },
      })
    );

    buttonA.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

    rootB.dispatchEvent(
      new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
        bubbles: true,
        composed: true,
        detail: { activationToken: 'activation-b' },
      })
    );

    await new Promise((resolve) => setTimeout(resolve, 0));

    const snapshot = getFlowSnapshot(testWindow);
    expect(snapshot.nodes).toEqual([]);
    expect(snapshot.edges).toEqual([]);
  });
});
