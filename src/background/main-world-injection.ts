export const MAIN_WORLD_RECORDER_ENTRY_FILE = 'assets/main-world.js';

export async function ensureMainWorldRecorder(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    files: [MAIN_WORLD_RECORDER_ENTRY_FILE],
  });
}
