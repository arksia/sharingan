import { describe, expect, it } from 'vitest';
import { createEmptyRecordingWindow } from './flow-types';

describe('createEmptyRecordingWindow', () => {
  it('creates an empty recording window with stable defaults', () => {
    const window = createEmptyRecordingWindow({
      windowId: 'window-1',
      sessionId: 'session-1',
      rootNodeId: 'node-1',
      rootLabel: 'section#app',
      selectorPreview: 'body > section#app',
      startedAt: 100,
    });

    expect(window).toEqual({
      windowId: 'window-1',
      sessionId: 'session-1',
      startedAt: 100,
      scope: {
        rootNodeId: 'node-1',
        rootLabel: 'section#app',
        selectorPreview: 'body > section#app',
      },
      domTree: {
        nodeId: 'node-1',
        label: 'section#app',
        children: [],
        markers: [],
      },
      frames: [],
      nodes: [],
      edges: [],
    });
  });
});
