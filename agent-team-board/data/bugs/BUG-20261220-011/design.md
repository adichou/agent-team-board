# 设计 — BUG-20261220-011 清单对比中的添加文件要改成弹层提示

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-018（`atb list` 核验存在，状态 done）。该需求实现清单对比手动补充时，把添加界面做成了页签内**就地面板**（`renderDiffAddPanel` 拼在 `renderDiffPane` body 末尾）；本 Bug 要求这一界面改为弹层呈现。功能内容本身（分类、候选、手填、目录批量、历史）不是本单范围。

## 根因分析

问题出在 `scripts/web/build.js` 的渲染层：

- `renderDiffAddPanel(d)`（约 661 行）返回 `<section class="bld-diff-add-panel" role="group" aria-label="添加文件到清单">…</section>`；
- `renderDiffPane(v)`（约 784 行）把它直接拼在 `.bld-diff-split`（左列表 + 右详情分栏）之后：`${renderDiffAddPanel(d)}`——所以面板永远是清单对比分栏下方的一块内嵌内容，不会独立成层；
- 对照同一文件里已有的弹层形态：`renderDeleteConfirm()` / `renderPushConfirm()`（约 970 / 993 行）都用 `<div class="rel-modal-wrap" role="dialog" aria-label="…"><div class="rel-modal">…` 的固定遮罩 + 居中卡片结构（样式见 `scripts/web/style.css` 约 3270 行 `.rel-modal-wrap { position: fixed; inset: 0; … }`）。添加文件当时没有套用这个模式，属于实现形态与页面既有交互形态不一致，不是数据或接口问题。

调用链核对（四道检查步骤四）：面板内所有交互（`openDiffAddPanel` / `closeDiffAddPanel` / `submitDiffAdd` / `toggleDiffAddFile` / `updateDiffAddCategory` / `updateDiffAddManual` / 目录预览与确认）都在事件接线处（`build.js` 约 1310–1335 行）经 `data-*` 选择器绑定到容器内部的控件上，不依赖面板是 `section` 还是弹层容器；容器外没有其他使用点读取 `.bld-diff-add-panel` 类名或 `role="group"`，换容器不影响 actions 层与后端接口。

## 方案

只改 `scripts/web/build.js` 的渲染与必要样式，不改 actions 层与后端：

1. `renderDiffAddPanel` 返回结构改为既有弹层模式：`<div class="rel-modal-wrap bld-diff-add-wrap" role="dialog" aria-label="添加文件到清单"><div class="rel-modal"><h4>添加文件到清单</h4> …原面板全部内容… </div></div>`；`aria-label` 保持「添加文件到清单」，既有用例选择器（`[aria-label="添加文件到清单"]`）继续可用。
2. 面板内部内容与顺序不变（分类单选 → 候选列表 → 手填路径 → 目录批量 → 历史 → 说明 → 错误 → 取消 / 添加）；打开 / 关闭仍由 `openDiffAddPanel` / `closeDiffAddPanel` / 添加成功后的既有收起逻辑驱动，事件接线不动。
3. 如弹层内容较高，在 `.rel-modal` 上为该弹层加最大高度与内部滚动（沿用现有主题变量），不加新交互。
4. 界面演示与验收口径见 README「界面设计」节与 [ui-demo.html](./ui-demo.html)。

**开源选型（REQ-20260909-015）**：不引入新开源库——弹层复用页面既有 `.rel-modal-wrap` / `.rel-modal` 组件与样式，无合适的更小依赖可换，引入成本高于复用既有实现；本条目不创建 licenses.md。

## 风险与边界

- 既有用例影响：`scripts/tests/ui/build/` 下 7 个文件引用「添加文件 / diff-add」相关选择器（清单见 test-cases.md 影响说明）。断言主要走 `[aria-label="添加文件到清单"]`、`[data-diff-add-*]`、`#bldDiffAdd*` 与视图文本，均与容器形态解耦；改为弹层后预期仍成立。开发完成后须全量跑 `npm test` 复核，不逐个豁免。
- 遮罩点击不关闭：与删除 / 推送确认弹层口径一致（避免误触丢失已填内容）；用户经「取消」或添加成功退出。
- 忙碌态（添加中 / 预览中）下弹层不得被重复打开产生双层；`openDiffAddPanel` 既有幂等行为保持。
- 本单只改呈现形态：分类、候选、手填、目录批量、历史、后端接口行为均不变，不在本单扩展新功能。
