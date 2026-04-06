import {
  MAIN_WORLD_MESSAGE_SOURCE,
  ROOT_CAPTURE_ACTIVATE_EVENT,
} from '@/shared/recorder-protocol';
import { collectObservedRoots } from './core/node-registry';
import {
  installMainWorldRecorderRuntime,
  MAIN_WORLD_RECORDER_RUNTIME_SOURCE,
} from './core/recording-window';

export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT, collectObservedRoots };
export { MAIN_WORLD_RECORDER_RUNTIME_SOURCE };

type MainWorldRuntimeInstaller = (targetWindow?: Window) => void;

declare global {
  var __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__: MainWorldRuntimeInstaller | undefined;
}

globalThis.__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__ = installMainWorldRecorderRuntime;

export function installMainWorldRecorder(
  targetWindowOrRuntimeSource: Window | string = window,
  runtimeSource?: string
): void {
  const targetWindow =
    typeof targetWindowOrRuntimeSource === 'string' ? window : targetWindowOrRuntimeSource;
  const resolvedRuntimeSource =
    typeof targetWindowOrRuntimeSource === 'string'
      ? targetWindowOrRuntimeSource
      : runtimeSource;
  let runtimeInstaller: MainWorldRuntimeInstaller | undefined;

  if (resolvedRuntimeSource) {
    runtimeInstaller = new Function(resolvedRuntimeSource)() as MainWorldRuntimeInstaller;
    (
      globalThis as typeof globalThis & {
        __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__?: MainWorldRuntimeInstaller;
      }
    ).__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__ = runtimeInstaller;
  } else {
    runtimeInstaller = (
      globalThis as typeof globalThis & {
        __SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__?: MainWorldRuntimeInstaller;
      }
    ).__SHARINGAN_INSTALL_MAIN_WORLD_RECORDER__;
  }

  runtimeInstaller?.(targetWindow);
}
