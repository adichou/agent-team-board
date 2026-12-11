# 设计 — REQ-20261210-010 设置模块中的 Git 工作流要增加 worktree 的相关说明

> 由 Agent 在 /dev 开发前补充，人可随时批注。分析阶段（2026-12-11，refine-7）先填方案要点；实现细节以开发为准。

## 背景

设置页「Git 工作流」面板（`scripts/web/app.js` 的 `f_gitWorkflowAreaHtml`，REQ-20260911-009 引入）现在只有分支状态行 +「切换至 dev 分支」按钮；早年面板下方的职责描述句随 REQ-20261031-001 单屏面板化下线。而开发流程自 REQ-20261125-005 起以独立工作区（git worktree）为载体，产品内没有任何就地说明。本单在面板补一段静态说明，机制事实以 `scripts/lib/worktree.mjs` 头注释与 AGENTS.md / GUIDE.md 既有口径为准。

## 方案

- **改动面**：只改 `f_gitWorkflowAreaHtml` 的两个稳态分支（正常 / 非 git 仓库）返回的 HTML——在操作按钮行（`dep-toolbar`）之下追加一个 `<details class="settings-fold"><summary>独立工作区（worktree）说明</summary>…</details>`，展开体用 `muted small` 段落写 README 规格列出的关键事实。加载中 / 读取失败两个过渡态不渲染说明区（SC-4）。不新增接口、不新增状态、不改事件绑定。
- **样式**：复用既有 `settings-fold` 折叠样式（官网配置面板「官网仓库同步机制说明」同款），不新增 CSS。
- **i18n**：新增文案集中在 `scripts/web/i18n.js`，中文原文为键补静态英文词条（摘要行与四段正文），既有 i18n 测试护栏校验同步。
- **开源选型（REQ-20260909-015）**：纯静态文案改动，不引入任何新库，无 licenses.md。

**测试方案**（分析阶段已登记，见 test-cases.md）：新增 `scripts/tests/ui/setting/git-workflow-worktree-note-req-20261210-010.test.mjs`，四个页面黑盒用例（SC-1～SC-4）经 `i_openSettings`（`scripts/tests/lib/setting_util.mjs`，底层 `i_openBoard` 内存世界 + lite 分支沙盒）从真实设置页驱动：SC-1 断言说明区内容锚点、SC-2 用 `git: false` 装配非 git 仓库、SC-3 断言默认收起/展开与面板切换往返保持、SC-4 注入 `/api/git/branch-state` 503 故障后断言错误态无说明区并经 `#gwRetry` 恢复。登记时全部为红灯（行为未实现），实现后跑绿。

## 风险与边界

- 说明为纯静态文案，关键事实词（`<项目目录>-worktrees/<条目编号>/`、`atb/<条目编号>`、`atb/parked/<条目编号>`、`runtime/workspaces/` 等）在规格中固化为断言锚点；措辞微调不能丢失这些锚点，否则对应用例红灯。
- 面板切换只翻 `hidden`、不重建 DOM（`f_bindSettingsNav`），说明区展开状态在切换往返后自然保持；面板重绘（重试、切 dev）会重建 HTML，说明区回默认收起——SC-3 / SC-4 的断言以此为据。
- 不改变 worktree 机制本身的行为；若未来机制变化（路径、分支命名），须同步修订本单说明文案与锚点断言。
