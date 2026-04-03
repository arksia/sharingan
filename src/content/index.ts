import { onMessage, sendToBackground } from '@/shared/messaging';
import type { Message, CSSSelector, StyleChange, TrackedEvent, DOMTreeNode, EventType } from '@/shared/types';
import { generateCSSSelector } from '@/utils/css-selector';
import { ElementSelector } from './selector';

console.log('[Sharingan] Content Script loaded');

// ========== 常量 ==========
const TRACKED_EVENTS = [
  'click', 'dblclick', 'mousedown', 'mouseup',
  'keydown', 'keyup', 'input', 'change',
  'focus', 'blur', 'submit'
];

// ========== 状态管理 ==========
let elementSelector: ElementSelector | null = null;
let isRecording = false;
let targetElement: Element | null = null;

// 事件追踪状态
let eventIdCounter = 0;
let pendingSnapshot: ElementSnapshot[] | null = null;
let pendingEventInfo: { type: string; target: string; timestamp: number } | null = null;

// 需要追踪的核心样式属性
const TRACKED_STYLE_PROPS = [
  'display', 'visibility', 'opacity',
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'position', 'top', 'right', 'bottom', 'left',
  'transform', 'background-color', 'color', 'border', 'border-radius',
  'font-size', 'font-weight', 'text-decoration',
  'z-index', 'overflow', 'box-shadow'
];

// ========== 类型定义 ==========
interface ElementSnapshot {
  element: Element;
  selector: string;
  classAttr: string;         // class 属性字符串
  styleAttr: string;         // style 属性字符串
  computedStyles: Record<string, string>;  // getComputedStyle 的实际值
}

interface StyleChangeData {
  property: string;
  oldValue: string;
  newValue: string;
}

// ========== 工具函数 ==========
function generateId(): string {
  return 'evt-' + Date.now() + '-' + (++eventIdCounter);
}

function isInScope(el: EventTarget | null): el is Element {
  if (!isRecording || !targetElement) return false;
  if (!(el instanceof Element)) return false;
  return targetElement.contains(el);
}

// ========== 快照与对比 ==========

// 用于临时禁用 transition 的 style 元素
let disableTransitionStyle: HTMLStyleElement | null = null;

/**
 * 临时禁用所有 transition
 */
function disableTransitions(): void {
  if (!disableTransitionStyle) {
    disableTransitionStyle = document.createElement('style');
    disableTransitionStyle.id = 'sharingan-disable-transition';
    document.head.appendChild(disableTransitionStyle);
  }
  disableTransitionStyle.textContent = '*, *::before, *::after { transition: none !important; }';
}

/**
 * 恢复 transition
 */
function enableTransitions(): void {
  if (disableTransitionStyle) {
    disableTransitionStyle.textContent = '';
  }
}

/**
 * 拍摄快照：记录 class/style 属性 + getComputedStyle 实际值
 */
function takeSnapshot(): ElementSnapshot[] {
  if (!targetElement) return [];
  
  // 临时禁用 transition，确保获取最终状态
  disableTransitions();
  
  const snapshots: ElementSnapshot[] = [];
  const elements = [targetElement, ...targetElement.querySelectorAll('*')];
  
  for (const el of elements) {
    if (!(el instanceof HTMLElement)) continue;
    
    // 强制 reflow
    void el.offsetHeight;
    
    // 获取 computedStyle（所有 var() 都会被解析成实际值）
    const computed = window.getComputedStyle(el);
    const computedStyles: Record<string, string> = {};
    for (const prop of TRACKED_STYLE_PROPS) {
      computedStyles[prop] = computed.getPropertyValue(prop);
    }
    
    snapshots.push({
      element: el,
      selector: generateCSSSelector(el),
      classAttr: el.getAttribute('class') || '',
      styleAttr: el.getAttribute('style') || '',
      computedStyles
    });
  }
  
  // 恢复 transition
  enableTransitions();
  
  return snapshots;
}

/**
 * 对比快照：分析最终的样式变化（基于 computedStyle 实际值）
 */
function diffSnapshots(
  before: ElementSnapshot[],
  after: ElementSnapshot[]
): Array<{ selector: string; styleChanges: StyleChangeData[] }> {
  const changes: Array<{ selector: string; styleChanges: StyleChangeData[] }> = [];
  
  const beforeMap = new Map(before.map(s => [s.selector, s]));
  
  for (const afterState of after) {
    const beforeState = beforeMap.get(afterState.selector);
    if (!beforeState) continue;
    
    // 检查是否有 class 或 style 属性变化
    const classChanged = beforeState.classAttr !== afterState.classAttr;
    const styleChanged = beforeState.styleAttr !== afterState.styleAttr;
    
    if (!classChanged && !styleChanged) continue;
    
    const styleChanges: StyleChangeData[] = [];
    
    // 对比 computedStyle 的实际值
    for (const prop of TRACKED_STYLE_PROPS) {
      const oldVal = beforeState.computedStyles[prop] || '';
      const newVal = afterState.computedStyles[prop] || '';
      
      if (oldVal !== newVal) {
        styleChanges.push({
          property: prop,
          oldValue: oldVal || '(none)',
          newValue: newVal || '(none)'
        });
      }
    }
    
    if (styleChanges.length > 0) {
      changes.push({ selector: afterState.selector, styleChanges });
    }
  }
  
  return changes;
}

// ========== 事件监听 ==========

