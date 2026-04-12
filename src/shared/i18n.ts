import type { SessionStatus } from './types';
import { RECORDER_WORKSPACE_PHASE } from './session-phase';

export type SupportedLocale = 'en' | 'zh-CN';

type MessageValue = string | ((params: Record<string, number | string>) => string);

const messages = {
  en: {
    'brand.name': 'Sharingan',
    'phase.workspace': 'Recorder workspace',
    'popup.title': 'Capture Scope',
    'popup.summary.recorder': 'Recorder',
    'popup.summary.scope': 'Scope',
    'popup.card.targetRoot': 'Target Root',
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
    'session.recorder.connected': 'Main World connected',
    'session.recorder.waiting': 'Waiting for injection',
    'session.targetRoot.none': 'No target root selected',
    'session.selectorPreview.none': 'Use the popup to choose a root on the active page.',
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
    'sessionView.domTree.marker.selectedRoot': 'Root',
    'sessionView.domTree.marker.activeTarget': 'Active',
    'sessionView.domTree.marker.relatedTarget': 'Related',
    'sessionView.domTree.marker.changed': 'Changed',
    'sessionView.timeline.causalFlow': 'Causal Timeline',
    'sessionView.timeline.nodeChanges': 'Selected Node',
    'sessionView.timeline.track.events': 'Events',
    'sessionView.timeline.track.async': 'Async',
    'sessionView.timeline.track.changes': 'Changes',
    'sessionView.timeline.track.visible': 'Visible',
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
    'sessionView.detail.time': 'Time',
    'sessionView.detail.directChanges': 'Direct Changes',
    'sessionView.detail.derivedChanges': 'Derived Changes',
    'sessionView.detail.property': 'Property',
    'sessionView.detail.before': 'Before',
    'sessionView.detail.after': 'After',
    'sessionView.detail.source': 'Source',
    'sessionView.detail.derivedResults': 'Derived Results',
    'sessionView.detail.classAdded': '+ Added',
    'sessionView.detail.classRemoved': '- Removed',
    'sessionView.detail.motionType': 'Motion Type',
    'sessionView.detail.properties': 'Properties',
    'sessionView.detail.durations': 'Durations',
    'sessionView.detail.delays': 'Delays',
    'sessionView.detail.timing': 'Timing',
    'sessionView.detail.derived.fromClassChange': 'Derived From Class Change',
    'sessionView.detail.derived.style': 'Style Change',
    'sessionView.detail.derived.computedStyle': 'Computed Style',
    'sessionView.detail.derived.stylesheetRule': 'Stylesheet Rule',
    'sessionView.detail.derived.dom': 'DOM Change',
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
    'phase.workspace': '录制工作区',
    'popup.title': '采集范围',
    'popup.summary.recorder': '记录器',
    'popup.summary.scope': '范围',
    'popup.card.targetRoot': '目标 Root',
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
    'session.recorder.connected': 'Main World 已连接',
    'session.recorder.waiting': '等待注入',
    'session.targetRoot.none': '尚未选择目标 Root',
    'session.selectorPreview.none': '请在 popup 中选择当前页面里的一个 Root。',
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
    'sessionView.domTree.marker.selectedRoot': 'Root',
    'sessionView.domTree.marker.activeTarget': '当前',
    'sessionView.domTree.marker.relatedTarget': '相关',
    'sessionView.domTree.marker.changed': '变化',
    'sessionView.timeline.causalFlow': '因果时间轴',
    'sessionView.timeline.nodeChanges': '选中节点',
    'sessionView.timeline.track.events': '事件',
    'sessionView.timeline.track.async': '异步',
    'sessionView.timeline.track.changes': '变化',
    'sessionView.timeline.track.visible': '可见结果',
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
    'sessionView.detail.time': '时间',
    'sessionView.detail.directChanges': '直接变化',
    'sessionView.detail.derivedChanges': '派生变化',
    'sessionView.detail.property': '属性',
    'sessionView.detail.before': '变化前',
    'sessionView.detail.after': '变化后',
    'sessionView.detail.source': '来源',
    'sessionView.detail.derivedResults': '派生结果',
    'sessionView.detail.classAdded': '+ 新增',
    'sessionView.detail.classRemoved': '- 移除',
    'sessionView.detail.motionType': '运动类型',
    'sessionView.detail.properties': '属性',
    'sessionView.detail.durations': '时长',
    'sessionView.detail.delays': '延迟',
    'sessionView.detail.timing': '缓动',
    'sessionView.detail.derived.fromClassChange': '由 Class 变化派生',
    'sessionView.detail.derived.style': '样式变化',
    'sessionView.detail.derived.computedStyle': '计算样式',
    'sessionView.detail.derived.stylesheetRule': '样式规则',
    'sessionView.detail.derived.dom': 'DOM 变化',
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
  if (phaseLabel === RECORDER_WORKSPACE_PHASE) {
    return translator.t('phase.workspace');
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
