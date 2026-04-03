# rrweb 源码分析与借鉴

> 分析日期：2026-01-31  
> 项目地址：https://github.com/rrweb-io/rrweb

## 概述

rrweb（record and replay the web）是一个用于记录和回放网页用户交互的开源工具，拥有 19.2k+ stars。本文档分析其核心实现方式，探讨可以借鉴的技术方案。

## rrweb 项目结构

rrweb 主要由三部分组成：

| 模块 | 功能 |
|------|------|
| **rrweb-snapshot** | DOM 快照和重建。将 DOM 及其状态转换为可序列化的数据结构 |
| **rrweb** | 核心录制和回放功能。记录 DOM 的所有变化，按时间戳回放 |
| **rrweb-player** | 播放器 UI，提供暂停、快进、拖拽等功能 |

---

## 核心实现方式

### 1. DOM 变化追踪 - MutationObserver

rrweb 使用原生 `MutationObserver` API 来追踪 DOM 变化：

```javascript
// 源码位置: packages/rrweb/src/record/observer.ts
const observer = new MutationObserver(mutationBuffer.processMutations);
observer.observe(rootEl, {
  attributes: true,
  attributeOldValue: true,
  characterData: true,
  characterDataOldValue: true,
  childList: true,
  subtree: true,
});
```

**追踪的变化类型**：
- `attributes` - 属性变化
- `characterData` - 文本内容变化
- `childList` - 子节点增删

### 2. CSS 规则追踪 - Proxy API 劫持

这是最值得借鉴的部分。rrweb 使用 **Proxy** 劫持 CSS 相关的原生 API：

```javascript
// 源码位置: packages/rrweb/src/record/observer.ts

// 劫持 CSSStyleSheet.insertRule
win.CSSStyleSheet.prototype.insertRule = new Proxy(insertRule, {
  apply: (target, thisArg, argumentsList) => {
    const [rule, index] = argumentsList;
    // 记录变化
    styleSheetRuleCb({
      id,
      styleId,
      adds: [{ rule, index }],
    });
    return target.apply(thisArg, argumentsList);
  },
});

// 劫持 CSSStyleSheet.deleteRule
win.CSSStyleSheet.prototype.deleteRule = new Proxy(deleteRule, {
  apply: (target, thisArg, argumentsList) => {
    const [index] = argumentsList;
    styleSheetRuleCb({
      id,
      styleId,
      removes: [{ index }],
    });
    return target.apply(thisArg, argumentsList);
  },
});

// 劫持 CSSStyleDeclaration.setProperty
win.CSSStyleDeclaration.prototype.setProperty = new Proxy(setProperty, {
  apply: (target, thisArg, argumentsList) => {
    const [property, value, priority] = argumentsList;
    styleDeclarationCb({
      id,
      styleId,
      set: { property, value, priority },
      index: getNestedCSSRulePositions(thisArg.parentRule),
    });
    return target.apply(thisArg, argumentsList);
  },
});
```

**被劫持的 API 列表**：
- `CSSStyleSheet.prototype.insertRule`
- `CSSStyleSheet.prototype.deleteRule`
- `CSSStyleSheet.prototype.replace`
- `CSSStyleSheet.prototype.replaceSync`
- `CSSStyleDeclaration.prototype.setProperty`
- `CSSStyleDeclaration.prototype.removeProperty`

### 3. Input 值追踪 - Property Setter 劫持

rrweb 使用 `hookSetter` 来劫持 HTML 元素的 value 属性：

```javascript
// 源码位置: packages/rrweb/src/record/observer.ts
const hookProperties = [
  [HTMLInputElement.prototype, 'value'],
  [HTMLInputElement.prototype, 'checked'],
  [HTMLSelectElement.prototype, 'value'],
  [HTMLTextAreaElement.prototype, 'value'],
  [HTMLSelectElement.prototype, 'selectedIndex'],
  [HTMLOptionElement.prototype, 'selected'],
];

hookProperties.map((p) =>
  hookSetter(p[0], p[1], {
    set() {
      // mock to a normal event
      eventHandler({
        target: this,
        isTrusted: false, // userTriggered to false as this could be programmatic
      });
    },
  })
);
```

### 4. 事件追踪 - Document 级别监听

rrweb 在 document 上监听各种事件：

```javascript
// 鼠标/触摸移动
on('mousemove', updatePosition, doc);
on('touchmove', updatePosition, doc);
on('drag', updatePosition, doc);

// 滚动
on('scroll', updatePosition, doc);

// 输入
on('input', eventHandler, doc);
on('change', eventHandler, doc);

// 媒体交互
on('play', handler, doc);
on('pause', handler, doc);
on('seeked', handler, doc);
on('volumechange', handler, doc);
```

