# 设计 — REQ-20261218-012 条目的黄色字体的状态详细说明需要在基本信息面板呈现

> 由 Agent 在分析阶段完善（atb-refine v2，2026-12-19），人可随时批注。

## 背景

看板卡片的工作区标注（scripts/web/app.js `f_wtFlagHtml`）在停放、合回失败、清理待处理三类警示状态下带原因与路径详情，但这些详情在详情抽屉里各有缺口：停放原因（除「交回分析：」开头、顶部停放提示条覆盖的场景外）与合回失败原因只在卡片悬停提示里；清理待处理的工作区路径在抽屉里任何位置都不显示。本单把三类警示状态的状态词、完整原因、完整路径收进详情抽屉「基本信息」页签（人工作答第 1 轮 q1 确认口径：覆盖所有黄色工作区状态详情、与卡片一致、包含工作区路径）。

## 方案

（技术选型、接口设计、影响面）

展示层改动，不改工作区记录：所需字段看板载荷基本已带（scripts/lib/core.mjs `f_attachWorktreeSummaries` 列表摘要下发 path / state / reason / returnReplanned / valid，cleanup-pending 由 rec.cleanup 判定）；唯一缺口是详情接口 `i_getItemDetail` 的工作区视图（`i_worktreeView`）不带 returnReplanned，实现里在 `i_getItemDetail` 按同一判定函数 `f_returnReplanned` 给 `detail.worktree` 补附加该结论字段（只附加结论，记录不改写、既有字段不动），抽屉无论从列表还是详情拿数据都同口径。

改动点（scripts/web/app.js）：

1. `f_renderDrawer` 的基本信息 meta-grid：新增整行 `<div class="wt-status-row" data-wt-status>`（布局沿用 `.analysis-test-row` 整行模式），渲染条件 = `it.worktree` 存在且 `state ∈ { parked, merge-failed, cleanup-pending }`。行内：
   - 状态词徽标：`<span class="flag hold-flag|confirm-flag">`，文案与卡片标注同词（已停放 / 合回失败 / 已合回，清理待处理；不携带 data-wt-flag 属性，避免与卡片标注的点击打开详情语义混淆）；
   - 原因全文：`<div class="wt-status-reason" data-wt-status-reason>`，有原因且非 replanned 停放才渲染（replanned 判定用 `worktree.returnReplanned === true`，与卡片口径一致）；无原因不渲染该元素、不留空行；
   - 路径行：`<div class="wt-path-row">` 内 `<span class="wt-path mono" data-wt-path title="…">` + `f_wtCopyButtonHtml('info')` 复制按钮（复用既有 data-copy-wt 绑定，点击复制 it.worktree.path）；路径缺失时不渲染路径行。
2. 「工作区」单行字段（现有 `wtInfoPath && !wtPathAtTop` 分支）：警示状态下不再渲染（被状态行取代）；在途 active 状态维持现状。
3. 顶部提示条 `f_wtNoticeHtml` 与卡片标注 `f_wtFlagHtml` 不改。
4. i18n（scripts/web/i18n.js）：新增静态词条「工作区状态」→ "Workspace status"；状态词复用既有词条（已停放 / 合回失败 / 已合回，清理待处理 均已有 EN）。原因与路径是用户数据，不走翻译。
5. style.css：`.wt-status-row` 整行样式（参照 .analysis-test-row），徽标复用既有 .flag 变体，不新增配色。

**开源选型（REQ-20260909-015）**：纯界面展示改动，无新增外部依赖，不创建 licenses.md。

## 用例文件与扩展名口径

分析红灯用例放 `scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs`（JS、code-ref-js 登记）。任务快照的 TypeScript 生成约定按项目实际工具链落地：本仓库 `npm test` 只发现 `*.test.mjs`（package.json test 脚本 glob），Node 22.12 无 TS 加载器、清单未声明 tsx，`.test.ts` 用例在红灯核验里会以「缺少 tsx 加载器」装配失败（scripts/lib/stack-support/ts/lintest-info.mjs `f_tsUnavailableReason`），不属于有效断言红灯；本单是纯 .mjs 测试新增，不引入 TS 源文件，沿仓库既有测试形态。

## 风险与边界

- 顶部提示条、卡片标注、运行记录「工作区」格、atb show 的 CLI 输出都不在本单改动范围；其既有行为由 REQ-20261125-005、BUG-20261212-001、REQ-20261204-004 的既有用例守护。
- 既有用例冲突裁决（2026-12-19 交回分析轮）：REQ-20261125-005 SC-33 原断言「清理待处理时基本信息隐藏路径与复制入口」（BUG-20261126-004 旧口径）与同词文本 last() 可见，与本单确认规格（SPEC-01/03，人工作答确认清理待处理详情含工作区路径）不可同时满足；裁决保留本单口径，SC-33 已按新行为修订（提示条按 `.wt-notice` 定位、基本信息断言状态行按记录显示完整路径与复制入口），修订明细留档在 REQ-20261125-005 `test-cases.md` 文末「用例修订记录（2026-12-19）」。在途 active 工作区的既有呈现（含失效目录隐藏路径）不变。
- replanned 停放的状态行按卡片口径不带原因（完整原因仍在悬停提示与顶部停放提示条，BUG-20261212-001 口径），面板与卡片信息保持一致。
- cleanup-pending 的状态词用卡片固定文案「已合回，清理待处理」（收口待处理变体由顶部提示条按 verificationPending 区分，本单不改卡片与提示条既有措辞）。
- 状态行详情来自工作区记录，目录失效（valid=false）仍显示——与原因展示不依赖目录存在的既有口径一致（BUG-20261212-001）。
- 停放有效目录的条目，顶部「在途内容」提示条与状态行都带路径（面板自包含，人工作答确认基本信息应含路径）；同一面板内不重复（「工作区」字段让位）。
