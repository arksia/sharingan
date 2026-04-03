import type {
  RecorderObservedRootsPayload,
  RecorderReadyPayload,
} from './types';

export const ROOT_CAPTURE_ACTIVATE_EVENT = 'sharingan:activate-root-capture';
export const MAIN_WORLD_MESSAGE_SOURCE = 'sharingan:main-world';

export type MainWorldRecorderMessage =
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_READY';
      payload: RecorderReadyPayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_OBSERVED_ROOTS';
      payload: RecorderObservedRootsPayload;
    };

export function isMainWorldRecorderMessage(value: unknown): value is MainWorldRecorderMessage {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const message = value as Record<string, unknown>;
  if (message.source !== MAIN_WORLD_MESSAGE_SOURCE) {
    return false;
  }

  return (
    message.type === 'RECORDER_READY' ||
    message.type === 'RECORDER_OBSERVED_ROOTS'
  );
}
