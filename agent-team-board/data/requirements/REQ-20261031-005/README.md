# REQ-20261031-005 blackbox扩展：六模块真缺口补齐与site布局场景组

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:30:29.460Z

## 描述

现有 6 模块真缺口 10 项：actor-name、一键迁移（bug-20260924-001）、语言切换（i18n-lang）、内测页签（bug-20260930-008）、会话入口×2（session-entry / session-entry-copy）、工作区深链（workspace-entry）、任务二级页签（tasks-tabs）共 8 项在对应模块补 SC 场景后原文件退役；topbar-overflow 与 portrait-board 新建 blackbox/site/ 目录（与 build/setting 平行）承载全局布局/响应式真实渲染场景（窄窗口顶栏降级、窄屏单列+覆盖抽屉，setViewportSize 驱动，无头默认支持），顶层两个静态契约文件保留作快速回归层。

## 验收标准

- [ ] 8 项模块内缺口各自补出 SC 场景（actor-name → SC-REQ-DETAIL；一键迁移/语言切换 → SC-SETTING；内测页签 → SC-BUILD；会话入口×2/工作区深链/二级页签 → SC-TASK），补齐后 8 个原顶层测试文件退役
- [ ] 新建 blackbox/site/ 目录与布局场景（SC-SITE-*）：窄窗口顶栏降级（省略号/按钮不遮挡/≤640 换行）、窄屏单列列表+详情覆盖抽屉；场景经 setViewportSize 驱动并在无头模式通过
- [ ] topbar-overflow.test.mjs 与 portrait-board.test.mjs 静态契约保留在 scripts/tests/ 顶层
- [ ] `npm test` 全量通过
