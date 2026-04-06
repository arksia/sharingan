import type { SessionTimelineViewModel } from '@/shared/session-view';

export function FlowTimelinePanel({
  timeline,
  onSelectItem,
}: {
  timeline: SessionTimelineViewModel;
  onSelectItem: (itemId: string) => void;
}) {
  return (
    <div className="workspace-card workspace-card-scroll timeline-panel" data-panel-column="timeline">
      {timeline.items.length > 0 ? (
        <div className="flow-list">
          {timeline.items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`flow-item flow-item-${item.emphasis}${item.selected ? ' is-selected' : ''}`}
              data-flow-item-id={item.id}
              onClick={() => onSelectItem(item.id)}
            >
              <div className="flow-item-topline">
                <span className="flow-kind-badge">{item.kindLabel}</span>
                <time>{item.timestampLabel}</time>
              </div>
              <strong>{item.summary}</strong>
              {item.targetLabel ? <span className="flow-target">{item.targetLabel}</span> : null}
            </button>
          ))}
        </div>
      ) : (
        <p className="workspace-empty">{timeline.emptyLabel}</p>
      )}
    </div>
  );
}
