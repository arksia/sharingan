import type { ExtensionMessage, MessageType } from './types';

export async function sendToBackground<T = unknown, R = unknown>(
  type: MessageType,
  payload?: T
): Promise<R> {
  return chrome.runtime.sendMessage({ type, payload } satisfies ExtensionMessage<T>) as Promise<R>;
}

export async function sendToTab<T = unknown, R = unknown>(
  tabId: number,
  type: MessageType,
  payload?: T
): Promise<R> {
  return chrome.tabs.sendMessage(
    tabId,
    { type, payload, tabId } satisfies ExtensionMessage<T>
  ) as Promise<R>;
}

export async function sendToActiveTab<T = unknown, R = unknown>(
  type: MessageType,
  payload?: T
): Promise<R> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('No active tab found');
  }

  return sendToTab(tab.id, type, payload);
}

export function onMessage<T = unknown>(
  callback: (
    message: ExtensionMessage<T>,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ) => boolean | void | Promise<unknown>
): () => void {
  const listener = (message: unknown, sender: chrome.runtime.MessageSender, sendResponse: (response?: unknown) => void) => {
    const result = callback(message as ExtensionMessage<T>, sender, sendResponse);

    if (result instanceof Promise) {
      result
        .then((value) => sendResponse(value))
        .catch((error: unknown) => {
          console.error('[Sharingan] Message handler failed:', error);
          sendResponse({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        });
      return true;
    }

    return result;
  };

  chrome.runtime.onMessage.addListener(listener);

  return () => {
    chrome.runtime.onMessage.removeListener(listener);
  };
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
