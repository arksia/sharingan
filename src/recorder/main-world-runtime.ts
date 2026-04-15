import {
  MAIN_WORLD_MESSAGE_SOURCE,
  ROOT_CAPTURE_ACTIVATE_EVENT,
} from '@/shared/recorder-protocol';
import { collectObservedRoots } from './core/node-registry';
import { createRecordingWindowRuntime, type RecordingWindowRuntime } from './core/recording-window';

export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT, collectObservedRoots };
export type { RecordingWindowRuntime };

type MainWorldRecorderWindow = Window & {
  __SHARINGAN_MAIN_WORLD_RECORDER__?: {
    document?: Document;
    installed?: boolean;
    runtime?: RecordingWindowRuntime;
  };
};

export function createMainWorldRecorderRuntime(targetWindow: Window = window): RecordingWindowRuntime {
  return createRecordingWindowRuntime(targetWindow, {
    mainWorldMessageSource: MAIN_WORLD_MESSAGE_SOURCE,
    rootCaptureActivateEvent: ROOT_CAPTURE_ACTIVATE_EVENT,
  });
}

export function installOrReplaceMainWorldRecorderRuntime(
  targetWindow: Window = window
): RecordingWindowRuntime {
  const recorderWindow = targetWindow as MainWorldRecorderWindow;
  const existingRecorder = recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__;
  existingRecorder?.runtime?.dispose();

  if (
    !existingRecorder?.runtime &&
    existingRecorder?.installed &&
    existingRecorder.document === targetWindow.document
  ) {
    return {
      install(): void {},
      activate(): void {},
      deactivate(): void {},
      dispose(): void {},
    };
  }

  const runtime = createMainWorldRecorderRuntime(targetWindow);
  runtime.install();
  return runtime;
}

export function installMainWorldRecorderRuntime(targetWindow: Window = window): void {
  installOrReplaceMainWorldRecorderRuntime(targetWindow);
}

export function installMainWorldRecorder(targetWindow: Window = window): void {
  installMainWorldRecorderRuntime(targetWindow);
}
