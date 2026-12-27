# 设计 — BUG-20261220-012 清单对比「添加文件到清单」面板：勾选一个文件后候选列表跳回第一个文件

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261219-005（经 `atb list` 核验真实存在）。该单修复了「清单对比左栏点选文件后重绘跳顶」，但保护只覆盖左侧文件清单容器 `.bld-diff-list`；同一机制下「添加文件到清单」面板的候选列表 `.bld-diff-add-list` 也是 `overflow: auto` 的独立滚动容器（scripts/web/style.css：`.bld-diff-add-list { max-height: 220px; overflow: auto; }`），当时未被纳入保护范围，属于同一类回归的漏改点。

## 根因分析

1. 交互链：候选复选框 `change` → `buildActions().toggleDiffAddFile(path, checked)`（scripts/web/actions/build.mjs）→ 更新 state → 全量 `render()`（scripts/web/build.js）→ `view.innerHTML = …` 整页重绘。
2. 重绘把 `.bld-diff-add-list` 整个换成新节点，新节点 `scrollTop` 从 0 开始——勾选后列表跳顶、显示第一个文件。分类单选（`updateDiffAddCategory`）与手填输入（`updateDiffAddManual`）走同一条重绘链，同样会重置滚动。
3. 既有对照修复：`render()` 里已有「重绘前记录 `.bld-diff-list` 的 `scrollTop` 与内容签名 `f_diffListSignature`，重绘后签名一致才恢复」（scripts/web/build.js 约 1177-1190 行，BUG-20261219-005）。候选列表没有对应逻辑，这是唯一缺口；步骤四调用链核查结论：项目内其他 `overflow: auto` 容器各有独立生命周期或已有保护，无第三个同类漏改点。

## 方案

沿用 BUG-20261219-005 的既有模式，不新造机制：在 `render()` 重绘前后对 `.bld-diff-add-list`（以及同面板内同容器的历史列表如涉滚动）做「记录 scrollTop + 内容签名 → 签名一致则恢复」。签名口径取候选复选框路径集合（勾选态变化不改签名，增删候选改签名），与 EXPECT-03 的豁免口径一致。纯前端改动，不涉及前后端接口。

**开源选型（REQ-20260909-015）**：不引入开源库——这是项目内部既有滚动保持模式的一处补漏（约十行），引入滚动管理库的成本远高于自研；无合适库的原因：该行为与项目自有渲染状态机强耦合，通用库无法直接套用。

## 风险与边界

- 恢复滚动不得掩盖候选集合真实变化：签名必须包含候选路径集合，增删候选时沿用原有跳顶行为，避免「添加后残影」。
- 分类单选切换后列表内容不变，属于应恢复滚动的场景（EXPECT-02）；若实现按「签名含分类选中态」处理会误重置，用例 SC-02 会拦住。
- 面板每次打开（openDiffAddPanel）允许从顶部开始，不在保护范围内。
