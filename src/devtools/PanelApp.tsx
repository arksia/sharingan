import { useEffect, useState } from 'react';
import { createTranslator } from '@/shared/i18n';
import { onMessage, sendToBackground } from '@/shared/messaging';
import { buildSessionViewModel } from '@/shared/session-view';
import type { SessionStatusSnapshot } from '@/shared/types';

const EMPTY_SNAPSHOT: SessionStatusSnapshot = {
  session: null,
  phaseLabel: 'Milestone 7 stylesheet rule causality foundation',
  recorder: {
    bootstrapped: false,
    observedRootCount: 0,
    observedNodeCount: 0,
    rootEventCount: 0,
    contextCount: 0,
    asyncContextCount: 0,
    mutationCount: 0,
    styleChangeCount: 0,
    computedStyleDiffCount: 0,
    stylesheetRuleChangeCount: 0,
    recentAsyncContextKinds: [],
    recentRootEvents: [],
    recentMutations: [],
    recentStyleChanges: [],
    recentComputedStyleDiffs: [],
    recentStylesheetRuleChanges: [],
  },
};

export default function PanelApp() {
  const [snapshot, setSnapshot] = useState<SessionStatusSnapshot>(EMPTY_SNAPSHOT);
  const translator = createTranslator();

  useEffect(() => {
    sendToBackground<undefined, SessionStatusSnapshot>('GET_SESSION_STATUS')
      .then((data) => {
        if (data) {
          setSnapshot(data);
        }
      })
      .catch((error) => {
        console.error('[Sharingan] Failed to load session status:', error);
      });

    const removeListener = onMessage<SessionStatusSnapshot>((message) => {
      if (message.type === 'SESSION_STATUS' && message.payload) {
        setSnapshot(message.payload);
      }
    });

    return removeListener;
  }, []);

  const view = buildSessionViewModel(snapshot, translator);
  const latestRootEvent = view.recentRootEvents[0] ?? null;

  return (
    <div className="panel-shell">
      <header className="panel-header">
        <div>
          <p className="eyebrow">{translator.t('brand.name')}</p>
          <h1>{translator.t('panel.title')}</h1>
          <p className="panel-subtitle">{view.stageDescription}</p>
        </div>
        <div className="status-stack">
          <span className="status-pill">{view.phaseLabel}</span>
          <span className={`status-pill status-${view.stageTone}`}>
            {view.stageLabel}
          </span>
        </div>
      </header>

      <main className="panel-columns">
        <section className="panel-column">
          <div className="column-header">
            <h2>{translator.t('panel.header.session')}</h2>
            <span className="column-meta">{translator.t('panel.meta.scopeAndEntryEvents')}</span>
          </div>
          <div className="panel-card panel-card-highlight">
            <span className="card-label">{translator.t('panel.card.targetRoot')}</span>
            <strong>{view.targetLabel}</strong>
            <code>{view.selectorPreview}</code>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.recorderState')}</span>
            <strong>{view.recorderLabel}</strong>
            <p>{view.scopeLabel}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.recentRootEvents')}</span>
            <div className="timeline-list">
              {view.recentRootEvents.length > 0 ? (
                view.recentRootEvents.map((event) => (
                  <div key={event.eventId} className="timeline-item">
                    <div className="timeline-item-header">
                      <span className="timeline-type">{event.type}</span>
                      <time className="timeline-time">{event.timeLabel}</time>
                    </div>
                    <strong className="timeline-target">{event.targetLabel}</strong>
                  </div>
                ))
              ) : (
                <div className="timeline-empty">
                  <strong>{translator.t('panel.empty.noRootEvents')}</strong>
                  <p>{translator.t('panel.empty.interactToSeed')}</p>
                </div>
              )}
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.pipeline')}</span>
            <div className="pipeline-list">
              {view.pipeline.map((step) => (
                <div key={step.label} className={`pipeline-item pipeline-item-${step.status}`}>
                  <div className="pipeline-marker" />
                  <div>
                    <strong>{step.label}</strong>
                    <p>{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="panel-column panel-column-wide">
          <div className="column-header">
            <h2>{translator.t('panel.header.timelineSummary')}</h2>
            <span className="column-meta">{translator.t('panel.meta.persistedRecorderState')}</span>
          </div>
          <div className="metric-strip">
            {view.metrics.map((metric) => (
              <article key={metric.label} className="metric-card">
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </article>
            ))}
          </div>
          <div className="panel-card panel-stage-card">
            <div>
              <span className="card-label">{translator.t('panel.card.captureStage')}</span>
              <strong>{view.stageLabel}</strong>
            </div>
            <p>{view.stageDescription}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.latestRootEvent')}</span>
            {latestRootEvent ? (
              <div className="details-table">
                <div className="details-row">
                  <span>{translator.t('panel.latest.eventType')}</span>
                  <strong>{latestRootEvent.type}</strong>
                </div>
                <div className="details-row">
                  <span>{translator.t('panel.latest.targetLabel')}</span>
                  <strong>{latestRootEvent.targetLabel}</strong>
                </div>
                <div className="details-row">
                  <span>{translator.t('panel.latest.timestamp')}</span>
                  <strong>{latestRootEvent.timeLabel}</strong>
                </div>
              </div>
            ) : (
              <p>{translator.t('panel.empty.noRootEventPersisted')}</p>
            )}
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.asyncPropagation')}</span>
            <div className="details-table">
              <div className="details-row">
                <span>{translator.t('panel.async.asyncContexts')}</span>
                <strong>{view.asyncSummary.asyncContextCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.async.totalContexts')}</span>
                <strong>{view.asyncSummary.totalContextCount}</strong>
              </div>
              <div className="details-row details-row-stack">
                <span>{translator.t('panel.async.recentKinds')}</span>
                {view.asyncSummary.recentKinds.length > 0 ? (
                  <div className="context-kind-list">
                    {view.asyncSummary.recentKinds.map((kind) => (
                      <span key={kind} className="context-kind-chip">
                        {kind}
                      </span>
                    ))}
                  </div>
                ) : (
                  <strong>{translator.t('panel.empty.noAsyncCallbacks')}</strong>
                )}
              </div>
            </div>
            <p>{view.asyncSummary.note}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.mutationDiagnostics')}</span>
            <div className="details-table">
              <div className="details-row">
                <span>{translator.t('panel.mutation.total')}</span>
                <strong>{view.mutationSummary.mutationCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.mutation.attributedRecent')}</span>
                <strong>{view.mutationSummary.attributedCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.mutation.state')}</span>
                <strong>{view.mutationSummary.stateLabel}</strong>
              </div>
            </div>
            <div className="mutation-list">
              {view.mutationSummary.recentMutations.length > 0 ? (
                view.mutationSummary.recentMutations.map((mutation) => (
                  <div key={mutation.mutationId} className="mutation-item">
                    <div className="mutation-item-header">
                      <span className="signal-badge">{mutation.typeLabel}</span>
                      <time className="timeline-time">{mutation.timeLabel}</time>
                    </div>
                    <strong className="timeline-target">{mutation.targetLabel}</strong>
                    <span className="mutation-attribution">{mutation.attributionLabel}</span>
                  </div>
                ))
              ) : (
                <p className="signal-empty">{translator.t('panel.empty.noMutations')}</p>
              )}
            </div>
            <p>{view.mutationSummary.note}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.styleDiagnostics')}</span>
            <div className="details-table">
              <div className="details-row">
                <span>{translator.t('panel.style.total')}</span>
                <strong>{view.styleSummary.styleChangeCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.style.attributedRecent')}</span>
                <strong>{view.styleSummary.attributedCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.style.state')}</span>
                <strong>{view.styleSummary.stateLabel}</strong>
              </div>
            </div>
            <div className="style-list">
              {view.styleSummary.recentStyleChanges.length > 0 ? (
                view.styleSummary.recentStyleChanges.map((styleChange) => (
                  <div key={styleChange.styleChangeId} className="style-item">
                    <div className="style-item-header">
                      <span className="signal-badge">{styleChange.sourceLabel}</span>
                      <time className="timeline-time">{styleChange.timeLabel}</time>
                    </div>
                    <strong className="timeline-target">
                      {styleChange.targetLabel} · {styleChange.propertyLabel}
                    </strong>
                    <span className="style-attribution">{styleChange.attributionLabel}</span>
                  </div>
                ))
              ) : (
                <p className="signal-empty">{translator.t('panel.empty.noStyleChanges')}</p>
              )}
            </div>
            <p>{view.styleSummary.note}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.stylesheetRuleDiagnostics')}</span>
            <div className="details-table">
              <div className="details-row">
                <span>{translator.t('panel.stylesheetRule.total')}</span>
                <strong>{view.stylesheetSummary.stylesheetRuleChangeCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.stylesheetRule.attributedRecent')}</span>
                <strong>{view.stylesheetSummary.attributedCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.stylesheetRule.state')}</span>
                <strong>{view.stylesheetSummary.stateLabel}</strong>
              </div>
            </div>
            <div className="stylesheet-rule-list">
              {view.stylesheetSummary.recentRuleChanges.length > 0 ? (
                view.stylesheetSummary.recentRuleChanges.map((change) => (
                  <div
                    key={change.stylesheetRuleChangeId}
                    className="stylesheet-rule-item"
                  >
                    <div className="stylesheet-rule-item-header">
                      <span className="signal-badge">{change.sourceLabel}</span>
                      <time className="timeline-time">{change.timeLabel}</time>
                    </div>
                    <strong className="timeline-target stylesheet-rule-selector">
                      {change.selectorText}
                    </strong>
                    <span className="stylesheet-rule-property">{change.propertyLabel}</span>
                    <span className="style-attribution">{change.attributionLabel}</span>
                  </div>
                ))
              ) : (
                <p className="signal-empty">{translator.t('panel.empty.noStylesheetRuleChanges')}</p>
              )}
            </div>
            <p>{view.stylesheetSummary.note}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.computedStyleDiagnostics')}</span>
            <div className="details-table">
              <div className="details-row">
                <span>{translator.t('panel.computed.total')}</span>
                <strong>{view.computedStyleSummary.computedStyleDiffCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.computed.attributedRecent')}</span>
                <strong>{view.computedStyleSummary.attributedCount}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.computed.state')}</span>
                <strong>{view.computedStyleSummary.stateLabel}</strong>
              </div>
            </div>
            <div className="computed-diff-list">
              {view.computedStyleSummary.recentDiffs.length > 0 ? (
                view.computedStyleSummary.recentDiffs.map((diff) => (
                  <div key={diff.computedStyleDiffId} className="computed-diff-item">
                    <div className="computed-diff-item-header">
                      <span className="signal-badge">{diff.sourceLabel}</span>
                      <time className="timeline-time">{diff.timeLabel}</time>
                    </div>
                    <strong className="timeline-target">
                      {diff.targetLabel} · {diff.propertyLabel}
                    </strong>
                    <span className="computed-diff-change">{diff.changeLabel}</span>
                    <span className="style-attribution">{diff.attributionLabel}</span>
                  </div>
                ))
              ) : (
                <p className="signal-empty">{translator.t('panel.empty.noComputedDiffs')}</p>
              )}
            </div>
            <p>{view.computedStyleSummary.note}</p>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.coverage')}</span>
            <div className="details-table">
              <div className="details-row">
                <span>{translator.t('panel.coverage.selectedScope')}</span>
                <strong>{view.scopeLabel}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.coverage.sessionStatus')}</span>
                <strong>{view.sessionStatusLabel}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.coverage.persistenceModel')}</span>
                <strong>{translator.t('panel.coverage.persistenceModelValue')}</strong>
              </div>
              <div className="details-row">
                <span>{translator.t('panel.coverage.recorderWorld')}</span>
                <strong>{translator.t('panel.coverage.recorderWorldValue')}</strong>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.currentCoverage')}</span>
            <div className="notes-list">
              <div className="note-item note-item-positive">
                <strong>{translator.t('panel.coverage.includedNow')}</strong>
                <p>{translator.t('panel.coverage.includedNowValue')}</p>
              </div>
              <div className="note-item">
                <strong>{translator.t('panel.coverage.nextMilestone')}</strong>
                <p>{translator.t('panel.coverage.nextMilestoneValue')}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="panel-column">
          <div className="column-header">
            <h2>{translator.t('panel.header.checks')}</h2>
            <span className="column-meta">{translator.t('panel.meta.readStateQuickly')}</span>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.signalToConfirm')}</span>
            <div className="notes-list">
              <div className="note-item note-item-positive">
                <strong>{translator.t('panel.signal.eventLanded')}</strong>
                <p>{translator.t('panel.signal.eventLandedValue')}</p>
              </div>
              <div className="note-item">
                <strong>{translator.t('panel.signal.asyncChain')}</strong>
                <p>{translator.t('panel.signal.asyncChainValue')}</p>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.recentSignals')}</span>
            <div className="signal-grid">
              <div className="signal-column">
                <strong className="signal-heading">{translator.t('panel.signal.rootEvents')}</strong>
                <div className="signal-list">
                  {view.signalSummary.rootEvents.length > 0 ? (
                    view.signalSummary.rootEvents.map((event) => (
                      <div key={event.eventId} className="signal-item">
                        <div className="signal-item-header">
                          <span className="signal-badge">{event.type}</span>
                          <time className="timeline-time">{event.timeLabel}</time>
                        </div>
                        <strong className="timeline-target">{event.targetLabel}</strong>
                      </div>
                    ))
                  ) : (
                    <p className="signal-empty">{translator.t('panel.empty.noRecentRootEvents')}</p>
                  )}
                </div>
              </div>
              <div className="signal-column">
                <strong className="signal-heading">{translator.t('panel.signal.asyncContexts')}</strong>
                <div className="signal-list">
                  {view.signalSummary.asyncKinds.length > 0 ? (
                    view.signalSummary.asyncKinds.map((kind, index) => (
                      <div key={`${kind}-${index}`} className="signal-item signal-item-compact">
                        <span className="context-kind-chip">{kind}</span>
                      </div>
                    ))
                  ) : (
                    <p className="signal-empty">
                      {translator.t('panel.empty.noRecentAsyncContexts')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.immediateChecks')}</span>
            <div className="notes-list">
              <div className="note-item">
                <strong>{translator.t('panel.check.targetRoot')}</strong>
                <p>{translator.t('panel.check.targetRootValue')}</p>
              </div>
              <div className="note-item">
                <strong>{translator.t('panel.check.shadowCoverage')}</strong>
                <p>{translator.t('panel.check.shadowCoverageValue')}</p>
              </div>
              <div className="note-item">
                <strong>{translator.t('panel.check.rootEventFlow')}</strong>
                <p>{translator.t('panel.check.rootEventFlowValue')}</p>
              </div>
              <div className="note-item">
                <strong>{translator.t('panel.check.asyncEvidence')}</strong>
                <p>{translator.t('panel.check.asyncEvidenceValue')}</p>
              </div>
            </div>
          </div>
          <div className="panel-card">
            <span className="card-label">{translator.t('panel.card.currentLimits')}</span>
            <div className="notes-list">
              <div className="note-item">
                <strong>{translator.t('panel.limit.includedNow')}</strong>
                <p>{translator.t('panel.limit.includedNowValue')}</p>
              </div>
              <div className="note-item">
                <strong>{translator.t('panel.limit.stillMissing')}</strong>
                <p>{translator.t('panel.limit.stillMissingValue')}</p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
