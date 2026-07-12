export const MAIN_WORLD_RECORDER_ENTRY_FILE = 'assets/main-world.js';
export const MAIN_WORLD_RECORDER_SCRIPT_ATTRIBUTE = 'data-sharingan-main-world-recorder';

function installMainWorldRecorderModule(entryUrl: string, attributeName: string): void {
  const targetWindow = window as Window & {
    __SHARINGAN_MAIN_WORLD_RECORDER__?: { installed?: boolean };
  };

  if (targetWindow.__SHARINGAN_MAIN_WORLD_RECORDER__?.installed) {
    return;
  }

  const existingScript = document.querySelector(`script[${attributeName}]`);
  if (existingScript) {
    return;
  }

  const script = document.createElement('script');
  script.type = 'module';
  script.src = entryUrl;
  script.setAttribute(attributeName, entryUrl);
  (document.head ?? document.documentElement).appendChild(script);
}

export async function ensureMainWorldRecorder(tabId: number): Promise<void> {
  const entryUrl = chrome.runtime.getURL(MAIN_WORLD_RECORDER_ENTRY_FILE);

  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: installMainWorldRecorderModule,
    args: [entryUrl, MAIN_WORLD_RECORDER_SCRIPT_ATTRIBUTE],
  });
}
