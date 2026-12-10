# 设计 — BUG-20261125-004 关闭按钮样式错误

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261107-001（编号经主项目数据目录核验真实存在）。错误弹窗所在的 scripts/web/case-ref.js 随该需求创建（提交 46f5cb01），关闭按钮自创建起即以「关闭」文字按钮实现，不是后续改动引入的回归。

## 根因分析

错误弹窗由 scripts/web/case-ref.js 的 `f_openTips` 渲染：关闭按钮经 `f_el('button', 'close')` 创建后，用 `close.textContent = f_t99('关闭')` 写入文字，没有叉号图形、`title`、`aria-label`，也没有挂看板统一的 `icon-btn` 类。看板其余弹窗（如「变更明细」scripts/web/app.js 第 5835-5836 行、确认弹窗第 5393 行）统一用 `<button type="button" class="icon-btn close" title="关闭" aria-label="关闭">✕</button>` 图标口径，有主题样式覆盖。case-ref.js 的文字按钮没有对应主题样式，深色主题下落到浏览器默认浅色按钮样式，与弹窗深色背景冲突——即截图现象。

## 方案

**开源选型（REQ-20260909-015）**：本单是既有组件的样式口径统一，修复方向为复用项目已有的 `icon-btn close` 按钮口径（✕ 图形 + title / aria-label「关闭」），不引入新依赖、不复制外部源码；无合适开源库可替代，引入成本高于复用项目内既有口径。

## 风险与边界

- 影响面仅错误弹窗右上角关闭按钮；关闭行为（移除弹层、可再次打开）不变。
- 既有用例 SC-CASES-TAB-02 按 `.close` 类定位该按钮：修复保留 `close` 类（类组合变为 `icon-btn close`）即兼容，该用例在分析轮实测仍通过。
