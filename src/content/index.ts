import { onMessage, sendToBackground } from '@/shared/messaging';
import type { CommandResponse, RootSelectionPayload } from '@/shared/types';
import { ElementPicker } from './element-picker';

let picker: ElementPicker | null = null;

function stopTargetSelection(): void {
  picker?.disable();
  picker = null;
}

function startTargetSelection(): void {
  stopTargetSelection();

  picker = new ElementPicker();
  picker.onPick(async (selection: RootSelectionPayload) => {
    stopTargetSelection();

    try {
      await sendToBackground<RootSelectionPayload, CommandResponse>('TARGET_SELECTED', selection);
    } catch (error) {
      console.error('[Sharingan] Failed to report selected root:', error);
    }
  });
  picker.enable();
}

console.info('[Sharingan] Content bridge loaded');

onMessage(async (message) => {
  switch (message.type) {
    case 'ENTER_TARGET_SELECTION':
      startTargetSelection();
      return { success: true };

    case 'EXIT_TARGET_SELECTION':
    case 'STOP_SESSION':
      stopTargetSelection();
      return { success: true };

    default:
      return;
  }
});
