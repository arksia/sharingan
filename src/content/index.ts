import { generateId, onMessage, sendToBackground } from '@/shared/messaging';
import { ROOT_CAPTURE_ACTIVATE_EVENT, isMainWorldRecorderMessage } from '@/shared/recorder-protocol';
import type {
  CommandResponse,
  RootCaptureActivationPayload,
  RootSelectionPayload,
} from '@/shared/types';
import { ElementPicker, type PickedElement } from './element-picker';

let picker: ElementPicker | null = null;
let selectedRoot:
  | {
      element: Element;
      selection: RootSelectionPayload;
    }
  | null = null;
let activeActivationToken: string | null = null;
const ROOT_CAPTURE_ACTIVATION_TOKEN_ATTRIBUTE = 'data-sharingan-activation-token';

function stopTargetSelection(): void {
  picker?.disable();
  picker = null;
}

function clearSelectedRoot(): void {
  selectedRoot = null;
}

function clearActiveActivationToken(): void {
  activeActivationToken = null;
}

function activateSelectedRoot(payload: RootCaptureActivationPayload): CommandResponse {
  if (!selectedRoot || selectedRoot.selection.activationToken !== payload.activationToken) {
    return {
      success: false,
      error: 'No activatable target root is available on this page.',
    };
  }

  activeActivationToken = payload.activationToken;

  selectedRoot.element.setAttribute(
    ROOT_CAPTURE_ACTIVATION_TOKEN_ATTRIBUTE,
    payload.activationToken
  );
  selectedRoot.element.dispatchEvent(
    // Reuse the picked element instead of re-querying the page.
    new CustomEvent(ROOT_CAPTURE_ACTIVATE_EVENT, {
      bubbles: true,
      composed: true,
      detail: payload,
    })
  );
  selectedRoot.element.removeAttribute(ROOT_CAPTURE_ACTIVATION_TOKEN_ATTRIBUTE);

  return { success: true };
}

function forwardRecorderMessage(event: MessageEvent): void {
  if (event.source !== window || !isMainWorldRecorderMessage(event.data)) {
    return;
  }

  if (!activeActivationToken || event.data.payload.activationToken !== activeActivationToken) {
    return;
  }

  sendToBackground(event.data.type, event.data.payload).catch((error) => {
    console.error('[Sharingan] Failed to forward recorder message:', error);
  });
}

function startTargetSelection(): void {
  stopTargetSelection();
  clearSelectedRoot();
  clearActiveActivationToken();

  picker = new ElementPicker();
  picker.onPick(async ({ element, selection }: PickedElement) => {
    stopTargetSelection();

    try {
      // The token links the picked element to later page messages.
      const nextSelection = {
        ...selection,
        activationToken: generateId('activation'),
      } satisfies RootSelectionPayload;

      selectedRoot = { element, selection: nextSelection };

      await sendToBackground<RootSelectionPayload, CommandResponse>('TARGET_SELECTED', nextSelection);
    } catch (error) {
      clearSelectedRoot();
      console.error('[Sharingan] Failed to report selected root:', error);
    }
  });
  picker.enable();
}

console.info('[Sharingan] Content bridge loaded');

window.addEventListener('message', forwardRecorderMessage);

onMessage(async (message) => {
  switch (message.type) {
    case 'ENTER_TARGET_SELECTION':
      startTargetSelection();
      return { success: true };

    case 'ACTIVATE_ROOT_CAPTURE':
      return activateSelectedRoot(message.payload as RootCaptureActivationPayload);

    case 'EXIT_TARGET_SELECTION':
      clearSelectedRoot();
      clearActiveActivationToken();
      stopTargetSelection();
      return { success: true };

    case 'STOP_SESSION':
      clearSelectedRoot();
      clearActiveActivationToken();
      stopTargetSelection();
      return { success: true };

    default:
      return;
  }
});
