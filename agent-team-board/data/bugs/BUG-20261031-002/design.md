# 设计 — BUG-20261031-002 确认面板成功提示被详情重读瞬时清空（用户几乎不可见）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260914-001（`atb show` 核验存在，状态 done）

该单首建挂起确认面板（e3ed1c5）：`confirmDraftAction` / `confirmKeepAction` 成功路径自诞生即为
「`confirmPanelMsg(成功文案)` → `refreshConfirms(true)` → `loadConfirmDetail(true)`」顺序，而
`loadConfirmDetail` 成功后无条件 `renderConfirmForm(d)` 以 `form.innerHTML` 整体重建 `#confirmForm`
（模板内含全新空 `<p id="confirmPanelMsg">`）——成功提示自引入起即被自身后续刷新清空。后续
BUG-20260923-001（面板代 token）与 REQ-20261007-001（action 层收敛）迁移动作代码时保留了该顺序，
缺陷未新增也未修复。黑盒确认面板用例交付于 REQ-20261025-001（process 后端下窗口 ~40-100ms 断言
通常可追上），皮下重构切换 lite 内存后端（本轮进行中）后窗口塌缩至 2-10ms，间歇失败显性化。

## 根因分析

- 直接原因：`renderConfirmForm`（`scripts/web/app.js`）以 `innerHTML` 重建整个 `#confirmForm`，
  内嵌的 `#confirmPanelMsg` 被重建为空节点；成功路径的 `loadConfirmDetail(true)` 在写提示后数十
  毫秒内触发该重建。
- 结构原因：提示元素的生命周期被绑在了「表单内容」的渲染上，而二者生命周期实际不同——提示属于
  「动作结果反馈」（动作触发、动作结束、新输入、面板开合），表单属于「详情数据」（详情回读、
  列表刷新）。二者被放在同一渲染根内，后者重建必然摧毁前者。
- 为什么测试此刻才暴露：提示可见窗口 ≈ 两次回环 + 两次页面渲染耗时。process 后端下 ~40-100ms，
  Playwright 首轮轮询通常赶上；lite 内存后端三连请求个位数 ms 完成，窗口塌缩，轮询永远落在清空
  之后。有头/降速实验与 SC-CONFIRM-06 报错现场（错误文案被第二轮保存成功路径清成空串）均已实证。

## 方案

**方案 A（本单采用）：把 `#confirmPanelMsg` 移出表单重渲染范围，并补「输入 / 新动作即清空」兜底。**

1. **元素挪位（View 层）**：确认面板静态壳中，在 `#confirmForm` 容器同级的稳定位置放置
   `<p id="confirmPanelMsg">`（视觉位置保持：处理说明下方、按钮区上方——两种表单形态共用同一
   位置，与现状一致）；`renderConfirmForm` 两处模板（analyze / develop）删除内嵌的消息节点。
   `confirmPanelMsg()` 函数按 id 取元素，零改动。
2. **提示时效兜底（View 层一行逻辑）**：表单容器监听 `input` 事件即清空当前提示；四个动作
   （草稿 / 挂起 / 核验 / 确认继续）开始时清空当前提示。保证提示永远只反映「最近一次动作」结果，
   不出现「必答已齐」滞留而用户已清空答复的误导。
3. **不改动的部分**：action 层（`scripts/web/actions/confirms.mjs`）零改动；消息触发时机、文案、
   成功/错误样式、面板开合清空（`showConfirmPanel` → `confirmPanelMsg('')`）全部保持。

**不采用**：方案 B（用例改断言落账数据，放弃「反馈可见」断言——丢产品规格）；方案 C（成功后不再
`loadConfirmDetail(true)`——需逐一论证每处回读必要性，且不解决读屏节点身份不稳定问题）。

**UX 影响评估**：对用户是严格改进——成功反馈可见、与错误对称、读屏 live region 持久；重渲染
引发的焦点/滚动行为不变；无新增交互成本。唯一负向风险「提示滞留」由第 2 条兜底消除。

**开源选型（REQ-20260909-015）**：本单为既有 DOM 结构调整，无新依赖引入，不涉及开源库选型（未
使用开源库不创建 licenses.md）。

## 风险与边界

- **样式回归风险**：消息挪出重建容器后，需确认两种表单形态下占位与现有 CSS（`.edit-msg`、面板
  布局）兼容，视觉位置不跳变；实施时以现有截屏对比核验。
- **事件绑定边界**：`renderConfirmForm` 每次 `bindConfirmFormActions(d)` 重新绑定表单内事件；
  `input` 清空监听须绑在稳定的静态壳容器（或面板级委托），避免随重建重复绑定。
- **用例兼容**：`#confirmPanelMsg` 的 id、文本、可见性不变，SC-CONFIRM-02/03/06/07 应无改通过；
  若个别用例隐含依赖「重渲染清空提示」的顺序行为，按规格（提示驻留）修正用例预期并在 test-cases
  记录。
- **范围边界**：仅动确认面板；`editSide` / `holdSide` 等其他侧拉面板的消息节点若存在同构问题，
  另行登记，不搭车。
