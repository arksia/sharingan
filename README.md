# Sharingan - DOM 变化分析器

一个 Chrome 浏览器扩展，用于录制和分析页面 DOM 操作，帮助前端工程师理解和复刻网站效果。

## 功能特性

- **元素选择器**：在页面上选择要监控的目标元素
- **事件追踪**：记录触发 DOM 变化的用户事件（click、scroll、input、drag 等）
- **DOM 变化监听**：使用 MutationObserver 捕获所有 DOM 变化
- **样式分析**：监控 CSS 样式的变化
- **动画捕获**：分析 CSS 动画和过渡效果（记录开始/结束状态）
- **异步追踪**：通过 API Hook 关联延迟执行的 DOM 变化（setTimeout、Promise 等）
- **代码生成**：根据分析结果生成可复用的 HTML/CSS/JS 代码

## 技术栈

- **框架**：Vite + CRXJS + TypeScript + React
- **UI**：TailwindCSS
- **存储**：IndexedDB (Dexie.js)
- **状态管理**：Zustand

## 开发

### 安装依赖

```bash
pnpm install
```

### 开发模式

```bash
pnpm dev
```

开发服务器启动后，在 Chrome 中加载扩展：

1. 打开 `chrome://extensions/`
2. 启用"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择 `dist` 目录

### 构建

```bash
pnpm build
```

构建产物位于 `dist` 目录。

## 使用说明

1. **开始录制**：点击扩展图标，然后点击"开始录制"按钮
2. **选择元素**：在页面上移动鼠标，高亮显示的元素会被监控，点击选中
3. **交互测试**：与页面进行交互（点击按钮、输入文字、滚动等）
4. **停止录制**：点击"停止录制"按钮
5. **查看分析**：在 DevTools Panel 中查看详细的分析结果
6. **生成代码**：在"代码生成"标签页中生成可复用的代码

## 项目结构

```
src/
├── manifest.ts              # Chrome 扩展配置
├── background/
│   └── index.ts             # Service Worker
├── content/
│   ├── index.ts             # Content Script 入口
│   ├── selector.ts          # 元素选择器
│   ├── async-tracker.ts     # 异步 API Hook
│   ├── event-tracker.ts     # 事件追踪
│   └── observers/
│       ├── mutation.ts      # DOM 变化监听
│       ├── style.ts         # 样式变化监听
│       └── animation.ts     # 动画监听
├── popup/                   # Popup UI
├── devtools/                # DevTools Panel
├── shared/
│   ├── types.ts             # 类型定义
│   ├── messaging.ts         # 消息通信
│   └── storage.ts           # 数据存储
└── utils/
    └── css-selector.ts      # CSS 选择器生成
```

## 注意事项

- 图标文件（`public/icons/`）目前是占位文件，需要替换为真正的 PNG 图标
- 首次使用前需要刷新目标页面以注入 Content Script

## License

MIT
