// @vitest-environment jsdom

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const onMessageMock = vi.fn();
const sendToBackgroundMock = vi.fn().mockResolvedValue(undefined);
const pickerEnableMock = vi.fn();
const pickerDisableMock = vi.fn();
let pickHandler: ((result: { element: Element; selection: { label: string; selectorPreview: string } }) => void) | null =
  null;
let runtimeMessageHandler:
  | ((message: { type: string; payload?: unknown }) => Promise<unknown> | unknown)
  | null = null;

vi.mock('@/shared/messaging', () => ({
  generateId: vi.fn(() => 'activation-1'),
  onMessage: onMessageMock,
  sendToBackground: sendToBackgroundMock,
}));

vi.mock('./element-picker', () => ({
  ElementPicker: class MockElementPicker {
    onPick(callback: typeof pickHandler): void {
      pickHandler = callback;
    }

    enable = pickerEnableMock;
    disable = pickerDisableMock;
  },
}));

describe('content recorder forwarding', () => {
  beforeAll(async () => {
    vi.resetModules();
    onMessageMock.mockImplementation((callback) => {
      runtimeMessageHandler = callback;
      return vi.fn();
    });
    window.document.body.innerHTML = '';
    await import('./index');
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    pickHandler = null;
    if (runtimeMessageHandler) {
      await runtimeMessageHandler({ type: 'STOP_SESSION' });
      await runtimeMessageHandler({ type: 'EXIT_TARGET_SELECTION' });
    }
  });

  async function dispatchRuntimeMessage(type: string, payload?: unknown): Promise<unknown> {
    if (!runtimeMessageHandler) {
      throw new Error('Runtime message handler is not registered');
    }

    return runtimeMessageHandler({ type, payload });
  }

  async function selectAndActivateRoot(): Promise<void> {
    await dispatchRuntimeMessage('ENTER_TARGET_SELECTION');
    const root = document.createElement('div');
    root.className = 'hero';
    document.body.appendChild(root);

    if (!pickHandler) {
      throw new Error('Picker callback is not registered');
    }

    pickHandler({
      element: root,
      selection: {
        label: 'div.hero',
        selectorPreview: 'div.hero',
      },
    });
    await Promise.resolve();

    await dispatchRuntimeMessage('ACTIVATE_ROOT_CAPTURE', {
      activationToken: 'activation-1',
    });
  }

  it('does not forward recorder messages before activation', async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          source: 'sharingan:main-world',
          type: 'RECORDER_WINDOW_UPDATE',
          payload: {
            activationToken: 'token-stale',
            nodes: [],
            edges: [],
          },
        },
      })
    );

    await Promise.resolve();

    expect(sendToBackgroundMock).not.toHaveBeenCalled();
  });

  it('forwards recorder messages only when activation token matches', async () => {
    await selectAndActivateRoot();
    sendToBackgroundMock.mockClear();

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          source: 'sharingan:main-world',
          type: 'RECORDER_WINDOW_UPDATE',
          payload: {
            activationToken: 'activation-stale',
            nodes: [],
            edges: [],
          },
        },
      })
    );

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          source: 'sharingan:main-world',
          type: 'RECORDER_WINDOW_UPDATE',
          payload: {
            activationToken: 'activation-1',
            nodes: [],
            edges: [],
          },
        },
      })
    );

    await Promise.resolve();

    expect(sendToBackgroundMock).toHaveBeenCalledTimes(1);
    expect(sendToBackgroundMock).toHaveBeenCalledWith('RECORDER_WINDOW_UPDATE', {
      activationToken: 'activation-1',
      nodes: [],
      edges: [],
    });
  });

  it('stops forwarding recorder messages after stop session', async () => {
    await selectAndActivateRoot();
    sendToBackgroundMock.mockClear();

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          source: 'sharingan:main-world',
          type: 'RECORDER_WINDOW_UPDATE',
          payload: {
            activationToken: 'activation-1',
            nodes: [],
            edges: [],
          },
        },
      })
    );
    await Promise.resolve();
    expect(sendToBackgroundMock).toHaveBeenCalledTimes(1);

    sendToBackgroundMock.mockClear();
    await dispatchRuntimeMessage('STOP_SESSION');

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          source: 'sharingan:main-world',
          type: 'RECORDER_WINDOW_UPDATE',
          payload: {
            activationToken: 'activation-1',
            nodes: [],
            edges: [],
          },
        },
      })
    );

    await Promise.resolve();
    expect(sendToBackgroundMock).not.toHaveBeenCalled();
  });
});
