export type RecorderAttribution = 'direct' | 'inferred' | 'unresolved';

export interface AttributionResolution {
  attribution: RecorderAttribution;
  causeIds: string[];
}

export interface RecorderAttributionState {
  activationToken: string;
  rootEventId: string;
  contextId: string;
}

export function resolveAttribution(
  causeIds: string[],
  mode: RecorderAttribution
): AttributionResolution {
  if (mode === 'unresolved') {
    return {
      attribution: 'unresolved',
      causeIds: [],
    };
  }

  return {
    attribution: mode,
    causeIds,
  };
}

export const ATTRIBUTION_ENGINE_RUNTIME_SOURCE = resolveAttribution.toString();
