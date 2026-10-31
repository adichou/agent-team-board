# REQ-20261031-005 blackbox扩展：六模块真缺口补齐与site布局场景组

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:30:29.460Z

## 描述

现有 6 模块真缺口 11 项：actor-name、一键迁移、语言切换、内测页签、会话入口×2、工作区深链、任务二级页签共 9 项在对应模块补 SC 场景后原文件退役；topbar-overflow 与 portrait-board 新建 blackbox/site/ 目录（与 build/setting 平行）承载全局布局/响应式真实渲染场景（窄窗口顶栏降级、窄屏单列+覆盖抽屉，setViewportSize 驱动，无头默认支持），顶层两个静态契约文件保留作快速回归层。

## 验收标准

- [ ] （待补充）
