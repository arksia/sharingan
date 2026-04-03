import { onMessage, sendToBackground } from "/src/shared/messaging.ts.js";
import { generateCSSSelector } from "/src/utils/css-selector.ts.js";
import { ElementSelector } from "/src/content/selector.ts.js";
console.log("[Sharingan] Content Script loaded");
const TRACKED_EVENTS = [
  "click",
  "dblclick",
  "mousedown",
  "mouseup",
  "keydown",
  "keyup",
  "input",
  "change",
  "focus",
  "blur",
  "submit"
];
let elementSelector = null;
let isRecording = false;
let targetElement = null;
let eventIdCounter = 0;
let pendingSnapshot = null;
let pendingEventInfo = null;
const TRACKED_STYLE_PROPS = [
  "display",
  "visibility",
  "opacity",
  "width",
  "height",
  "min-width",
  "min-height",
  "max-width",
  "max-height",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "transform",
  "background-color",
  "color",
  "border",
  "border-radius",
  "font-size",
  "font-weight",
  "text-decoration",
  "z-index",
  "overflow",
  "box-shadow"
];
function generateId() {
  return "evt-" + Date.now() + "-" + ++eventIdCounter;
}
function isInScope(el) {
  if (!isRecording || !targetElement) return false;
  if (!(el instanceof Element)) return false;
  return targetElement.contains(el);
}
let disableTransitionStyle = null;
function disableTransitions() {
  if (!disableTransitionStyle) {
    disableTransitionStyle = document.createElement("style");
    disableTransitionStyle.id = "sharingan-disable-transition";
    document.head.appendChild(disableTransitionStyle);
  }
  disableTransitionStyle.textContent = "*, *::before, *::after { transition: none !important; }";
}
function enableTransitions() {
  if (disableTransitionStyle) {
    disableTransitionStyle.textContent = "";
  }
}
function takeSnapshot() {
  if (!targetElement) return [];
  disableTransitions();
  const snapshots = [];
  const elements = [targetElement, ...targetElement.querySelectorAll("*")];
  for (const el of elements) {
    if (!(el instanceof HTMLElement)) continue;
    void el.offsetHeight;
    const computed = window.getComputedStyle(el);
    const computedStyles = {};
    for (const prop of TRACKED_STYLE_PROPS) {
      computedStyles[prop] = computed.getPropertyValue(prop);
    }
    snapshots.push({
      element: el,
      selector: generateCSSSelector(el),
      classAttr: el.getAttribute("class") || "",
      styleAttr: el.getAttribute("style") || "",
      computedStyles
    });
  }
  enableTransitions();
  return snapshots;
}
function diffSnapshots(before, after) {
  const changes = [];
  const beforeMap = new Map(before.map((s) => [s.selector, s]));
  for (const afterState of after) {
    const beforeState = beforeMap.get(afterState.selector);
    if (!beforeState) continue;
    const classChanged = beforeState.classAttr !== afterState.classAttr;
    const styleChanged = beforeState.styleAttr !== afterState.styleAttr;
    if (!classChanged && !styleChanged) continue;
    const styleChanges = [];
    for (const prop of TRACKED_STYLE_PROPS) {
      const oldVal = beforeState.computedStyles[prop] || "";
      const newVal = afterState.computedStyles[prop] || "";
      if (oldVal !== newVal) {
        styleChanges.push({
          property: prop,
          oldValue: oldVal || "(none)",
          newValue: newVal || "(none)"
        });
      }
    }
    if (styleChanges.length > 0) {
      changes.push({ selector: afterState.selector, styleChanges });
    }
  }
  return changes;
}
function handleCapturePhase(event) {
  if (!isRecording || !targetElement) return;
  const target = event.target;
  if (!isInScope(target)) return;
  pendingEventInfo = {
    type: event.type,
    target: generateCSSSelector(target),
    timestamp: performance.now()
  };
  pendingSnapshot = takeSnapshot();
  console.log("[Sharingan] 📸 Capture:", event.type, "on", pendingEventInfo.target);
}
function handleBubblePhase(event) {
  if (!pendingSnapshot || !pendingEventInfo) return;
  if (event.type !== pendingEventInfo.type) return;
  const capturedSnapshot = pendingSnapshot;
  const capturedEventInfo = pendingEventInfo;
  pendingSnapshot = null;
  pendingEventInfo = null;
  setTimeout(() => {
    const afterSnapshot = takeSnapshot();
    const changes = diffSnapshots(capturedSnapshot, afterSnapshot);
    console.log("[Sharingan] 🔍 Diff:", capturedEventInfo.type, "- changes:", changes.length);
    if (changes.length > 0) {
      const eventId = generateId();
      console.log("[Sharingan] ✅ Event with changes:", capturedEventInfo.type, "→", changes.length);
      const trackedEvent = {
        id: eventId,
        type: capturedEventInfo.type,
        target: capturedEventInfo.target,
        timestamp: capturedEventInfo.timestamp,
        payload: {},
        domChanges: [],
        styleChanges: []
      };
      sendToBackground("EVENT_TRACKED", trackedEvent);
      for (const change of changes) {
        for (const sc of change.styleChanges) {
          const styleChange = {
            id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            selector: change.selector,
            timestamp: capturedEventInfo.timestamp,
            property: sc.property,
            oldValue: sc.oldValue,
            newValue: sc.newValue,
            triggeredBy: eventId
          };
          sendToBackground("STYLE_CHANGE", styleChange);
          console.log("[Sharingan]   ", change.selector, sc.property, sc.oldValue, "→", sc.newValue);
        }
      }
    }
  }, 0);
}
function startEventListeners() {
  for (const eventType of TRACKED_EVENTS) {
    document.addEventListener(eventType, handleCapturePhase, { capture: true, passive: true });
    document.addEventListener(eventType, handleBubblePhase, { capture: false, passive: true });
  }
  console.log("[Sharingan] Event listeners started");
}
function stopEventListeners() {
  for (const eventType of TRACKED_EVENTS) {
    document.removeEventListener(eventType, handleCapturePhase, { capture: true });
    document.removeEventListener(eventType, handleBubblePhase, { capture: false });
  }
  console.log("[Sharingan] Event listeners stopped");
}
let nodeIdCounter = 0;
function captureDOMTree(element) {
  const id = `node-${++nodeIdCounter}`;
  const tagName = element.tagName.toLowerCase();
  const selector = generateCSSSelector(element);
  const attributes = {};
  for (const attr of element.attributes) {
    attributes[attr.name] = attr.value;
  }
  const children = [];
  for (const child of element.children) {
    children.push(captureDOMTree(child));
  }
  return { id, tagName, selector, attributes, children };
}
onMessage((message, _sender, sendResponse) => {
  console.log("[Sharingan] Content received:", message.type);
  switch (message.type) {
    case "SELECT_ELEMENT":
      startElementSelection();
      sendResponse({ success: true });
      return true;
    case "START_RECORDING":
      const { selector } = message.payload;
      startRecording(selector);
      sendResponse({ success: true });
      return true;
    case "STOP_RECORDING":
      stopRecording();
      sendResponse({ success: true });
      return true;
    default:
      return;
  }
});
function startElementSelection() {
  console.log("[Sharingan] Starting element selection...");
  if (elementSelector) elementSelector.disable();
  elementSelector = new ElementSelector();
  elementSelector.onSelect(async (element) => {
    const selector = generateCSSSelector(element);
    console.log("[Sharingan] Element selected:", selector);
    elementSelector?.disable();
    elementSelector = null;
    try {
      await sendToBackground("ELEMENT_SELECTED", { selector });
    } catch (err) {
      console.error("[Sharingan] Failed to send ELEMENT_SELECTED:", err);
    }
  });
  elementSelector.enable();
}
function startRecording(selector) {
  const element = document.querySelector(selector);
  if (!element) {
    console.error("[Sharingan] Target element not found:", selector);
    return;
  }
  isRecording = true;
  targetElement = element;
  nodeIdCounter = 0;
  eventIdCounter = 0;
  const domTree = captureDOMTree(element);
  sendToBackground("DOM_TREE_SNAPSHOT", { domTree });
  console.log("[Sharingan] DOM tree snapshot captured");
  startEventListeners();
  console.log("[Sharingan] Recording started for:", selector);
}
function stopRecording() {
  isRecording = false;
  targetElement = null;
  pendingSnapshot = null;
  pendingEventInfo = null;
  if (disableTransitionStyle) {
    disableTransitionStyle.remove();
    disableTransitionStyle = null;
  }
  stopEventListeners();
  console.log("[Sharingan] Recording stopped");
}
