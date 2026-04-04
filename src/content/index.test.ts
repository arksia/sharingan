// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const onMessageMock = vi.fn();
const sendToBackgroundMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@/shared/messaging', () => ({
  generateId: vi.fn(() => 'activation-1'),
  onMessage: onMessageMock,
  sendToBackground: sendToBackgroundMock,
}));

vi.mock('./element-picker', () => ({
  ElementPicker: vi.fn().mockImplementation(() => ({
    onPick: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
  })),
}));

describe('content recorder forwarding', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    onMessageMock.mockReturnValue(vi.fn());
    window.document.body.innerHTML = '';

    await import('./index');
  });

  it('forwards recorder messages without requiring a selected-root token match', async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: {
          source: 'sharingan:main-world',
          type: 'RECORDER_ROOT_EVENTS',
          payload: {
            activationToken: 'token-stale',
            rootEvents: [],
            contexts: [],
          },
        },
      })
    );

    await Promise.resolve();

    expect(sendToBackgroundMock).toHaveBeenCalledWith('RECORDER_ROOT_EVENTS', {
      activationToken: 'token-stale',
      rootEvents: [],
      contexts: [],
    });
  });
});
