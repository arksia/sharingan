# Sharingan

Sharingan 正在重构为一个浏览器事件因果分析工具。

当前仓库的目标是：

- 让用户选定一个目标子树
- 分析哪个用户事件触发了哪些 DOM / CSS 变化
- 把同步变化和常见异步链路区分清楚

当前设计文档见：

- [因果分析器设计文档](./docs/superpowers/specs/2026-04-03-sharingan-causality-analyzer-design.md)

当前阶段说明：

- 旧的 content-script snapshot-diff 方案已经开始清理
- DevTools 面板已切换到新的三栏工具化骨架
- Main World recorder 仍处于待实现状态

在 recorder、持久化和面板正式实现完成前，README 不再声明旧版功能特性。
