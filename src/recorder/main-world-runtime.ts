import {
  MAIN_WORLD_MESSAGE_SOURCE,
  ROOT_CAPTURE_ACTIVATE_EVENT,
} from '@/shared/recorder-protocol';
import { collectObservedRoots } from './core/node-registry';
import { installMainWorldRecorderRuntime as installRuntime } from './core/recording-window';

export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT, collectObservedRoots };
export { installRuntime as installMainWorldRecorderRuntime };

export function installMainWorldRecorder(targetWindow: Window = window): void {
  installRuntime(targetWindow);
}
