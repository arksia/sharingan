import { onMessage, sendToTab } from '@/shared/messaging';
import { persistRecordingWindowUpdate } from './recording-window';
import {
  createComputedStyleDiffRecords,
  createExecutionContextRecords,
  createMutationRecords,
  createObservedRootRecords,
  createRootEventRecords,
  createStyleChangeRecords,
  createStylesheetRuleChangeRecords,
} from './recording';
import {
  ensureMainWorldRecorder,
} from './main-world-injection';
import { sessionStore } from '@/shared/session-store';
import type {
  CommandResponse,
  RecorderComputedStyleDiffsPayload,
  RecorderObservedRootsPayload,
  RecorderContextsPayload,
  RecorderMutationsPayload,
  RecorderRootEventsPayload,
  RecorderStyleChangesPayload,
  RecorderStylesheetRuleChangesPayload,
  RecorderWindowUpdatePayload,
  RootCaptureActivationPayload,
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

let pendingWindowBroadcast: Promise<void> | null = null;

function scheduleWindowBroadcast(): void {
  if (pendingWindowBroadcast) {
    return;
  }

  pendingWindowBroadcast = Promise.resolve()
    .then(() => broadcastStatus())
    .finally(() => {
      pendingWindowBroadcast = null;
    });
}

function isFailedCommandResponse(value: unknown): value is CommandResponse {
  return (
    !!value &&
    typeof value === 'object' &&
    'success' in value &&
    (value as { success?: unknown }).success === false
  );
}

function hasMatchingActivationToken(
  session: SessionRecord | null,
  activationToken: string | undefined
): session is SessionRecord {
  return (
    !!session &&
    session.status === 'recording' &&
    !!activationToken &&
    session.activationToken === activationToken
  );
}

function createFrameId(): string {
  return `frame-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function captureRecordingWindowFrame(
  session: SessionRecord | null,
  sourceNodeId?: string
): Promise<void> {
  if (
    !session ||
    session.status !== 'recording' ||
    !session.recordingWindowId
  ) {
    return;
  }

  try {
    const imageUrl = await chrome.tabs.captureVisibleTab({
      format: 'jpeg',
      quality: 60,
    });
    if (!imageUrl) {
      return;
    }

    await sessionStore.appendWindowFrames(session.recordingWindowId, [
      {
        frameId: createFrameId(),
        timestamp: Date.now(),
        imageUrl,
        sourceNodeId,
      },
    ]);
  } catch (error) {
    console.warn('[Sharingan] Failed to capture recording frame:', error);
  }
}

console.info('[Sharingan] Background shell loaded');

onMessage(async (message) => {
  switch (message.type) {
    case 'REQUEST_TARGET_SELECTION': {
      const tabId = await getActiveTabId();
      if (!tabId) {
        return {
          success: false,
          error: 'No active tab found.',
        } satisfies CommandResponse;
      }

      const session = await sessionStore.beginSelection(tabId);

      try {
        await sendToTab(tabId, 'ENTER_TARGET_SELECTION');
      } catch (error) {
        await sessionStore.stopCurrent();
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Refresh the page and try again.',
        } satisfies CommandResponse;
      }

      await broadcastStatus();

      return {
        success: true,
        session,
      } satisfies CommandResponse<SessionRecord>;
    }

    case 'TARGET_SELECTED': {
      const selection = message.payload as RootSelectionPayload;
      if (!selection.activationToken) {
        return {
          success: false,
          error: 'Selected root is missing an activation token.',
        } satisfies CommandResponse;
      }

      const session = await sessionStore.setSelectedRoot(selection);
      if (!session) {
        return {
          success: false,
          error: 'No pending selection session found.',
        } satisfies CommandResponse;
      }

      const standbySession = await sessionStore.setStandby();

      await broadcastStatus();

      return {
        success: true,
        session: standbySession ?? session,
      } satisfies CommandResponse<SessionRecord>;
    }

    case 'START_RECORDING': {
      const session = await sessionStore.getCurrent();
      if (!session || session.status !== 'standby' || !session.activationToken) {
        return {
          success: false,
          error: 'No standby target is ready for recording.',
        } satisfies CommandResponse;
      }

      const recordingSession = await sessionStore.startRecording();

      try {
        await ensureMainWorldRecorder(session.tabId);
        const activationResponse = await sendToTab<RootCaptureActivationPayload, CommandResponse>(
          session.tabId,
          'ACTIVATE_ROOT_CAPTURE',
          {
            activationToken: session.activationToken,
          }
        );
        if (isFailedCommandResponse(activationResponse)) {
          await sessionStore.setStandby();
          await broadcastStatus();

          return {
            success: false,
            error: activationResponse.error ?? 'Failed to activate the selected root on the page.',
          } satisfies CommandResponse;
        }
      } catch (error) {
        await sessionStore.setStandby();
        await broadcastStatus();

        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : 'Failed to inject the recorder into the target page.',
        } satisfies CommandResponse;
      }

      await captureRecordingWindowFrame(recordingSession ?? session);
      await broadcastStatus();

      return {
        success: true,
        session: recordingSession ?? session,
      } satisfies CommandResponse<SessionRecord>;
    }

    case 'RECORDER_READY': {
      await sessionStore.markRecorderBootstrapped(
        (message.payload as RootCaptureActivationPayload | undefined)?.activationToken
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_OBSERVED_ROOTS': {
      const payload = message.payload as RecorderObservedRootsPayload;
      const session = await sessionStore.getCurrent();
      if (!hasMatchingActivationToken(session, payload.activationToken) || payload.observedRoots.length === 0) {
        return { success: true } satisfies CommandResponse;
      }

      // Normalize page-side drafts before persisting them.
      await sessionStore.appendObservedRoots(
        createObservedRootRecords(session.sessionId, payload.observedRoots)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_WINDOW_UPDATE': {
      const payload = message.payload as RecorderWindowUpdatePayload;
      const session = await sessionStore.getCurrent();

      const handled = await persistRecordingWindowUpdate({
        payload,
        session,
        sessionStore,
      });
      if (handled) {
        await captureRecordingWindowFrame(
          session,
          payload.nodes[payload.nodes.length - 1]?.id
        );
        scheduleWindowBroadcast();
      }

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_ROOT_EVENTS': {
      const payload = message.payload as RecorderRootEventsPayload;
      const session = await sessionStore.getCurrent();
      if (
        !hasMatchingActivationToken(session, payload.activationToken) ||
        (payload.rootEvents.length === 0 && payload.contexts.length === 0)
      ) {
        return { success: true } satisfies CommandResponse;
      }

      await sessionStore.appendRootEvents(
        createRootEventRecords(session.sessionId, payload.rootEvents)
      );
      await sessionStore.appendExecutionContexts(
        createExecutionContextRecords(session.sessionId, payload.contexts)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_CONTEXTS': {
      const payload = message.payload as RecorderContextsPayload;
      const session = await sessionStore.getCurrent();
      if (!hasMatchingActivationToken(session, payload.activationToken) || payload.contexts.length === 0) {
        return { success: true } satisfies CommandResponse;
      }

      await sessionStore.appendExecutionContexts(
        createExecutionContextRecords(session.sessionId, payload.contexts)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_MUTATIONS': {
      const payload = message.payload as RecorderMutationsPayload;
      const session = await sessionStore.getCurrent();
      if (!hasMatchingActivationToken(session, payload.activationToken) || payload.mutations.length === 0) {
        return { success: true } satisfies CommandResponse;
      }

      await sessionStore.appendMutations(
        createMutationRecords(session.sessionId, payload.mutations)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_STYLE_CHANGES': {
      const payload = message.payload as RecorderStyleChangesPayload;
      const session = await sessionStore.getCurrent();
      if (!hasMatchingActivationToken(session, payload.activationToken) || payload.styleChanges.length === 0) {
        return { success: true } satisfies CommandResponse;
      }

      await sessionStore.appendStyleChanges(
        createStyleChangeRecords(session.sessionId, payload.styleChanges)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_STYLESHEET_RULE_CHANGES': {
      const payload = message.payload as RecorderStylesheetRuleChangesPayload;
      const session = await sessionStore.getCurrent();
      if (
        !hasMatchingActivationToken(session, payload.activationToken) ||
        payload.stylesheetRuleChanges.length === 0
      ) {
        return { success: true } satisfies CommandResponse;
      }

      await sessionStore.appendStylesheetRuleChanges(
        createStylesheetRuleChangeRecords(session.sessionId, payload.stylesheetRuleChanges)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
    }

    case 'RECORDER_COMPUTED_STYLE_DIFFS': {
      const payload = message.payload as RecorderComputedStyleDiffsPayload;
      const session = await sessionStore.getCurrent();
      if (!hasMatchingActivationToken(session, payload.activationToken) || payload.diffs.length === 0) {
        return { success: true } satisfies CommandResponse;
      }

      await sessionStore.appendComputedStyleDiffs(
        createComputedStyleDiffRecords(session.sessionId, payload.diffs)
      );
      await broadcastStatus();

      return {
        success: true,
      } satisfies CommandResponse;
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