### 5. MutationBuffer - 批量处理

rrweb 使用 `MutationBuffer` 类来批量处理和去重 mutation：

```javascript
// 源码位置: packages/rrweb/src/record/mutation.ts
class MutationBuffer {
  private texts: textCursor[] = [];
  private attributes: attributeCursor[] = [];
  private removes: removedNodeMutation[] = [];
  private addedSet = new Set<Node>();
  private movedSet = new Set<Node>();
  private droppedSet = new Set<Node>();

  public processMutations = (mutations: mutationRecord[]) => {
    mutations.forEach(this.processMutation);
    this.emit(); // 批量发送
  };

  public emit = () => {
    if (this.frozen || this.locked) return;
    
    // 去重和整理后发送
    const payload = {
      texts: this.texts.filter(...),
      attributes: this.attributes.filter(...),
      removes: this.removes,
      adds,
    };
    
    this.mutationCb(payload);
    
    // 重置
    this.texts = [];
    this.attributes = [];
    // ...
  };
}
```

---

## 重要发现：rrweb 没有实现事件-变化因果关联

### rrweb 的设计目标

rrweb 的核心目标是**"录制和回放"**，而不是**"分析因果关系"**：

1. **分别记录**事件（鼠标、点击、输入等）
2. **分别记录** DOM 变化（通过 MutationObserver）
3. 通过**时间戳**在回放时同步两者

### rrweb 没有解决的问题

> **rrweb 并没有追踪"是哪个事件处理函数导致了 DOM 变化"**

这正是 Sharingan 需要解决的核心问题。rrweb 的方案不能直接满足我们的需求。

---

## rrweb Chrome 扩展的注入方式

### 官方扩展（Manifest V2）

项目地址：https://github.com/rrweb-io/rrweb-chrome-extension

**架构图**：

```
┌─────────────────────────────────────────────────────────────┐
│  background.js                                              │
│  ↓                                                          │
│  chrome.tabs.executeScript(tab.id, { file: "inject.js" })  │
└─────────────────────────────────────────────────────────────┘
                              ↓ 直接注入到 Main World
┌─────────────────────────────────────────────────────────────┐
│  inject.js (打包好的 rrweb 库)                               │
│  - 直接运行在页面的 Main World                                │
│  - 可以劫持所有原生 API                                       │
│  - 可以追踪所有事件监听器                                      │
└─────────────────────────────────────────────────────────────┘
```

**关键代码**：

```javascript
// background.js
chrome.browserAction.onClicked.addListener(function(tab) {
  // Manifest V2 的 executeScript 默认就是注入到 Main World
  chrome.tabs.executeScript(tab.id, {
    file: "inject.js"
  });
});
```

**优点**：极其简单，一行代码搞定注入。

**问题**：Manifest V2 已被 Chrome 废弃，不再接受新的 V2 扩展。

### TempusRec 项目（Plasmo/V3）

项目地址：https://github.com/Athul-13/TempusRec-session_recorder

该项目使用 Plasmo 框架，在 Content Script 中直接 import rrweb：

```javascript
// content.js - 运行在 Isolated World
import * as rrweb from 'rrweb';

recorder = rrweb.record({
  emit(event) {
    events.push(event);
  },
});
```

**局限性**：
- ✅ MutationObserver 可以工作（DOM 是共享的）
- ✅ 事件监听可以工作（document 事件）
- ❌ **API 劫持不完整**（`CSSStyleSheet.prototype.insertRule` 等）
- ❌ **无法追踪页面 JS 注册的事件处理函数**

---

## 可借鉴的技术

| 技术 | rrweb 实现 | Sharingan 应用 |
|------|-----------|---------------|
| Proxy 劫持 CSS API | `CSSStyleSheet.prototype.insertRule` 等 | 可直接借鉴 |
| hookSetter 劫持属性 | `HTMLInputElement.prototype.value` 等 | 可补充 `element.className` 赋值追踪 |
| MutationBuffer 批量处理 | 去重、批量发送 | 可借鉴去重逻辑 |
| Document 级事件监听 | `on('mousemove', ...)` | 已实现 |
| 文件注入方式 | `chrome.tabs.executeScript` + file | 可改为 `chrome.scripting.executeScript` + files |

---

## 建议的改进方案

### 基于 rrweb 经验的简化架构

