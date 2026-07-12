import { useEffect, useState } from 'react';
import type { SessionTimelineViewModel } from '@/shared/session-view';

interface FramePreviewState {
  frameId: string;
  left: number;
  top: number;
}

export function FlowTimelinePanel({
  timeline,
  onSelectItem,
}: {
  timeline: SessionTimelineViewModel;
  onSelectItem: (itemId: string) => void;
}) {
  const [preview, setPreview] = useState<FramePreviewState | null>(null);
  const previewFrameId = preview?.frameId ?? null;
  const previewFrame =
    previewFrameId === null
      ? null
      : timeline.frames.find((frame) => frame.id === previewFrameId && frame.imageUrl) ?? null;
  const previewPosition = previewFrame && preview ? preview : null;

  useEffect(() => {
    if (!preview) {
      return;
    }

    const closePreview = (): void => {
      setPreview(null);
    };

    window.addEventListener('resize', closePreview);
    document.addEventListener('scroll', closePreview, true);

    return () => {
      window.removeEventListener('resize', closePreview);
      document.removeEventListener('scroll', closePreview, true);
    };
  }, [preview]);

  function openPreview(
    frame: SessionTimelineViewModel['frames'][number],
    element: HTMLDivElement
  ): void {
    if (!frame.imageUrl) {
      return;
    }

    const rect = element.getBoundingClientRect();
    const previewWidth = 320;
    const previewHeight = 228;
    const gap = 12;
    const viewportPadding = 16;
    const canShowAbove = rect.top >= previewHeight + gap + viewportPadding;
    const unclampedLeft = rect.left + rect.width / 2 - previewWidth / 2;
    const left = Math.min(
      Math.max(unclampedLeft, viewportPadding),
      window.innerWidth - previewWidth - viewportPadding
    );
    const top = canShowAbove
      ? rect.top - previewHeight - gap
      : Math.min(rect.bottom + gap, window.innerHeight - previewHeight - viewportPadding);

    setPreview({
      frameId: frame.id,
      left,
      top,
    });
  }

  return (
    <section className="timeline-shell" data-panel-section="timeline">
      <header className="timeline-shell-header">
        <div>
          <h2>{timeline.title}</h2>
          <p>{timeline.durationLabel ?? timeline.emptyLabel}</p>
        </div>
        {timeline.startTimeLabel && timeline.endTimeLabel ? (
          <div className="timeline-range">
            <time>{timeline.startTimeLabel}</time>
            <time>{timeline.endTimeLabel}</time>
          </div>
        ) : null}
      </header>
      <div className="workspace-card timeline-panel">
        {timeline.items.length > 0 ? (
          <div className="review-timeline">
            <div className="filmstrip-track" data-review-filmstrip>
              <div className="timeline-track-label">{timeline.filmstripLabel}</div>
              <div className="filmstrip-lane">
                {previewFrame && previewPosition ? (
                  <div
                    className="filmstrip-preview"
                    data-filmstrip-preview
                    style={{
                      left: `${previewPosition.left}px`,
                      top: `${previewPosition.top}px`,
                    }}
                  >
                    <img
                      className="filmstrip-preview-image"
                      src={previewFrame.imageUrl}
                      alt={previewFrame.label}
                    />
                    <div className="filmstrip-preview-meta">
                      <strong>{previewFrame.label}</strong>
                      <time>{previewFrame.timestampLabel}</time>
                    </div>
                  </div>
                ) : null}
                {timeline.frames.map((frame) => (
                  <div
                    key={frame.id}
                    className="filmstrip-frame"
                    style={{
                      left: `clamp(56px, ${frame.positionPercent}%, calc(100% - 56px))`,
                    }}
                    data-filmstrip-frame-id={frame.id}
                    onMouseEnter={(event) => {
                      openPreview(frame, event.currentTarget);
                    }}
                    onMouseLeave={() => {
                      setPreview((current) => (current?.frameId === frame.id ? null : current));
                    }}
                    onFocus={(event) => {
                      openPreview(frame, event.currentTarget);
                    }}
                    onBlur={() => {
                      setPreview((current) => (current?.frameId === frame.id ? null : current));
                    }}
                    tabIndex={frame.imageUrl ? 0 : -1}
                  >
                    {frame.imageUrl ? (
                      <img className="filmstrip-frame-thumb" src={frame.imageUrl} alt={frame.label} />
                    ) : (
                      <div className="filmstrip-frame-thumb" />
                    )}
                    <strong>{frame.label}</strong>
                    <time>{frame.timestampLabel}</time>
                  </div>
                ))}
              </div>
            </div>
            <div className="timeline-track" data-track-id="changes">
              <div className="timeline-track-label">{timeline.trackLabel}</div>
              <div className="timeline-track-lane is-changes">
                <div className="timeline-track-line" />
                {timeline.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`timeline-point timeline-point-${item.kind}${item.selected ? ' is-selected' : ''}`}
                    style={{ left: `${item.positionPercent}%` }}
                    data-flow-item-id={item.id}
                    onClick={() => onSelectItem(item.id)}
                    title={`${item.summary} · ${item.timestampLabel}`}
                  >
                    <span className="sr-only">{item.summary}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="workspace-empty">{timeline.emptyLabel}</p>
        )}
      </div>
    </section>
  );
}
