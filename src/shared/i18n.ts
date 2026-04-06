import type { SessionStatus } from './types';

export type SupportedLocale = 'en' | 'zh-CN';

type MessageValue = string | ((params: Record<string, number | string>) => string);

const messages = {
  en: {
    'brand.name': 'Sharingan',
    'phase.milestone3': 'Milestone 3 async context propagation',
    'phase.milestone4': 'Milestone 4 mutation attribution foundation',
    'phase.milestone5': 'Milestone 5 style causality foundation',
    'phase.milestone6': 'Milestone 6 computed style diff foundation',
    'phase.milestone7': 'Milestone 7 stylesheet rule causality foundation',
    'popup.title': 'Capture Scope',
    'popup.summary.recorder': 'Recorder',
    'popup.summary.scope': 'Scope',
    'popup.card.targetRoot': 'Target Root',
    'popup.card.capturePipeline': 'Capture Pipeline',
    'popup.card.sessionContext': 'Session Context',
    'popup.session.status': 'Status',
    'popup.session.phase': 'Phase',
    'popup.targetRoot.empty': 'No target root selected yet.',
    'popup.button.working': 'Working...',
    'popup.button.chooseRoot': 'Choose Target Root',
    'popup.button.stopSession': 'Stop Session',
    'popup.error.startSelection': 'Unable to start target selection.',
    'popup.error.connectPage': 'Unable to connect to the current page.',
    'popup.error.stopSession': 'Failed to stop the current session.',
    'panel.title': 'Recorder Workspace',
    'panel.header.session': 'Session',
    'panel.header.timelineSummary': 'Timeline Summary',
    'panel.header.checks': 'Checks',
    'panel.meta.scopeAndEntryEvents': 'Scope and entry events',
    'panel.meta.persistedRecorderState': 'Persisted recorder state',
    'panel.meta.readStateQuickly': 'Read this state quickly',
    'panel.card.targetRoot': 'Target Root',
    'panel.card.recorderState': 'Recorder State',
    'panel.card.recentRootEvents': 'Recent Root Events',
    'panel.card.pipeline': 'Pipeline',
    'panel.card.captureStage': 'Capture Stage',
    'panel.card.latestRootEvent': 'Latest Root Event',
    'panel.card.asyncPropagation': 'Async Propagation',
    'panel.card.mutationDiagnostics': 'Mutation Diagnostics',
    'panel.card.styleDiagnostics': 'Style Diagnostics',
    'panel.card.stylesheetRuleDiagnostics': 'Stylesheet Rule Diagnostics',
    'panel.card.computedStyleDiagnostics': 'Computed Style Diagnostics',
    'panel.card.coverage': 'Coverage',
    'panel.card.currentCoverage': 'Current Coverage',
    'panel.card.signalToConfirm': 'Signal to confirm',
    'panel.card.recentSignals': 'Recent Signals',
    'panel.card.immediateChecks': 'Immediate checks',
    'panel.card.currentLimits': 'Current limits',
    'panel.empty.noRootEvents': 'No root events yet',
    'panel.empty.interactToSeed':
      'Interact with the selected scope to seed the first event timeline entry.',
    'panel.empty.noRootEventPersisted': 'No root event has been persisted yet.',
    'panel.empty.noAsyncCallbacks': 'No async callbacks captured yet.',
    'panel.empty.noMutations': 'No DOM mutations captured yet.',
    'panel.empty.noStyleChanges': 'No style changes captured yet.',
    'panel.empty.noStylesheetRuleChanges': 'No stylesheet rule changes captured yet.',
    'panel.empty.noComputedDiffs': 'No computed style diffs captured yet.',
    'panel.empty.noRecentRootEvents': 'No recent root events.',
    'panel.empty.noRecentAsyncContexts': 'No recent async contexts.',
    'panel.latest.eventType': 'Event Type',
    'panel.latest.targetLabel': 'Target Label',
    'panel.latest.timestamp': 'Timestamp',
    'panel.async.asyncContexts': 'Async Contexts',
    'panel.async.totalContexts': 'Total Contexts',
    'panel.async.recentKinds': 'Recent Kinds',
    'panel.mutation.total': 'Total Mutations',
    'panel.mutation.attributedRecent': 'Attributed Recent',
    'panel.mutation.state': 'State',
    'panel.mutation.recentChanges': 'Recent Changes',
    'panel.style.total': 'Total Style Changes',
    'panel.style.attributedRecent': 'Attributed Recent',
    'panel.style.state': 'State',
    'panel.stylesheetRule.total': 'Total Rule Changes',
    'panel.stylesheetRule.attributedRecent': 'Attributed Recent',
    'panel.stylesheetRule.state': 'State',
    'panel.computed.total': 'Total Computed Diffs',
    'panel.computed.attributedRecent': 'Attributed Recent',
    'panel.computed.state': 'State',
    'panel.coverage.selectedScope': 'Selected Scope',
    'panel.coverage.sessionStatus': 'Session Status',
    'panel.coverage.persistenceModel': 'Persistence Model',
    'panel.coverage.persistenceModelValue': 'Append-only timeline summary',
    'panel.coverage.recorderWorld': 'Recorder World',
    'panel.coverage.recorderWorldValue': 'Main World',
    'panel.coverage.includedNow': 'Included now',
    'panel.coverage.includedNowValue':
      'Selected scope discovery, root event capture, first-hop async propagation, DOM mutation attribution, style evidence capture, and stylesheet rule diagnostics are active.',
    'panel.coverage.nextMilestone': 'Next milestone',
    'panel.coverage.nextMilestoneValue':
      'Broader selector impact mapping and deeper CSS causality will build on this recorder timeline next.',
    'panel.signal.eventLanded': 'Event landed',
    'panel.signal.eventLandedValue':
      'A recent root event should appear on the left and increment the timeline metrics.',
    'panel.signal.asyncChain': 'Async chain',
    'panel.signal.asyncChainValue':
      'Timeout, microtask, or promise callbacks should appear in Async Propagation after the root event lands.',
    'panel.signal.rootEvents': 'Root Events',
    'panel.signal.asyncContexts': 'Async Contexts',
    'panel.check.targetRoot': 'Target root',
    'panel.check.targetRootValue':
      'Confirm the selected label matches the area you want to analyze.',
    'panel.check.shadowCoverage': 'Shadow coverage',
    'panel.check.shadowCoverageValue':
      'Observed roots greater than 1 means nested open shadow DOM has been included.',
    'panel.check.rootEventFlow': 'Root event flow',
    'panel.check.rootEventFlowValue':
      'If counts stay at zero after interaction, confirm the click happened inside the selected scope.',
    'panel.check.asyncEvidence': 'Async evidence',
    'panel.check.asyncEvidenceValue':
      'If async kinds stay empty, check whether the selected interaction actually scheduled follow-up work.',
    'panel.limit.includedNow': 'Included now',
    'panel.limit.includedNowValue':
      'Root events, first-hop async contexts, scoped DOM mutations, style evidence, and stylesheet rule diagnostics are available for the selected scope.',
    'panel.limit.stillMissing': 'Still missing',
    'panel.limit.stillMissingValue':
      'Broader selector impact mapping and deeper CSS rule causality are not included yet.',
    'session.scope.notSelected': 'Not selected',
    'session.scope.targetRootOnly': 'Target root only',
    'session.scope.targetAndShadowRoots': (params) =>
      `1 target + ${params.count} shadow root${params.count === 1 ? '' : 's'}`,
    'session.async.timeout': 'setTimeout',
    'session.async.raf': 'requestAnimationFrame',
    'session.async.messageChannel': 'MessageChannel',
    'session.async.microtask': 'queueMicrotask',
    'session.async.promiseThen': 'Promise.then',
    'session.async.promiseCatch': 'Promise.catch',
    'session.async.promiseFinally': 'Promise.finally',
    'session.stage.idle': 'Idle',
    'session.stage.idleDesc': 'Choose a page target to begin recorder setup.',
    'session.stage.selecting': 'Selecting Root',
    'session.stage.selectingDesc': 'Pick the page target in the inspected tab.',
    'session.stage.awaitingRecorder': 'Awaiting Recorder',
    'session.stage.awaitingRecorderDesc':
      'The root is selected. Waiting for the page recorder to activate.',
    'session.stage.recorderReady': 'Recorder Ready',
    'session.stage.recorderReadyDesc':
      'Recorder is active and waiting for the first observed scope batch.',
    'session.stage.capturingTimeline': 'Capturing Timeline',
    'session.stage.capturingTimelineDesc':
      'Root events and their initial execution contexts are being persisted.',
    'session.stage.capturingScope': 'Capturing Scope',
    'session.stage.capturingScopeDesc':
      'Selected root and nested open shadow roots are being persisted.',
    'session.stage.stopped': 'Session Stopped',
    'session.stage.stoppedDesc': 'Capture is paused. Start a new target selection to continue.',
    'session.pipeline.selectRoot': 'Select Root',
    'session.pipeline.selectRootDone': 'Target root is locked for this session.',
    'session.pipeline.selectRootPending': 'Waiting for a target root.',
    'session.pipeline.bootRecorder': 'Boot Recorder',
    'session.pipeline.bootRecorderDone': 'Main World recorder is active.',
    'session.pipeline.bootRecorderPending': 'Recorder has not reported readiness yet.',
    'session.pipeline.collectScope': 'Collect Scope',
    'session.pipeline.collectScopeDone': (params) => `${params.count} observed roots captured.`,
    'session.pipeline.collectScopePending': 'No observed roots persisted yet.',
    'session.pipeline.persistTimeline': 'Persist Timeline',
    'session.pipeline.persistTimelineDone': (params) =>
      `${params.rootEvents} root events and ${params.contexts} contexts are stored in the session summary.`,
    'session.pipeline.persistTimelinePending':
      'Timeline summary is waiting for the first persisted root event.',
    'session.recorder.connected': 'Main World connected',
    'session.recorder.waiting': 'Waiting for injection',
    'session.metric.observedRoots': 'Observed Roots',
    'session.metric.observedNodes': 'Observed Nodes',
    'session.metric.rootEvents': 'Root Events',
    'session.metric.contexts': 'Contexts',
    'session.metric.mutations': 'Mutations',
    'session.metric.styleChanges': 'Style Changes',
    'session.metric.computedDiffs': 'Computed Diffs',
    'session.metric.stylesheetRules': 'Stylesheet Rules',
    'session.targetRoot.none': 'No target root selected',
    'session.selectorPreview.none': 'Use the popup to choose a root on the active page.',
    'session.async.stateObserved': 'Async propagation observed',
    'session.async.stateWaiting': 'Waiting for async callbacks',
    'session.async.note':
      'First-hop async evidence is shown here. Matching DOM mutations appear below when attribution is available.',
    'session.mutation.stateActive': 'Mutation attribution active',
    'session.mutation.stateWaiting': 'Waiting for DOM changes',
    'session.mutation.note':
      'DOM mutations are captured within the selected scope. Style causality is still pending.',
    'session.mutation.attributed': 'Attributed',
    'session.mutation.unattributed': 'Unattributed',
    'session.style.stateActive': 'Style causality active',
    'session.style.stateWaiting': 'Waiting for style changes',
    'session.style.note':
      'Style evidence is captured for attribute and inline CSSOM changes inside the selected scope.',
    'session.style.attributed': 'Attributed',
    'session.style.unattributed': 'Unattributed',
    'session.stylesheetRule.stateActive': 'Stylesheet rule causality active',
    'session.stylesheetRule.stateWaiting': 'Waiting for stylesheet rule changes',
    'session.stylesheetRule.note':
      'Rule-level CSSOM edits are captured with selector text and first-hop attribution when available.',
    'session.stylesheetRule.attributed': 'Attributed',
    'session.stylesheetRule.unattributed': 'Unattributed',
    'session.stylesheetRule.propertyFallback': 'entire rule',
    'session.computed.stateActive': 'Computed style diff active',
    'session.computed.stateWaiting': 'Waiting for computed style changes',
    'session.computed.note':
      'Tracked computed properties are sampled only for directly affected nodes and supported mutators.',
    'session.status.idle': 'Idle',
    'session.status.selecting': 'Selecting',
    'session.status.recording': 'Recording',
    'session.status.stopped': 'Stopped',
    'sessionView.window.title': 'Recording Window',
    'sessionView.window.visibleEffects': 'Visible Effects',
    'sessionView.window.motions': 'Motion Nodes',
    'sessionView.window.totalNodes': 'Total Nodes',
    'sessionView.domTree.title': 'DOM Tree',
    'sessionView.domTree.empty': 'Select a target root to inspect the captured DOM tree.',
    'sessionView.timeline.visibleChanges': 'Visible Changes',
    'sessionView.timeline.nodeChanges': 'Selected Node',
    'sessionView.timeline.empty.noValuableChanges': 'No high-value changes yet',
    'sessionView.timeline.empty.noRecordingWindow': 'The recording window has not been created yet.',
    'sessionView.filter.visibleOnly': 'Visible only',
    'sessionView.filter.includeMotion': 'Include motion',
    'sessionView.filter.includeAsync': 'Include async',
    'sessionView.filter.selectedNode': 'Selected Node',
    'sessionView.detail.title': 'Change Detail',
    'sessionView.detail.empty': 'Select a timeline item to inspect it.',
    'sessionView.detail.causes': 'Causes',
    'sessionView.detail.kind': 'Kind',
    'sessionView.detail.target': 'Target',
    'sessionView.detail.attribution': 'Attribution',
    'sessionView.detail.motionType': 'Motion Type',
    'sessionView.detail.properties': 'Properties',
    'sessionView.detail.durations': 'Durations',
    'sessionView.detail.delays': 'Delays',
    'sessionView.detail.timing': 'Timing',
    'sessionView.kind.event': 'Event',
    'sessionView.kind.task': 'Task',
    'sessionView.kind.domChange': 'DOM Change',
    'sessionView.kind.styleChange': 'Style Change',
    'sessionView.kind.motion': 'Motion',
    'sessionView.kind.effect': 'Visible Effect',
    'sessionView.attribution.direct': 'Direct',
    'sessionView.attribution.inferred': 'Inferred',
    'sessionView.attribution.unresolved': 'Unresolved',
    'sessionView.attribution.unknown': 'Unknown',
    'devtools.panelTitle': 'Sharingan',
  },
  'zh-CN': {
    'brand.name': 'Sharingan',
    'phase.milestone3': '里程碑 3 异步上下文传播',
    'phase.milestone4': '里程碑 4 DOM mutation 归因基础',
    'phase.milestone5': '里程碑 5 样式因果基础',
    'phase.milestone6': '里程碑 6 computed style diff 基础',
    'phase.milestone7': '里程碑 7 样式规则因果基础',
    'popup.title': '采集范围',
    'popup.summary.recorder': '记录器',
    'popup.summary.scope': '范围',
    'popup.card.targetRoot': '目标 Root',
    'popup.card.capturePipeline': '采集流程',
    'popup.card.sessionContext': '会话上下文',
    'popup.session.status': '状态',
    'popup.session.phase': '阶段',
    'popup.targetRoot.empty': '当前还没有选中目标 Root。',
    'popup.button.working': '处理中...',
    'popup.button.chooseRoot': '选择目标 Root',
    'popup.button.stopSession': '停止会话',
    'popup.error.startSelection': '无法开始目标选择。',
    'popup.error.connectPage': '无法连接当前页面。',
    'popup.error.stopSession': '停止当前会话失败。',
    'panel.title': '记录器工作台',
    'panel.header.session': '会话',
    'panel.header.timelineSummary': '时间线摘要',
    'panel.header.checks': '检查',
    'panel.meta.scopeAndEntryEvents': '范围与入口事件',
    'panel.meta.persistedRecorderState': '已持久化的记录器状态',
    'panel.meta.readStateQuickly': '快速阅读当前状态',
    'panel.card.targetRoot': '目标 Root',
    'panel.card.recorderState': '记录器状态',
    'panel.card.recentRootEvents': '最近 Root 事件',
    'panel.card.pipeline': '流程',
    'panel.card.captureStage': '采集阶段',
    'panel.card.latestRootEvent': '最新 Root 事件',
    'panel.card.asyncPropagation': '异步传播',
    'panel.card.mutationDiagnostics': 'Mutation 诊断',
    'panel.card.styleDiagnostics': '样式诊断',
    'panel.card.stylesheetRuleDiagnostics': '样式规则诊断',
    'panel.card.computedStyleDiagnostics': 'Computed Style 诊断',
    'panel.card.coverage': '覆盖范围',
    'panel.card.currentCoverage': '当前覆盖',
    'panel.card.signalToConfirm': '确认信号',
    'panel.card.recentSignals': '最近信号',
    'panel.card.immediateChecks': '即时检查',
    'panel.card.currentLimits': '当前限制',
    'panel.empty.noRootEvents': '还没有 Root 事件',
    'panel.empty.interactToSeed': '在选中范围内进行交互，生成第一条事件时间线记录。',
    'panel.empty.noRootEventPersisted': '当前还没有持久化任何 Root 事件。',
    'panel.empty.noAsyncCallbacks': '还没有捕获到异步回调。',
    'panel.empty.noMutations': '还没有捕获到 DOM mutation。',
    'panel.empty.noStyleChanges': '还没有捕获到样式变化。',
    'panel.empty.noStylesheetRuleChanges': '还没有捕获到样式规则变化。',
    'panel.empty.noComputedDiffs': '还没有捕获到 computed style diff。',
    'panel.empty.noRecentRootEvents': '没有最近 Root 事件。',
    'panel.empty.noRecentAsyncContexts': '没有最近异步上下文。',
    'panel.latest.eventType': '事件类型',
    'panel.latest.targetLabel': '目标标签',
    'panel.latest.timestamp': '时间戳',
    'panel.async.asyncContexts': '异步上下文',
    'panel.async.totalContexts': '上下文总数',
    'panel.async.recentKinds': '最近类型',
    'panel.mutation.total': 'Mutation 总数',
    'panel.mutation.attributedRecent': '最近已归因',
    'panel.mutation.state': '状态',
    'panel.mutation.recentChanges': '最近变更',
    'panel.style.total': '样式变化总数',
    'panel.style.attributedRecent': '最近已归因',
    'panel.style.state': '状态',
    'panel.stylesheetRule.total': '规则变化总数',
    'panel.stylesheetRule.attributedRecent': '最近已归因',
    'panel.stylesheetRule.state': '状态',
    'panel.computed.total': 'Computed Diff 总数',
    'panel.computed.attributedRecent': '最近已归因',
    'panel.computed.state': '状态',
    'panel.coverage.selectedScope': '选中范围',
    'panel.coverage.sessionStatus': '会话状态',
    'panel.coverage.persistenceModel': '持久化模型',
    'panel.coverage.persistenceModelValue': '仅追加的时间线摘要',
    'panel.coverage.recorderWorld': '记录器 World',
    'panel.coverage.recorderWorldValue': 'Main World',
    'panel.coverage.includedNow': '当前已包含',
    'panel.coverage.includedNowValue':
      '已支持选中范围发现、Root 事件捕获、第一跳异步传播、DOM mutation 归因、样式证据采集与样式规则诊断。',
    'panel.coverage.nextMilestone': '下一里程碑',
    'panel.coverage.nextMilestoneValue': '后续会在此记录时间线上继续补充更广的 selector 影响映射和更深层 CSS 因果。',
    'panel.signal.eventLanded': '事件已落库',
    'panel.signal.eventLandedValue': '左侧应出现最近 Root 事件，同时时间线指标递增。',
    'panel.signal.asyncChain': '异步链路',
    'panel.signal.asyncChainValue':
      'Root 事件落库后，异步传播区域应出现 timeout、microtask 或 promise 回调。',
    'panel.signal.rootEvents': 'Root 事件',
    'panel.signal.asyncContexts': '异步上下文',
    'panel.check.targetRoot': '目标 Root',
    'panel.check.targetRootValue': '确认选中的标签与要分析的页面区域一致。',
    'panel.check.shadowCoverage': 'Shadow 覆盖',
    'panel.check.shadowCoverageValue': 'Observed roots 大于 1 说明已包含嵌套 open shadow DOM。',
    'panel.check.rootEventFlow': 'Root 事件流转',
    'panel.check.rootEventFlowValue': '如果交互后计数仍为 0，确认点击确实发生在选中范围内。',
    'panel.check.asyncEvidence': '异步证据',
    'panel.check.asyncEvidenceValue': '如果异步类型为空，检查这次交互是否真的调度了后续异步工作。',
    'panel.limit.includedNow': '当前已包含',
    'panel.limit.includedNowValue':
      '当前可见 Root 事件、第一跳异步上下文、选中范围内的 DOM mutation、样式证据与样式规则诊断。',
    'panel.limit.stillMissing': '仍未包含',
    'panel.limit.stillMissingValue': '更广的 selector 影响映射和更深层 CSS 规则因果还没有包含。',
    'session.scope.notSelected': '未选择',
    'session.scope.targetRootOnly': '仅目标 Root',
    'session.scope.targetAndShadowRoots': (params) => `1 个目标 + ${params.count} 个 shadow root`,
    'session.async.timeout': 'setTimeout',
    'session.async.raf': 'requestAnimationFrame',
    'session.async.messageChannel': 'MessageChannel',
    'session.async.microtask': 'queueMicrotask',
    'session.async.promiseThen': 'Promise.then',
    'session.async.promiseCatch': 'Promise.catch',
    'session.async.promiseFinally': 'Promise.finally',
    'session.stage.idle': '空闲',
    'session.stage.idleDesc': '先选择一个页面目标，再开始记录器初始化。',
    'session.stage.selecting': '正在选择 Root',
    'session.stage.selectingDesc': '在被检查页面中选择要观察的目标。',
    'session.stage.awaitingRecorder': '等待记录器',
    'session.stage.awaitingRecorderDesc': '目标 Root 已选中，正在等待页面记录器激活。',
    'session.stage.recorderReady': '记录器已就绪',
    'session.stage.recorderReadyDesc': '记录器已经激活，正在等待第一批观察范围数据。',
    'session.stage.capturingTimeline': '正在采集时间线',
    'session.stage.capturingTimelineDesc': 'Root 事件及其初始执行上下文正在持续写入。',
    'session.stage.capturingScope': '正在采集范围',
    'session.stage.capturingScopeDesc': '选中 Root 与其内部 open shadow root 正在被持久化。',
    'session.stage.stopped': '会话已停止',
    'session.stage.stoppedDesc': '采集已暂停，如需继续请重新开始目标选择。',
    'session.pipeline.selectRoot': '选择 Root',
    'session.pipeline.selectRootDone': '当前会话的目标 Root 已锁定。',
    'session.pipeline.selectRootPending': '等待选择目标 Root。',
    'session.pipeline.bootRecorder': '启动记录器',
    'session.pipeline.bootRecorderDone': 'Main World 记录器已激活。',
    'session.pipeline.bootRecorderPending': '记录器还没有报告 ready。',
    'session.pipeline.collectScope': '采集范围',
    'session.pipeline.collectScopeDone': (params) => `已捕获 ${params.count} 个观察 Root。`,
    'session.pipeline.collectScopePending': '还没有持久化任何观察 Root。',
    'session.pipeline.persistTimeline': '持久化时间线',
    'session.pipeline.persistTimelineDone': (params) =>
      `会话摘要中已保存 ${params.rootEvents} 个 Root 事件和 ${params.contexts} 个上下文。`,
    'session.pipeline.persistTimelinePending': '时间线摘要正在等待第一条持久化 Root 事件。',
    'session.recorder.connected': 'Main World 已连接',
    'session.recorder.waiting': '等待注入',
    'session.metric.observedRoots': 'Observed Roots',
    'session.metric.observedNodes': 'Observed Nodes',
    'session.metric.rootEvents': 'Root Events',
    'session.metric.contexts': 'Contexts',
    'session.metric.mutations': 'Mutations',
    'session.metric.styleChanges': 'Style Changes',
    'session.metric.computedDiffs': 'Computed Diffs',
    'session.metric.stylesheetRules': 'Stylesheet Rules',
    'session.targetRoot.none': '尚未选择目标 Root',
    'session.selectorPreview.none': '请在 popup 中选择当前页面里的一个 Root。',
    'session.async.stateObserved': '已观察到异步传播',
    'session.async.stateWaiting': '等待异步回调',
    'session.async.note': '这里只展示第一跳异步证据。归因成功的 DOM mutation 会显示在下方。',
    'session.mutation.stateActive': 'Mutation 归因已激活',
    'session.mutation.stateWaiting': '等待 DOM 变化',
    'session.mutation.note': '当前会捕获选中范围内的 DOM mutation。样式因果仍未实现。',
    'session.mutation.attributed': '已归因',
    'session.mutation.unattributed': '未归因',
    'session.style.stateActive': '样式因果已激活',
    'session.style.stateWaiting': '等待样式变化',
    'session.style.note': '当前会捕获选中范围内 attribute 和 inline CSSOM 的样式证据。',
    'session.style.attributed': '已归因',
    'session.style.unattributed': '未归因',
    'session.stylesheetRule.stateActive': '样式规则因果已激活',
    'session.stylesheetRule.stateWaiting': '等待样式规则变化',
    'session.stylesheetRule.note':
      '当前会捕获 rule 级 CSSOM 编辑，并在可用时展示 selector 文本和第一跳归因。',
    'session.stylesheetRule.attributed': '已归因',
    'session.stylesheetRule.unattributed': '未归因',
    'session.stylesheetRule.propertyFallback': '整条规则',
    'session.computed.stateActive': 'Computed style diff 已激活',
    'session.computed.stateWaiting': '等待 computed style 变化',
    'session.computed.note': '只会对直接受影响节点和受支持 mutator 采样少量 tracked computed properties。',
    'session.status.idle': '空闲',
    'session.status.selecting': '选择中',
    'session.status.recording': '记录中',
    'session.status.stopped': '已停止',
    'sessionView.window.title': '录制窗口',
    'sessionView.window.visibleEffects': '可见效果',
    'sessionView.window.motions': '运动节点',
    'sessionView.window.totalNodes': '节点总数',
    'sessionView.domTree.title': 'DOM 树',
    'sessionView.domTree.empty': '先选择目标 Root，再查看当前录制窗口中的 DOM 树。',
    'sessionView.timeline.visibleChanges': '可见变化',
    'sessionView.timeline.nodeChanges': '选中节点',
    'sessionView.timeline.empty.noValuableChanges': '还没有高价值变化',
    'sessionView.timeline.empty.noRecordingWindow': '录制窗口还没有建立。',
    'sessionView.filter.visibleOnly': '仅看可见变化',
    'sessionView.filter.includeMotion': '包含运动',
    'sessionView.filter.includeAsync': '包含异步',
    'sessionView.filter.selectedNode': '选中节点',
    'sessionView.detail.title': '变化详情',
    'sessionView.detail.empty': '选择一条时间线记录后在这里查看详情。',
    'sessionView.detail.causes': '触发链路',
    'sessionView.detail.kind': '类型',
    'sessionView.detail.target': '目标节点',
    'sessionView.detail.attribution': '归因',
    'sessionView.detail.motionType': '运动类型',
    'sessionView.detail.properties': '属性',
    'sessionView.detail.durations': '时长',
    'sessionView.detail.delays': '延迟',
    'sessionView.detail.timing': '缓动',
    'sessionView.kind.event': '事件',
    'sessionView.kind.task': '任务',
    'sessionView.kind.domChange': 'DOM 变化',
    'sessionView.kind.styleChange': '样式变化',
    'sessionView.kind.motion': '运动',
    'sessionView.kind.effect': '可见效果',
    'sessionView.attribution.direct': '直接',
    'sessionView.attribution.inferred': '推断',
    'sessionView.attribution.unresolved': '未解析',
    'sessionView.attribution.unknown': '未知',
    'devtools.panelTitle': 'Sharingan',
  },
} as const satisfies Record<SupportedLocale, Record<string, MessageValue>>;

