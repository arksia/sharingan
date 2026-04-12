import type { SessionTimelineViewModel } from '@/shared/session-view';

export function FlowTimelinePanel({
  timeline,
  onSelectItem,
}: {
  timeline: SessionTimelineViewModel;
  onSelectItem: (itemId: string) => void;
}) {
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
                {timeline.frames.map((frame) => (
                  <div
                    key={frame.id}
                    className="filmstrip-frame"
                    style={{ left: `${frame.positionPercent}%` }}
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
