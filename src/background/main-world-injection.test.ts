import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  ensureMainWorldRecorder,
  MAIN_WORLD_RECORDER_ENTRY_FILE,
} from './main-world-injection';

describe('ensureMainWorldRecorder', () => {
  beforeEach(() => {
    Object.assign(globalThis, {
      chrome: {
        scripting: {
          executeScript: vi.fn().mockResolvedValue(undefined),
        },
      },
    });
  });

  it('injects the standalone main-world bundle into the page main world', async () => {
    await ensureMainWorldRecorder(12);

    expect(chrome.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 12 },
      world: 'MAIN',
      files: [MAIN_WORLD_RECORDER_ENTRY_FILE],
    });
  });
});