export type MessageKey = keyof typeof messages.en;

export interface UiTranslator {
  locale: SupportedLocale;
  t: (key: MessageKey, params?: Record<string, number | string>) => string;
}

export function resolveLocale(locale?: string): SupportedLocale {
  if (!locale) {
    return 'en';
  }

  return locale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function getUiLocale(): SupportedLocale {
  const chromeLocale =
    typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function'
      ? chrome.i18n.getUILanguage()
      : undefined;

  return resolveLocale(chromeLocale ?? navigator.language);
}

export function createTranslator(locale = getUiLocale()): UiTranslator {
  const resolvedLocale = resolveLocale(locale);

  return {
    locale: resolvedLocale,
    t(key, params = {}) {
      const value = messages[resolvedLocale][key];
      if (typeof value === 'function') {
        return value(params);
      }

      return value;
    },
  };
}

export function formatPhaseLabel(phaseLabel: string, translator: UiTranslator): string {
  if (phaseLabel === 'Milestone 3 async context propagation') {
    return translator.t('phase.milestone3');
  }

  if (phaseLabel === 'Milestone 4 mutation attribution foundation') {
    return translator.t('phase.milestone4');
  }

  if (phaseLabel === 'Milestone 5 style causality foundation') {
    return translator.t('phase.milestone5');
  }

  if (phaseLabel === 'Milestone 6 computed style diff foundation') {
    return translator.t('phase.milestone6');
  }

  if (phaseLabel === 'Milestone 7 stylesheet rule causality foundation') {
    return translator.t('phase.milestone7');
  }

  return phaseLabel;
}

export function formatSessionStatus(
  status: SessionStatus | 'idle' | undefined,
  translator: UiTranslator
): string {
  switch (status) {
    case 'selecting':
      return translator.t('session.status.selecting');
    case 'recording':
      return translator.t('session.status.recording');
    case 'stopped':
      return translator.t('session.status.stopped');
    case 'idle':
    default:
      return translator.t('session.status.idle');
  }
}
