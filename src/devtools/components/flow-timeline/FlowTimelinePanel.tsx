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
          <div className="timeline-tracks">
            {timeline.tracks.map((track) => (
              <div key={track.id} className="timeline-track" data-track-id={track.id}>
                <div className="timeline-track-label">{track.label}</div>
                <div className="timeline-track-lane">
                  <div className="timeline-track-line" />
                  {track.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`timeline-node timeline-node-${item.kind}${item.selected ? ' is-selected' : ''}`}
                      style={{ left: `${item.positionPercent}%` }}
                      data-flow-item-id={item.id}
                      onClick={() => onSelectItem(item.id)}
                    >
                      <span className="timeline-node-kind">{item.kindLabel}</span>
                      <strong>{item.summary}</strong>
                      <time>{item.timestampLabel}</time>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="workspace-empty">{timeline.emptyLabel}</p>
        )}
      </div>
    </section>
  );
}
