import { onMessage, generateId } from '@/shared/messaging';
import { storage } from '@/shared/storage';
import type { Message, RecordingSession, RecordingStatus, DOMTreeNode } from '@/shared/types';

/** 当前活跃的录制会话 */
let activeSession: RecordingSession | null = null;
/** 当前录制的 Tab ID */
let activeTabId: number | null = null;

/**
 * 初始化 Background Service Worker
 */
console.log('[Sharingan] Background Service Worker started');

/**
 * 获取当前活动的 Tab ID
 */
async function getActiveTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

/**
 * 监听消息
 */
onMessage(async (message: Message, sender, sendResponse) => {
  // 优先使用 sender.tab.id（来自 Content Script），否则获取当前活动 tab
  let tabId = sender.tab?.id;

  switch (message.type) {
    case 'START_RECORDING': {
      if (activeSession) {
        sendResponse({ success: false, error: 'Already recording' });
        return true;
      }

      // 获取当前活动的 tab
      tabId = await getActiveTabId();
      if (!tabId) {
        sendResponse({ success: false, error: '无法获取当前页面' });
        return true;
      }
      
      activeTabId = tabId;

      activeSession = {
        id: generateId(),
        status: 'selecting',
        startTime: Date.now(),
        events: [],
        domChanges: [],
        styleChanges: [],
        animations: [],
      };

      await storage.createSession(activeSession);
      
      // 通知 Content Script 开始元素选择
      try {
        await chrome.tabs.sendMessage(tabId, { type: 'SELECT_ELEMENT' });
        console.log('[Sharingan] Sent SELECT_ELEMENT to tab:', tabId);
      } catch (err) {
        console.error('[Sharingan] Failed to send message to content script:', err);
        activeSession = null;
        activeTabId = null;
        sendResponse({ success: false, error: '请刷新页面后重试' });
        return true;
      }

      sendResponse({ success: true, sessionId: activeSession.id });
      return true;
    }

    case 'ELEMENT_SELECTED': {
      if (!activeSession) {
        sendResponse({ success: false, error: 'No active session' });
        return true;
      }

      const { selector } = message.payload as { selector: string };
      activeSession.targetSelector = selector;
      activeSession.status = 'recording';
      
      await storage.updateSession(activeSession.id, {
        targetSelector: selector,
        status: 'recording',
      });

      // 通知 Content Script 开始录制（使用保存的 activeTabId 或 sender 的 tabId）
      const targetTabId = tabId || activeTabId;
      if (targetTabId) {
        chrome.tabs.sendMessage(targetTabId, {
          type: 'START_RECORDING',
          payload: { selector },
        });
      }

      // 广播状态变化
      broadcastStatus('recording');
      
      sendResponse({ success: true });
      return true;
    }

    case 'STOP_RECORDING': {
      if (!activeSession) {
        sendResponse({ success: false, error: 'No active session' });
        return true;
      }

      activeSession.status = 'idle';
      activeSession.endTime = Date.now();
      
      await storage.updateSession(activeSession.id, {
        status: 'idle',
        endTime: activeSession.endTime,
      });

      // 通知 Content Script 停止录制
      const targetTabId = tabId || activeTabId;
      if (targetTabId) {
        chrome.tabs.sendMessage(targetTabId, { type: 'STOP_RECORDING' });
      }

      const result = { sessionId: activeSession.id };
      activeSession = null;
      activeTabId = null;
      
      broadcastStatus('idle');
      
      sendResponse({ success: true, ...result });
      return true;
    }

    case 'DOM_CHANGE': {
      if (!activeSession || activeSession.status !== 'recording') {
        return;
      }

      const change = message.payload;
      await storage.addDOMChange(activeSession.id, change as any);
      activeSession.domChanges.push(change as any);
      return;
    }

    case 'STYLE_CHANGE': {
      if (!activeSession || activeSession.status !== 'recording') {
        return;
      }

      const change = message.payload;
      await storage.addStyleChange(activeSession.id, change as any);
      activeSession.styleChanges.push(change as any);
      return;
    }

    case 'EVENT_TRACKED': {
      if (!activeSession || activeSession.status !== 'recording') {
        return;
      }

      const event = message.payload;
      await storage.addEvent(activeSession.id, event as any);
      activeSession.events.push(event as any);
      return;
    }

    case 'DOM_TREE_SNAPSHOT': {
      if (!activeSession) {
        return;
      }

      const { domTree } = message.payload as { domTree: DOMTreeNode };
      activeSession.domTree = domTree;
      await storage.updateDOMTree(activeSession.id, domTree);
      console.log('[Sharingan] DOM tree snapshot saved');
      return;
    }

    case 'GET_RECORDING_DATA': {
      if (!activeSession) {
        sendResponse({ session: null, status: 'idle' });
        return true;
      }

      sendResponse({
        session: activeSession,
        status: activeSession.status,
      });
      return true;
    }

    default:
      return;
  }
});

/**
 * 广播状态变化到所有相关页面
 */
function broadcastStatus(status: RecordingStatus) {
  chrome.runtime.sendMessage({
    type: 'RECORDING_DATA',
    payload: { status, session: activeSession },
  }).catch(() => {
    // Popup 可能已关闭，忽略错误
  });
}

/**
 * 监听扩展安装/更新
 */
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[Sharingan] Extension installed');
  } else if (details.reason === 'update') {
    console.log('[Sharingan] Extension updated');
  }
});
