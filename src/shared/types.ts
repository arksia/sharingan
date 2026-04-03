// ==================== 基础类型 ====================

/** CSS 选择器路径 */
export type CSSSelector = string;

/** 时间戳 (毫秒) */
export type Timestamp = number;

// ==================== 事件追踪 ====================

/** 追踪的用户事件 */
export interface TrackedEvent {
  id: string;
  type: EventType;
  target: CSSSelector;
  timestamp: Timestamp;
  payload: Record<string, unknown>;
  domChanges: DOMChange[];
  styleChanges: StyleChange[];
}

/** 支持的事件类型 */
export type EventType =
  // 鼠标事件
  | 'click'
  | 'mouseenter'
  | 'mouseleave'
  | 'mouseover'
  | 'mouseout'
  | 'mousedown'
  | 'mouseup'
  // 键盘事件
  | 'keydown'
  | 'keyup'
  | 'input'
  // 滚动事件
  | 'scroll'
  | 'wheel'
  // 焦点事件
  | 'focus'
  | 'blur'
  // 触摸事件
  | 'touchstart'
  | 'touchend'
  | 'touchmove'
  // 拖拽事件
  | 'dragstart'
  | 'drag'
  | 'dragend'
  | 'dragenter'
  | 'dragleave'
  | 'dragover'
  | 'drop';

// ==================== DOM 变化 ====================

/** DOM 变化记录 */
export interface DOMChange {
  id: string;
  type: 'childList' | 'attributes' | 'characterData';
  target: CSSSelector;
  timestamp: Timestamp;
  addedNodes?: NodeSnapshot[];
  removedNodes?: NodeSnapshot[];
  attributeName?: string;
  oldValue?: string | null;
  newValue?: string | null;
  triggeredBy?: string; // TrackedEvent.id
}

/** DOM 节点快照 */
export interface NodeSnapshot {
  tagName: string;
  id?: string;
  className?: string;
  textContent?: string;
  attributes: Record<string, string>;
  children?: NodeSnapshot[];
}

/** DOM 树节点（用于树状视图展示） */
export interface DOMTreeNode {
  id: string;                          // 唯一标识符
  tagName: string;                     // 标签名
  selector: CSSSelector;               // CSS 选择器，用于关联变化
  attributes: Record<string, string>;  // 属性
  children: DOMTreeNode[];             // 子节点
}

// ==================== 样式变化 ====================

/** 样式变化记录 */
export interface StyleChange {
  id: string;
  selector: CSSSelector;
  timestamp: Timestamp;
  property: string;
  oldValue: string;
  newValue: string;
  triggeredBy?: string; // TrackedEvent.id
}

/** 样式快照 */
export interface StyleSnapshot {
  selector: CSSSelector;
  computedStyles: Record<string, string>;
  inlineStyles: Record<string, string>;
  appliedRules: CSSRuleInfo[];
}

/** CSS 规则信息 */
export interface CSSRuleInfo {
  selector: string;
  properties: Record<string, string>;
  source?: string; // 样式表来源
}

// ==================== 动画分析 ====================

/** 动画类型 */
export type AnimationType = 'css-animation' | 'css-transition' | 'web-animation';

/** 动画捕获信息 */
export interface AnimationCapture {
  id: string;
  name: string;
  type: AnimationType;
  target: CSSSelector;
  duration: number;
  delay: number;
  easing: string;
  properties: string[];
  startState: StyleSnapshot;
  endState: StyleSnapshot;
  timestamp: Timestamp;
}

// ==================== 异步追踪 ====================

/** 异步调用类型 */
export type AsyncType =
  | 'setTimeout'
  | 'setInterval'
  | 'requestAnimationFrame'
  | 'promise'
  | 'queueMicrotask';

/** 异步调用记录 */
export interface AsyncCall {
  id: string;
  type: AsyncType;
  originEventId?: string; // 原始触发事件的 ID
  timestamp: Timestamp;
  delay?: number;
}

// ==================== 消息通信 ====================

/** 消息类型 */
export type MessageType =
  | 'START_RECORDING'
  | 'STOP_RECORDING'
  | 'SELECT_ELEMENT'
  | 'ELEMENT_SELECTED'
  | 'DOM_CHANGE'
  | 'STYLE_CHANGE'
  | 'EVENT_TRACKED'
  | 'ANIMATION_CAPTURED'
  | 'DOM_TREE_SNAPSHOT'
  | 'GET_RECORDING_DATA'
  | 'INJECT_MESSAGE'
  | 'RECORDING_DATA'
  | 'GENERATE_CODE';

/** 消息结构 */
export interface Message<T = unknown> {
  type: MessageType;
  payload?: T;
  tabId?: number;
}

// ==================== 录制会话 ====================

/** 录制状态 */
export type RecordingStatus = 'idle' | 'selecting' | 'recording' | 'paused';

/** 录制会话 */
export interface RecordingSession {
  id: string;
  status: RecordingStatus;
  startTime: Timestamp;
  endTime?: Timestamp;
  targetSelector?: CSSSelector;
  domTree?: DOMTreeNode;              // DOM 树快照
  events: TrackedEvent[];
  domChanges: DOMChange[];
  styleChanges: StyleChange[];
  animations: AnimationCapture[];
}

// ==================== 代码生成 ====================

/** 生成的代码 */
export interface GeneratedCode {
  html: string;
  css: string;
  javascript?: string;
}

/** 代码生成选项 */
export interface CodeGeneratorOptions {
  includeAnimations: boolean;
  includeEventHandlers: boolean;
  minify: boolean;
  framework?: 'vanilla' | 'react' | 'vue';
}
