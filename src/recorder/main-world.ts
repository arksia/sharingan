import type { RootSelectionPayload } from '@/shared/types';

export interface MainWorldRecorderControls {
  activateRoot(selection: RootSelectionPayload): void;
  stop(): void;
}

export function createMainWorldRecorder(): MainWorldRecorderControls {
  return {
    activateRoot(selection: RootSelectionPayload) {
      console.info('[Sharingan] Main World recorder placeholder activated for:', selection.label);
    },
    stop() {
      console.info('[Sharingan] Main World recorder placeholder stopped');
    },
  };
}
