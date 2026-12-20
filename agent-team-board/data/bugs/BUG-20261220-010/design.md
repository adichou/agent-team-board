# 设计 — BUG-20261220-010 复制分析提示词移到添加文件按钮左边

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-018（已经 `ls data/requirements/` 核验单号存在）。排查过程：REQ-20261216-017 上线时页首只有「说明文字 → 复制分析提示词」；REQ-20261216-018 增加「添加文件」按钮时把它插在了说明文字与提示词控件之间（`renderDiffPane` 的 `${lead}${addOpen}<div class="bld-diff-prompt">…`），高频的复制提示词按钮被挤到低频的添加文件按钮右边，主次颠倒。

## 根因分析

`scripts/web/build.js` 的 `renderDiffPane`（清单对比页首渲染）里，页首容器的拼接顺序是「说明文字 lead → 添加文件按钮 addOpen → 提示词控件 div.bld-diff-prompt」；配套 CSS（scripts/web/style.css `.bld-diff-head`，justify-content: space-between，说明文字 flex: 1 1 auto）让两个按钮按 DOM 顺序排在右侧，于是「复制分析提示词」落在「添加文件」右边。上下文调用链核对（四道检查步骤四）：`diffPromptControl` 只被 `renderDiffPane` 调用一处；`lockPublishedControls` 只改按钮禁用态与 title，不涉及位置；既有测试均按角色（`[data-diff-prompt]` / `[data-diff-addopen]`）定位，无顺序断言，换位不影响其他使用点。

## 方案

调整 `renderDiffPane` 页首拼接顺序为「lead → 提示词控件（按钮 + 反馈）→ 添加文件」，即把 `<div class="bld-diff-prompt">${diffPromptControl(v)}</div>` 移到 `${addOpen}` 之前；布局样式沿用现有 `.bld-diff-head` flex 规则，不需要新增 CSS（同步更新 style.css 里 018 页首行的注释文字使描述与新顺序一致）。成功 / 失败反馈仍渲染在提示词按钮右侧（`diffPromptControl` 内部结构不动），因此反馈自然落在两按钮之间。

**开源选型（REQ-20260909-015）**：本单是既有 DOM 顺序调整，无新增能力，不引入开源库（无合适库 / 引入成本高于自研均不适用——无需选型）。

## 风险与边界

- 只动页首一行 DOM 顺序，不改任何文案、样式与交互逻辑；i18n 无新增键。
- 既有页面用例均按按钮角色定位（已逐文件核对 release-diff-* 系列），无水平顺序断言，预期全部保持绿。
- 新增 1 个红灯回归用例锁定新顺序（见 test-cases.md），实现合入后转绿。
- 「待确认」：无。
