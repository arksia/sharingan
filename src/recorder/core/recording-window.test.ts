// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { createRecordingWindowRuntime } from './recording-window';

function createTestWindow(): Window {
  const testDocument = document.implementation.createHTMLDocument('test');
  return {
    document: testDocument,
    postMessage: vi.fn(),
    getComputedStyle: window.getComputedStyle.bind(window),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    queueMicrotask: globalThis.queueMicrotask.bind(globalThis),
  } as unknown as Window;
}

describe('createRecordingWindowRuntime', () => {
  it('composes helper installers during setup', () => {
    const testWindow = createTestWindow();
    const installSchedulerInstrumentation = vi.fn();
    const installDomInstrumentation = vi.fn();
    const createDomInstrumentation = vi.fn(() => ({
      install: installDomInstrumentation,
      hydrateDetachedStylesheets: vi.fn(),
      installMutationObserver: vi.fn(),
      stopMutationObserver: vi.fn(),
      uninstall: vi.fn(),
    }));

    const runtime = createRecordingWindowRuntime(
      testWindow,
      {},
      {
        installSchedulerInstrumentation,
        createDomInstrumentation,
      }
    );

    runtime.install();

    expect(installSchedulerInstrumentation).toHaveBeenCalledTimes(1);
    expect(createDomInstrumentation).toHaveBeenCalledTimes(1);
    expect(installDomInstrumentation).toHaveBeenCalledTimes(1);
  });
});
