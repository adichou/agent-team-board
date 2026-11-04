# 设计 — BUG-20261102-004 挂起决策保存中关闭重开后忙态残留

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261007-001（编号已经 `atb list` 核验存在，状态 submitted）
- 说明：REQ-20261007-001 View–Action 分层把挂起保存拆进
  `scripts/web/actions/holds.mjs#saveHoldAnswers`（`holdSide.busy` + `holdSide.seq` 面板代
  token + `mine()` 迟到隔离），但 `openHoldPanel` 重开面板只递增 seq、不复位
  `holdSide.busy`，也不复位保存按钮忙态显示——旧保存的 `finally` 因 `mine()` 为假不再回写，
  残留忙态从此无人释放。REQ-20261031-004（`atb list` 核验存在，状态 in-progress）逐例 P
  迁移时以 SC-REQ-HOLD-10 真实复现并暂标 todo（`migrationBlocker` 即本单），BUG-20260923-001
  同类问题（confirmSide）已按「重开 / 关闭复位忙标志」口径修复，holdSide 是漏网的同型点。
- 现象佐证：`scripts/web/app.js` `showHoldPanel` 不触碰 `#holdPanelSave` 的 disabled /
  「保存中…」文案；`scripts/web/actions/app.mjs` `openHoldPanel` / `closeHoldPanel` 均无
  `holdSide.busy` 复位（对比同文件 `openConfirmPanel` / `closeConfirmPanel` / `closeEditPanel`
  均有复位注释 BUG-20260923-001）。

## 根因分析

1. **重开不复位忙标志**：保存中 `holdSide.busy = true`、`setHoldSaveBusy(true)`（按钮禁用、
   文案「保存中…」）。此时再次从受阻卡点作答入口，`openHoldPanel` 递增 `holdSide.seq`
   （旧保存回调全部失效），但 `busy` 与按钮忙态原样保留——新面板一打开就是「保存中」。
2. **旧保存 finally 被 token 隔离**：`saveHoldAnswers` 的 `finally` 仅在 `mine()`
   （`open && seq 同代 && id 相同`）为真时复位忙态；重开已换代，旧响应返回后不再回写——
   这是 REQ-20261007-001 期望的迟到隔离语义，本身正确；问题在开面板侧没有配套复位，隔离
   之后忙态成了孤儿。
3. **新保存被忙态闸门拦死**：`saveHoldAnswers` 入口 `if (holdSide.busy) return;`——残留
   busy 为真时新保存永远静默不提交；保存中关闭入口（`requestClosePanel('hold')`）又因
   `!holdSide.busy` 门控被阻止，用户只能刷新页面，与 SC-REQ-HOLD-10 复现一致。

## 方案

对齐同仓既有口径（BUG-20260923-001 对 confirmSide 的修复模式），三个小改动：

1. **重开复位**：`openHoldPanel`（`scripts/web/actions/app.mjs`）在递增 seq 后置
   `holdSide.busy = false`——新面板实例从零开始，允许立即保存新答案；旧保存的迟到回调仍被
   seq token 隔离，不会解锁 / 覆盖新保存，也不写旧反馈。
2. **关闭复位**：`closeHoldPanel` 同步置 `holdSide.busy = false`——与 `closeEditPanel` /
   `closeConfirmPanel` 同口径；关闭后代号已递增，旧回调失效，忙标志不再跨开合滞留。
   `requestClosePanel('hold')` 的 `!busy` 门控保持不变——保存中关闭按钮与 Esc 的既有阻止
   行为不变（验收第 6 条）。
3. **按钮显示复位**：`showHoldPanel`（`scripts/web/app.js`，View 层）调用
   `setHoldSaveBusy(false)`，与 `showEditPanel` 调 `setEditBusy(false)` 同构——面板每次
   展示时保存按钮恢复可用文案「保存决策」，读取中 / 读取失败 / 无决策项视图不出现无故
   持续忙态。

测试收口：`scripts/tests/blackbox/requirements/hold-panel-isolation.test.mjs` 的
SC-REQ-HOLD-10 去掉 `{ todo: 'BUG-20261102-004 待单独修复' }` 标记正式生效（先跑红复现，
修复后跑绿）；`scripts/tests/lib/blackbox-migration-ledger.json` 中 holds-completion.mjs 的
`lateSaveCannotReleaseNewPanelBusy` 场景改为 blackbox 归宿（removed = true），退役
`scripts/tests/to-do/contract-holds-completion-bug-20261102-004.mjs` 保留例——迁移 blocker
（本单）已解除。

**开源选型（REQ-20260909-015）**：未引入第三方库。无合适库的原因：改动点是既有状态机内
三处忙标志 / 按钮态复位的时序修正，属一次性逻辑修正，无成熟库可复用，引入库反而增加
依赖面。

## 风险与边界

- **迟到旧响应不影响新保存**：隔离语义不变——旧保存成功 / 失败消息、`renderHoldProgress`
  回写、忙态复位全部只在同代面板生效（`mine()`）；跨代仅保留 `refreshHolds` / `poll` 全局
  刷新。SC-REQ-HOLD-10 断言：旧响应返回时新保存按钮保持禁用、不显示「草稿已保存」、输入
  保留为第二版；新响应返回后才恢复可用并展示新结果；保存不隐式复工。
- **保存中关闭行为不变**：`requestClosePanel('hold')` 的 busy 门控未动，保存中关闭按钮与
  Esc 依旧被阻止；只有重开入口会换代并复位。
- **无新分支**：三处修改均为无条件直线语句（busy 复位 + `setHoldSaveBusy(false)`），不引入
  新分支；改动函数为 `openHoldPanel` / `closeHoldPanel` / `showHoldPanel`，其调用方与既有
  分支结构不变。
- **范围边界**：`editSide` 的同型行为不在本单范围（编辑面板打开前必先关闭旧面板且关闭已
  复位 busy，无复现路径）；如发现问题另行登记。
- **验证口径**：按批次指示未执行 `npm test` 全量与插桩覆盖率自证；本次运行激活用例
  SC-REQ-HOLD-10（红→绿）与同域回归 `requirements-holds.test.mjs`（13/13），全量以人工
  后续 `npm test` 为准。
