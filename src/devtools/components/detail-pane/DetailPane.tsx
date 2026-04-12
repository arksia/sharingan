import type { SessionDetailPaneViewModel } from '@/shared/session-view';
import type { UiTranslator } from '@/shared/i18n';

export function DetailPane({
  detailPane,
  translator,
}: {
  detailPane: SessionDetailPaneViewModel;
  translator: UiTranslator;
}) {
  const directChanges = detailPane.changes.filter((change) => !change.derivationLabel);
  const derivedChanges = detailPane.changes.filter((change) => Boolean(change.derivationLabel));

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
            {detailPane.frameContext?.beforeLabel || detailPane.frameContext?.afterLabel ? (
              <div className="detail-frame-block">
                <span className="detail-cause-label">{translator.t('sessionView.detail.frameContext')}</span>
                <div className="detail-pane-sections">
                  {detailPane.frameContext.beforeLabel ? (
                    <div className="detail-row">
                      <span>{translator.t('sessionView.detail.frameBefore')}</span>
                      <strong>{detailPane.frameContext.beforeLabel}</strong>
                    </div>
                  ) : null}
                  {detailPane.frameContext.afterLabel ? (
                    <div className="detail-row">
                      <span>{translator.t('sessionView.detail.frameAfter')}</span>
                      <strong>{detailPane.frameContext.afterLabel}</strong>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {directChanges.length > 0 ? (
              <div className="detail-change-block">
                <span className="detail-cause-label">{translator.t('sessionView.detail.directChanges')}</span>
                <div className="detail-change-table">
                  <div className="detail-change-header">
                    <span>{translator.t('sessionView.detail.property')}</span>
                    <span>{translator.t('sessionView.detail.before')}</span>
                    <span>{translator.t('sessionView.detail.after')}</span>
                  </div>
                  {directChanges.map((change) => (
                    <div
                      key={`${change.property}-${change.before}-${change.after}-${change.source ?? 'none'}`}
                      className="detail-change-row"
                    >
                      <div className="detail-property-cell">
                        <strong>{change.property}</strong>
                        {change.source ? (
                          <div className="detail-change-badges">
                            <span className="detail-change-badge">{change.source}</span>
                          </div>
                        ) : null}
                      </div>
                      {change.property === 'class' ? (
                        <div className="detail-class-diff">
                          {change.addedTokens && change.addedTokens.length > 0 ? (
                            <div className="detail-class-diff-row">
                              <span className="detail-class-diff-label">
                                {translator.t('sessionView.detail.classAdded')}
                              </span>
                              <div className="detail-token-list">
                                {change.addedTokens.map((token) => (
                                  <span key={`add-${token}`} className="detail-token-chip is-added">
                                    {token}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <span>-</span>
                          )}
                        </div>
                      ) : (
                        <span>{change.before || '-'}</span>
                      )}
                      {change.property === 'class' ? (
                        <div className="detail-class-diff">
                          {change.removedTokens && change.removedTokens.length > 0 ? (
                            <div className="detail-class-diff-row">
                              <span className="detail-class-diff-label">
                                {translator.t('sessionView.detail.classRemoved')}
                              </span>
                              <div className="detail-token-list">
                                {change.removedTokens.map((token) => (
                                  <span key={`remove-${token}`} className="detail-token-chip is-removed">
                                    {token}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <span>-</span>
                          )}
                        </div>
                      ) : (
                        <span>{change.after || '-'}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {derivedChanges.length > 0 ? (
              <div className="detail-change-block">
                <span className="detail-cause-label">{translator.t('sessionView.detail.derivedChanges')}</span>
                <div className="detail-change-table">
                  <div className="detail-change-header">
                    <span>{translator.t('sessionView.detail.property')}</span>
                    <span>{translator.t('sessionView.detail.before')}</span>
                    <span>{translator.t('sessionView.detail.after')}</span>
                  </div>
                  {derivedChanges.map((change) => (
                    <div
                      key={`${change.property}-${change.before}-${change.after}-${change.source ?? 'none'}-${change.derivationLabel ?? 'derived'}`}
                      className="detail-change-row detail-change-row-compact"
                    >
                      <div className="detail-property-cell">
                        <strong>{change.property}</strong>
                        <div className="detail-change-badges">
                          {change.derivationLabel ? (
                            <span className="detail-change-badge is-derived">{change.derivationLabel}</span>
                          ) : null}
                          {change.source ? <span className="detail-change-badge">{change.source}</span> : null}
                        </div>
                      </div>
                      <span>{change.before || '-'}</span>
                      <span>{change.after || '-'}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {detailPane.derivedResults.length > 0 ? (
              <div className="detail-derived-block">
                <span className="detail-cause-label">{translator.t('sessionView.detail.derivedResults')}</span>
                <div className="detail-derived-list">
                  {detailPane.derivedResults.map((result) => (
                    <div
                      key={`${result.kindLabel}-${result.summary}-${result.derivationLabel}`}
                      className="detail-derived-item"
                    >
                      <div className="detail-derived-meta">
                        <strong>{result.kindLabel}</strong>
                        <span>{result.derivationLabel}</span>
                      </div>
                      <div className="detail-derived-summary">{result.summary}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {detailPane.causes.length > 0 ? (
              <div className="detail-cause-block">
                <span className="detail-cause-label">{translator.t('sessionView.detail.triggerChain')}</span>
                <div className="detail-cause-list">
                  {detailPane.causes.map((cause) => (
                    <span key={cause.id} className="detail-cause-chip">
                      {cause.label}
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
