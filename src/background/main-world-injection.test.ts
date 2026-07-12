// @vitest-environment jsdom

import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  ensureMainWorldRecorder,
  MAIN_WORLD_RECORDER_ENTRY_FILE,
  MAIN_WORLD_RECORDER_SCRIPT_ATTRIBUTE,
} from './main-world-injection';

describe('ensureMainWorldRecorder', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    Object.assign(globalThis, {
      chrome: {
        runtime: {
          getURL: vi.fn((path: string) => `chrome-extension://test/${path}`),
        },
        scripting: {
          executeScript: vi.fn().mockResolvedValue(undefined),
        },
      },
    });
  });

  it('injects the standalone main-world bundle through a module script in the page main world', async () => {
    await ensureMainWorldRecorder(12);

    expect(chrome.runtime.getURL).toHaveBeenCalledWith(MAIN_WORLD_RECORDER_ENTRY_FILE);

    const call = vi.mocked(chrome.scripting.executeScript).mock.calls[0]?.[0];
    expect(call).toMatchObject({
      target: { tabId: 12 },
      world: 'MAIN',
      args: [
        'chrome-extension://test/assets/main-world.js',
        MAIN_WORLD_RECORDER_SCRIPT_ATTRIBUTE,
      ],
    });
    expect(call?.func).toEqual(expect.any(Function));

    const installModuleScript = call?.func as ((entryUrl: string, attributeName: string) => void) | undefined;
    expect(installModuleScript).toBeDefined();

    installModuleScript?.(
      'chrome-extension://test/assets/main-world.js',
      MAIN_WORLD_RECORDER_SCRIPT_ATTRIBUTE
    );

    const script = document.head.querySelector(`script[${MAIN_WORLD_RECORDER_SCRIPT_ATTRIBUTE}]`);
    expect(script).not.toBeNull();
    expect(script?.getAttribute('type')).toBe('module');
    expect(script?.getAttribute('src')).toBe('chrome-extension://test/assets/main-world.js');
  });
});
