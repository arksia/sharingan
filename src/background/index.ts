import { onMessage, sendToTab } from '@/shared/messaging';
import { sessionStore } from '@/shared/session-store';
import type {
  CommandResponse,
  RootSelectionPayload,
  SessionRecord,
  SessionStatusSnapshot,
} from '@/shared/types';

async function getActiveTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

async function broadcastStatus(): Promise<void> {
  const snapshot = await sessionStore.getSnapshot();

  await chrome.runtime
    .sendMessage({
      type: 'SESSION_STATUS',
      payload: snapshot,
    })
    .catch(() => {
      // Popup or panel may not be open.
    });
}

console.info('[Sharingan] Background shell loaded');

onMessage(async (message) => {
  switch (message.type) {
    case 'REQUEST_TARGET_SELECTION': {
      const tabId = await getActiveTabId();
      if (!tabId) {
        return { success: false, error: '找不到当前活动标签页' } satisfies CommandResponse;
      }

      const session = await sessionStore.beginSelection(tabId);

      try {
        await sendToTab(tabId, 'ENTER_TARGET_SELECTION');
      } catch (error) {
        await sessionStore.stopCurrent();
        return {
          success: false,
          error: error instanceof Error ? error.message : '请刷新页面后重试',
        } satisfies CommandResponse;
      }

      await broadcastStatus();

      return {
        success: true,
        session,
      } satisfies CommandResponse<SessionRecord>;
    }

    case 'TARGET_SELECTED': {
      const session = await sessionStore.setSelectedRoot(message.payload as RootSelectionPayload);
      if (!session) {
        return { success: false, error: '当前没有待选择的会话' } satisfies CommandResponse;
      }

      await broadcastStatus();

      return {
        success: true,
        session,
      } satisfies CommandResponse<SessionRecord>;
    }

    case 'STOP_SESSION': {
      const current = await sessionStore.getCurrent();
      if (current?.tabId) {
        await sendToTab(current.tabId, 'EXIT_TARGET_SELECTION').catch(() => {
          // Target tab may already be gone.
        });
      }

      const session = await sessionStore.stopCurrent();
      await broadcastStatus();

      return {
        success: true,
        session: session ?? undefined,
      } satisfies CommandResponse<SessionRecord>;
    }

    case 'GET_SESSION_STATUS':
      return (await sessionStore.getSnapshot()) satisfies SessionStatusSnapshot;

    default:
      return;
  }
});
