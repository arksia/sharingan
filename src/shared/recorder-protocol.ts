import type {
  RecorderComputedStyleDiffsPayload,
  RecorderContextsPayload,
  RecorderMutationsPayload,
  RecorderObservedRootsPayload,
  RecorderReadyPayload,
  RecorderRootEventsPayload,
  RecorderStyleChangesPayload,
  RecorderStylesheetRuleChangesPayload,
  RecorderWindowUpdatePayload,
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
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_WINDOW_UPDATE';
      payload: RecorderWindowUpdatePayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_ROOT_EVENTS';
      payload: RecorderRootEventsPayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_CONTEXTS';
      payload: RecorderContextsPayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_MUTATIONS';
      payload: RecorderMutationsPayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_STYLE_CHANGES';
      payload: RecorderStyleChangesPayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_COMPUTED_STYLE_DIFFS';
      payload: RecorderComputedStyleDiffsPayload;
    }
  | {
      source: typeof MAIN_WORLD_MESSAGE_SOURCE;
      type: 'RECORDER_STYLESHEET_RULE_CHANGES';
      payload: RecorderStylesheetRuleChangesPayload;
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
    message.type === 'RECORDER_OBSERVED_ROOTS' ||
    message.type === 'RECORDER_WINDOW_UPDATE' ||
    message.type === 'RECORDER_ROOT_EVENTS' ||
    message.type === 'RECORDER_CONTEXTS' ||
    message.type === 'RECORDER_MUTATIONS' ||
    message.type === 'RECORDER_STYLE_CHANGES' ||
    message.type === 'RECORDER_COMPUTED_STYLE_DIFFS' ||
    message.type === 'RECORDER_STYLESHEET_RULE_CHANGES'
  );
}
