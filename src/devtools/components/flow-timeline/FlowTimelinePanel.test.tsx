// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionTimelineViewModel } from '@/shared/session-view';
import { FlowTimelinePanel } from './FlowTimelinePanel';

function createTimeline(): SessionTimelineViewModel {
  return {
    title: 'Changes',
    filmstripLabel: 'Filmstrip',
    trackLabel: 'Changes',
    startTimeLabel: '0 ms',
    endTimeLabel: '180 ms',
    durationLabel: '180 ms',
    emptyLabel: 'No changes',
    frames: [
      {
        id: 'frame-1',
        label: 'Start',
        timestamp: 0,
        timestampLabel: '0 ms',
        positionPercent: 12,
        imageUrl: 'data:image/jpeg;base64,frame-1',
      },
    ],
    items: [
      {
        id: 'effect-1',
        kind: 'effect',
        kindLabel: 'Visible Effect',
        summary: 'panel became visible',
        timestamp: 180,
        timestampLabel: '180 ms',
        positionPercent: 40,
        selected: false,
      },
    ],
  };
}

describe('FlowTimelinePanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('shows a larger frame preview while hovering a filmstrip thumbnail', async () => {
    await act(async () => {
      root.render(<FlowTimelinePanel timeline={createTimeline()} onSelectItem={() => undefined} />);
    });

    const frame = container.querySelector<HTMLElement>('[data-filmstrip-frame-id="frame-1"]');
    expect(frame).not.toBeNull();
    expect(container.querySelector('[data-filmstrip-preview]')).toBeNull();

    await act(async () => {
      frame?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    const preview = container.querySelector<HTMLElement>('[data-filmstrip-preview]');
    const previewImage = preview?.querySelector<HTMLImageElement>('img');
    expect(preview).not.toBeNull();
    expect(previewImage?.getAttribute('src')).toBe('data:image/jpeg;base64,frame-1');

    await act(async () => {
      frame?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });

    expect(container.querySelector('[data-filmstrip-preview]')).toBeNull();
  });
});
