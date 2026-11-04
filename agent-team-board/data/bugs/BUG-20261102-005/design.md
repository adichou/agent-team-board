# 设计 — BUG-20261102-005 布局检测重试成功后旧错误未清除

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261007-001（编号经 `atb list` 核验真实存在，状态 submitted）
- 说明：布局分区本体由 REQ-20260916-007（`atb list` 核验存在，状态 done）实现，其原始实现
  （提交 21fc312「人工确认补交 REQ-20260916-007」）的成功路径**有** `state.layout.error = null`
  ——当时行为正确。REQ-20261007-001 View–Action 分层重构分三步把该逻辑迁入
  `scripts/web/actions/settings.mjs#refreshLayoutStateData`：d4bcbf9 新建 action 版本时即漏抄
  成功路径的 `error = null`；42c457b「View 降级实现全量删除」删掉 View 内含 `error = null`
  的兜底实现、无条件委托 action 后，旧错误清除行为整体丢失——重试成功后旧「布局检测失败」
  从此残留。
- 现象佐证：`scripts/web/actions/settings.mjs` 成功分支只写 `loading = false` 与 `data = d`；
  对比同层 `scripts/web/actions/git.mjs#refreshBranchState`（成功/失败同域，分支状态分区无此
  问题）成功路径不残留错误。REQ-20261031-004（`atb list` 核验存在）逐例迁移时以
  SC-SETTING-LAYOUT-01 真实复现并暂标 todo（`migrationBlocker` 即本单），用户决定单独排期。

## 根因分析

1. **成功路径不清 error**：`refreshLayoutStateData` 的 `try` 分支只收敛 `loading` 与 `data`，
   `state.layout.error` 保持上一次失败写入的消息。
2. **视图按 error 优先渲染**：`scripts/web/app.js#layoutMigrationAreaHtml` 渲染顺序为
   `loading → error → data`——重试成功后 `loading` 为假、`error` 残留为真，分区继续走错误
   分支显示上一次「布局检测失败：…」与重试按钮，本轮检测结果（`data`，legacy/modern/hint）
   永远不展示；重试按钮再点击虽会重新检测，但只要成功依旧被旧错误遮蔽。
3. **重构丢失而非从未实现**：git 考古确认 21fc312 原始实现含 `error = null`，42c457b 删除
   View 兜底实现时未把该行随迁进 action（d4bcbf9 落下的 action 版本即缺）——属重构遗漏，
   补一行即恢复原始正确行为。

## 方案

对齐 git 域 `refreshBranchState`「成功即无错误」语义，最小改动：

1. `scripts/web/actions/settings.mjs#refreshLayoutStateData` 成功路径在写 `data` 前补
   `state.layout.error = null`（恢复 REQ-20260916-007 原始实现被重构丢弃的行）。无新增分支；
   失败路径不变（catch 继续写本次 `e.message`，连续失败显示最近一次原因，验收第 4 条）。
2. 重试期间的「检测中」状态由既有 `loading` 渲染分支覆盖（View 先判 `l.loading`），本次不改
   View；i18n 无文案改动。
3. 测试收口（对照同批 BUG-20261102-004 先例）：
   `scripts/tests/blackbox/setting/settings-layout-retry.test.mjs` 的 SC-SETTING-LAYOUT-01
   去掉 `{ todo: 'BUG-20261102-005 待单独修复' }` 标记正式生效（先跑红复现，修复后跑绿）；
   `scripts/tests/lib/blackbox-migration-ledger.json` 中 settings-flow.mjs 的 layoutDetect
   场景 disposition 改 blackbox（removed = true、解除 migrationBlocker），退役
   `scripts/tests/to-do/contract-settings-flow-bug-20261102-005.mjs` 保留例——迁移 blocker
   （本单）已解除。REQ-20261031-004 审计/迁移计划文档中指向该草稿的链接留待该单自行收口
   （与本批 004 同口径，不在本单越权改他单文档）。

**开源选型（REQ-20260909-015）**：未引入第三方库。无合适库的原因：改动点是既有状态收敛函数
内一行错误复位，属一次性逻辑修正，无成熟库可复用，引入库反而增加依赖面。

## 风险与边界

- 改动只在成功路径追加一行，`refreshLayoutStateData` 的失败分支与抛错契约不变；
  `app.mjs#refreshLayoutState` 的吞错包装、`retrySettingsSection` 的重拍与项目切换守卫均不动。
- `migrateDataLayout` 迁移成功后走同一 `refreshLayoutState` 刷新，迁移后同样受益于错误清除，
  无行为回归面。
- 覆盖率口径：本单修改函数仅 `refreshLayoutStateData`，成功/失败两分支均由
  SC-SETTING-LAYOUT-01 首次 503 失败 + 重试成功两段覆盖，无新增分支；按批次指示未跑
  `npm test` 全量插桩，仅单文件红→绿与同域 setting 目录回归。
