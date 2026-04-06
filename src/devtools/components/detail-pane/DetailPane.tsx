import type { SessionDetailPaneViewModel } from '@/shared/session-view';
import type { UiTranslator } from '@/shared/i18n';

export function DetailPane({
  detailPane,
  translator,
}: {
  detailPane: SessionDetailPaneViewModel;
  translator: UiTranslator;
}) {
  return (
    <section className="workspace-column" data-panel-column="detail">
      <div className="workspace-column-header">
        <h2>{translator.t('sessionView.detail.title')}</h2>
      </div>
      <div className="workspace-card workspace-card-scroll">
        {detailPane.sections.length > 0 ? (
          <div className="detail-pane">
            <div className="detail-pane-header">
              <strong>{detailPane.title}</strong>
            </div>
            <div className="detail-pane-sections">
              {detailPane.sections.map((section) => (
                <div key={`${section.label}-${section.value}`} className="detail-row">
                  <span>{section.label}</span>
                  <strong>{section.value}</strong>
                </div>
              ))}
            </div>
            {detailPane.causeIds.length > 0 ? (
              <div className="detail-cause-block">
                <span className="detail-cause-label">{translator.t('sessionView.detail.causes')}</span>
                <div className="detail-cause-list">
                  {detailPane.causeIds.map((causeId) => (
                    <span key={causeId} className="detail-cause-chip">
                      {causeId}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="workspace-empty">{detailPane.emptyLabel ?? translator.t('sessionView.detail.empty')}</p>
        )}
      </div>
    </section>
  );
}
