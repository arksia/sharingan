import type { Message, MessageType } from './types';

/**
 * 发送消息到 Background Service Worker
 */
export async function sendToBackground<T = unknown, R = unknown>(
  type: MessageType,
  payload?: T
): Promise<R> {
  const message: Message<T> = { type, payload };
  return chrome.runtime.sendMessage(message);
}

/**
 * 发送消息到指定 Tab 的 Content Script
 */
export async function sendToTab<T = unknown, R = unknown>(
  tabId: number,
  type: MessageType,
  payload?: T
): Promise<R> {
  const message: Message<T> = { type, payload, tabId };
  return chrome.tabs.sendMessage(tabId, message);
}

/**
 * 发送消息到当前激活的 Tab
 */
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

/**
 * 监听消息
 */
export function onMessage<T = unknown>(
  callback: (
    message: Message<T>,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ) => boolean | void | Promise<unknown>
): void {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const result = callback(message as Message<T>, sender, sendResponse);
    
    // 如果返回 Promise，自动处理异步响应
    if (result instanceof Promise) {
      result.then(sendResponse).catch(console.error);
      return true; // 保持消息通道开放
    }
    
    return result;
  });
}

/**
 * 生成唯一 ID
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}