function handleCapturePhase(event: Event): void {
  if (!isRecording || !targetElement) return;
  
  const target = event.target;
  if (!isInScope(target)) return;
  
  // 记录事件信息和快照
  pendingEventInfo = {
    type: event.type,
    target: generateCSSSelector(target),
    timestamp: performance.now()
  };
  pendingSnapshot = takeSnapshot();
  
  console.log('[Sharingan] 📸 Capture:', event.type, 'on', pendingEventInfo.target);
}

function handleBubblePhase(event: Event): void {
  if (!pendingSnapshot || !pendingEventInfo) return;
  if (event.type !== pendingEventInfo.type) return;
  
  const capturedSnapshot = pendingSnapshot;
  const capturedEventInfo = pendingEventInfo;
  
  // 清空 pending 状态
  pendingSnapshot = null;
  pendingEventInfo = null;
  
  // 使用 setTimeout(0) 确保在事件处理函数执行完毕后再对比
  setTimeout(() => {
    const afterSnapshot = takeSnapshot();
    const changes = diffSnapshots(capturedSnapshot, afterSnapshot);
    
    console.log('[Sharingan] 🔍 Diff:', capturedEventInfo.type, '- changes:', changes.length);
    
    if (changes.length > 0) {
      const eventId = generateId();
      
      console.log('[Sharingan] ✅ Event with changes:', capturedEventInfo.type, '→', changes.length);
      
      // 发送事件
      const trackedEvent: TrackedEvent = {
        id: eventId,
        type: capturedEventInfo.type as EventType,
        target: capturedEventInfo.target,
        timestamp: capturedEventInfo.timestamp,
        payload: {},
        domChanges: [],
        styleChanges: [],
      };
      sendToBackground('EVENT_TRACKED', trackedEvent);
      
      // 发送样式变化
      for (const change of changes) {
        for (const sc of change.styleChanges) {
          const styleChange: StyleChange = {
            id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            selector: change.selector,
            timestamp: capturedEventInfo.timestamp,
            property: sc.property,
            oldValue: sc.oldValue,
            newValue: sc.newValue,
            triggeredBy: eventId,
          };
          sendToBackground('STYLE_CHANGE', styleChange);
          console.log('[Sharingan]   ', change.selector, sc.property, sc.oldValue, '→', sc.newValue);
        }
      }
    }
  }, 0);
}

// 注册事件监听器
function startEventListeners(): void {
  for (const eventType of TRACKED_EVENTS) {
    document.addEventListener(eventType, handleCapturePhase, { capture: true, passive: true });
    document.addEventListener(eventType, handleBubblePhase, { capture: false, passive: true });
  }
  console.log('[Sharingan] Event listeners started');
}

function stopEventListeners(): void {
  for (const eventType of TRACKED_EVENTS) {
    document.removeEventListener(eventType, handleCapturePhase, { capture: true });
    document.removeEventListener(eventType, handleBubblePhase, { capture: false });
  }
  console.log('[Sharingan] Event listeners stopped');
}

// ========== DOM 树捕获 ==========
let nodeIdCounter = 0;

function captureDOMTree(element: Element): DOMTreeNode {
  const id = `node-${++nodeIdCounter}`;
  const tagName = element.tagName.toLowerCase();
  const selector = generateCSSSelector(element);
  
  const attributes: Record<string, string> = {};
  for (const attr of element.attributes) {
    attributes[attr.name] = attr.value;
  }
  
  const children: DOMTreeNode[] = [];
  for (const child of element.children) {
    children.push(captureDOMTree(child));
  }
  
  return { id, tagName, selector, attributes, children };
}

// ========== 消息处理 ==========
onMessage((message: Message, _sender, sendResponse) => {
  console.log('[Sharingan] Content received:', message.type);
  
  switch (message.type) {
    case 'SELECT_ELEMENT':
      startElementSelection();
      sendResponse({ success: true });
      return true;

    case 'START_RECORDING':
      const { selector } = message.payload as { selector: string };
      startRecording(selector);
      sendResponse({ success: true });
      return true;

    case 'STOP_RECORDING':
      stopRecording();
      sendResponse({ success: true });
      return true;

    default:
      return;
  }
});

function startElementSelection(): void {
  console.log('[Sharingan] Starting element selection...');
  
  if (elementSelector) elementSelector.disable();
  elementSelector = new ElementSelector();
  
  elementSelector.onSelect(async (element) => {
    const selector = generateCSSSelector(element);
    console.log('[Sharingan] Element selected:', selector);
    
    elementSelector?.disable();
    elementSelector = null;
    
    try {
      await sendToBackground('ELEMENT_SELECTED', { selector });
    } catch (err) {
      console.error('[Sharingan] Failed to send ELEMENT_SELECTED:', err);
    }
  });

  elementSelector.enable();
}

function startRecording(selector: CSSSelector): void {
  const element = document.querySelector(selector);
  if (!element) {
    console.error('[Sharingan] Target element not found:', selector);
    return;
  }

  isRecording = true;
  targetElement = element;
  nodeIdCounter = 0;
  eventIdCounter = 0;
  
  // 捕获 DOM 树快照
  const domTree = captureDOMTree(element);
  sendToBackground('DOM_TREE_SNAPSHOT', { domTree });
  console.log('[Sharingan] DOM tree snapshot captured');

  // 启动事件监听
  startEventListeners();
  console.log('[Sharingan] Recording started for:', selector);
}

function stopRecording(): void {
  isRecording = false;
  targetElement = null;
  pendingSnapshot = null;
  pendingEventInfo = null;
  
  // 清理 transition 禁用样式
  if (disableTransitionStyle) {
    disableTransitionStyle.remove();
    disableTransitionStyle = null;
  }
  
  // 停止事件监听
  stopEventListeners();
  console.log('[Sharingan] Recording stopped');
}