```
┌──────────────────────────────────────────────────────────────┐
│  Background Script                                           │
│  ↓                                                           │
│  chrome.scripting.executeScript({                            │
│    target: { tabId },                                        │
│    world: 'MAIN',           // 关键！指定 Main World         │
│    files: ['injected.js']   // 使用预编译的文件               │
│  })                                                          │
└──────────────────────────────────────────────────────────────┘
                              ↓
┌──────────────────────────────────────────────────────────────┐
│  injected.js (Main World)                                    │
│  - addEventListener 劫持 + snapshot-diff                      │
│  - 通过 window.postMessage 发送数据                           │
└──────────────────────────────────────────────────────────────┘
                              ↓ window.postMessage
┌──────────────────────────────────────────────────────────────┐
│  Content Script (Isolated World)                             │
│  - 监听 message 事件                                          │
│  - 转发给 Background/DevTools                                 │
└──────────────────────────────────────────────────────────────┘
```

### 改进点

1. **用 `files` 替代 `func`**
   - 当前使用 `func: new Function(code)` 动态生成函数
   - 改为 `files: ['injected.js']` 使用预编译文件
   - 更容易调试，绕过某些 CSP 限制

2. **简化通信**
   - Main World 脚本通过 `window.postMessage` 发送数据
   - Content Script 监听 `message` 事件接收
   - 这是 rrweb 也在用的标准模式

3. **增加 Property Setter 劫持**
   ```javascript
   // 追踪 element.className = 'xxx' 这种直接赋值
   Object.defineProperty(Element.prototype, 'className', {
     set(value) {
       // 记录变化
       const oldValue = this.getAttribute('class');
       originalSetter.call(this, value);
       recordChange(this, 'className', oldValue, value);
     }
   });
   ```

---

## 对比总结

| 对比项 | rrweb | Sharingan |
|--------|-------|-----------|
| **目标** | 录制和回放 | 分析事件与变化的因果关系 |
| **DOM 追踪** | MutationObserver | Snapshot-Diff |
| **事件追踪** | Document 级监听 | addEventListener 劫持 |
| **因果关联** | ❌ 无，通过时间戳同步 | ✅ 直接在事件处理函数前后做 diff |
| **运行环境** | 页面脚本 / Isolated World | Main World（必须） |

---

## 结论

1. **rrweb 的 Proxy/hookSetter 技术值得借鉴**，但其架构不能直接解决事件-变化因果关联问题。

2. **Sharingan 的 snapshot-diff 方案是正确方向**，rrweb 也没有更好的替代方案。

3. **注入方式可以简化**：参考 rrweb 官方扩展，使用 `files` 参数替代动态 `func`，并采用 `window.postMessage` 进行跨世界通信。

4. **Main World 注入是必须的**：这是追踪页面 JavaScript 事件处理函数的唯一方式。

---

## Sharingan 实际应用

基于 rrweb 的分析，Sharingan 已实现以下改进：

### 1. 独立注入脚本文件

**文件**: `public/injected.js`

```javascript
// 借鉴 rrweb：使用独立文件而非内联代码
// 优点：易于调试、绕过 CSP 限制、代码更清晰
```

### 2. 使用 files 参数注入

**文件**: `src/background/index.ts`

```typescript
// 借鉴 rrweb chrome extension
await chrome.scripting.executeScript({
  target: { tabId },
  world: 'MAIN',
  files: ['injected.js'],  // 使用预编译文件
});
```

### 3. 使用 postMessage 通信

**Content Script → Injected Script**:
```typescript
window.postMessage({
  source: 'sharingan-content',
  type: 'ACTIVATE',
  data: { selector }
}, '*');
```

**Injected Script → Content Script**:
```javascript
window.postMessage({
  source: 'sharingan-injected',
  type: 'EVENT_WITH_CHANGES',
  data: { event, changes }
}, '*');
```

### 4. Proxy 劫持 CSS API

```javascript
// 借鉴 rrweb
CSSStyleDeclaration.prototype.setProperty = new Proxy(originalSetProperty, {
  apply(target, thisArg, args) {
    const result = Reflect.apply(target, thisArg, args);
    // 记录变化
    return result;
  }
});
```

### 5. Property Setter 劫持

```javascript
// 借鉴 rrweb 的 hookSetter
function hookPropertySetter(prototype, propertyName, callback) {
  const descriptor = Object.getOwnPropertyDescriptor(prototype, propertyName);
  if (!descriptor || !descriptor.set) return;
  
  Object.defineProperty(prototype, propertyName, {
    ...descriptor,
    set(value) {
      const oldValue = this[propertyName];
      originalSetter.call(this, value);
      callback(this, propertyName, oldValue, value);
    }
  });
}
```

---

## 参考链接

- [rrweb 主仓库](https://github.com/rrweb-io/rrweb)
- [rrweb Chrome 扩展](https://github.com/rrweb-io/rrweb-chrome-extension)
- [rrweb 文档](https://www.rrweb.io/)
- [Chrome Extension Manifest V3 迁移指南](https://developer.chrome.com/docs/extensions/mv3/intro/)
