# 用例 — BUG-20261226-001 已发布版本里自动完成被跳过的条目不再被新版本计划的自动范围捞入

## 用例统计

- 总数：5 例，其中 4 例为本单新行为的红灯用例（SC-01～SC-04，修复实现开始前为有效断言红灯：`ERR_ASSERTION`，无装配问题、无等待超时），1 例为护栏用例（SC-GUARD，当前即绿、本单不改变它，不登记红灯）。
- 按预期行为分布（EXPECT 编号见条目 README「预期行为」）：
  - EXPECT-01（自动范围不含已固化进已发布版本的条目）：SC-01、SC-02，共 2 例。
  - EXPECT-02（能建出来，不再报「不可重复纳入」）：由 SC-01 的创建成功断言承接，不另立用例。
  - EXPECT-03（真正的跨版本重复仍被拒绝）：SC-GUARD（护栏，不登记）。
  - EXPECT-04（未发布计划的范围装配口径一致）：SC-03，共 1 例。
  - EXPECT-05（固化清单文件缺失时按版本记录自带清单排除）：SC-04，共 1 例。
- 测试文件与方法：`scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs`（ui/build 分区；入口为发布模块的 HTTP 接口 `POST /api/build/version` 与 `GET /api/build/state`，经 `i_openBoard` 骨架以 `atb serve` 启动真实服务端，内存卷 + 内存 Git；不开页面操作——本单的界面只是服务端结果的呈现，没有新增控件）：
  - SC-01 → `testCreateVersionSkipsReleasedFixedItems`
  - SC-02 → `testFixedItemsExcludedRegardlessOfStatus`
  - SC-03 → `testUnpublishedPlanScopeExcludesReleasedItems`
  - SC-04 → `testMissingFixedFileFallsBackToVersionItems`
  - SC-GUARD → `testUnpublishedOccupancyStillRejected`（护栏，不登记）
- 当前结果（分析阶段，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-001`，2026-12-26）：SC-01～SC-04 红（4 例），SC-GUARD 绿（1 例）；`npm run lint` 0 错误 0 警告。修复实现后 SC-01～SC-04 应转绿，SC-GUARD 保持绿。
  - SC-01 红灯点：「存在已发布版本遗留的未完成条目时应能创建版本计划」实得 `400 {"error":"条目 REQ-20261001-001 已纳入版本 BLD-20261008-099，不可重复纳入"}`——正是登记的现象；此前的基线断言（2.0.2 按已发布读取、固化清单含 001、条目仍是已合入）全部通过，证明红在范围装配而非夹具。
  - SC-02 红灯点：同上，创建返回 400。
  - SC-03 红灯点：「未发布计划的范围应排除已随 2.0.2 发出的 001」实得 `[001, 002]`。
  - SC-04 红灯点：「固化清单缺失时也应能创建」实得 400。
- 执行与 lint 命令：
  - `node --test scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs`（当前 1 绿 4 红）
  - `npm run lint`（0 错误 0 警告）
- 用例影响（按被改入口反查）：`i_mergedScope` 的既有用例在 `release-plan-create-req-20261215-004`（SC-01 范围为已合入条目）、`release-autodone-scope-bug-20261218-020`、`release-stability-req-20261215-004` 等。逐个核查：这些用例的世界里没有任何已发布版本，或已发布版本的固化清单为空，排除步骤不会命中任何条目，预期不变——全部保留，不改断言；开发实现后须复跑这三份文件确认仍绿。定时发布与候选接口的用例走另一套装配，不受影响。

### 四道固定检查的核对留痕

1. **影响通道**：受影响对象是「已合入条目清单」。它经三个通道到达用户——新建版本计划的范围、未发布计划在版本页签上的范围、发布检查需求的依据清单——三处共用 `i_mergedScope`。反查同一能力的其他使用点：定时发布到点创建与 `/api/build/candidates` 自带「排除已占用」步骤，不受影响。每个通道都有归宿：创建 → SC-01 / SC-02，读取 → SC-03，检查需求 → SC-01 预期 3。
2. **控件清单**：本单新增或改动的可点击控件为零。既有「创建版本计划」按钮的「点击后独立结果」由 SC-01 以落盘清单与接口结果核对（不经页面点击，原因见统计节的入口说明）。
3. **测试数据形状**：固化清单行照抄发布成功落盘的形状（itemId / title / commit / commits）；已发布版本按真实确认态播种（`release.confirmedAt` + succeeded 运行账本），页面「已发布」判定读的就是这两处；归属提交真实落在内存 Git 的 dev 上。SC-01 刻意混入一条不在固化清单里的已合入条目，排除逻辑若误伤它会直接红灯。
4. **上下文调用链**：见 design.md「方案」节的调用链反查——其他使用点无同类问题，不扩大改动范围。

## 场景登记

- SCEN-01 已发布版本固化清单里的条目仍是「已合入」，新建版本计划成功且范围不含它，发布检查需求依据清单同步排除（对应：EXPECT-01 SC-01）
- SCEN-02 固化清单里的条目已置为已完成，结果不变（对应：EXPECT-01 SC-02）
- SCEN-03 读取未发布计划的范围与创建口径一致（对应：EXPECT-04 SC-03）
- SCEN-04 固化清单文件缺失时按版本记录清单排除（对应：EXPECT-05 SC-04）

## 具体用例

### EXPECT-01 自动范围不含已固化进已发布版本的条目

新建版本计划装配「当前所有已合入条目」时，已出现在某个已发布版本固化清单（`items.json`）里的条目不计入，不论它当前状态是「已合入」还是「已完成」。这些条目在新版本的范围、清单对比与发布检查需求的变更清单里都不出现。

#### 正常流程

##### SC-01 已发布固化清单里的已合入条目不进新版本范围且创建成功

- 前置数据：已发布版本 2.0.2（确认账 + succeeded 运行 + 固化清单含 REQ-20261001-001）；条目 001（已合入，在固化清单里）与 002（已合入，不在固化清单里），归属提交都在 dev。
- 真实入口操作：`POST /api/build/version` 只带版本号 2.1.0。
- 明确预期：创建成功，计划状态 `draft`、版本号 2.1.0；被跳过条目的状态保持已合入（排除不改状态）。
- 独立观测：接口响应里的计划清单恰为 [002]；创建即稳定时自动产生的发布检查需求，其 README 依据清单含 002、不含 001（读内存卷里的文件，不信接口回显）。
- 实际文件/方法：`scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs` · `testCreateVersionSkipsReleasedFixedItems`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs",
  "method": "testCreateVersionSkipsReleasedFixedItems"
}
```

##### SC-02 固化清单里已合入与已完成的条目都不进新版本范围

- 前置数据：已发布版本 2.0.2 固化清单含 001（当前已合入）与 002（已经「补做完成」置为已完成）；003 已合入且不在固化清单。
- 真实入口操作：`POST /api/build/version` 创建 2.1.0。
- 明确预期与独立观测：创建成功，清单恰为 [003]——001 不因仍是已合入而被捞入，002 不因状态变化而出现。
- 实际文件/方法：同上文件 · `testFixedItemsExcludedRegardlessOfStatus`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs",
  "method": "testFixedItemsExcludedRegardlessOfStatus"
}
```

### EXPECT-02 能建出来：不再报「不可重复纳入」

存在已发布版本遗留的未完成条目时，新建版本计划成功，不再出现跨版本占用报错。

##### SC-01 创建成功断言承接本项

同一用例的「预期 1：创建成功（200）、状态 draft、版本号 2.1.0」即本项的验收，不另立重复用例；引用见 EXPECT-01 下的 SC-01。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs",
  "method": "testCreateVersionSkipsReleasedFixedItems"
}
```

### EXPECT-03 真正的跨版本重复仍被拒绝

条目被一个**未发布**的计划（计划中 / 失败）占用时，新建版本把它纳入范围的行为与现状一致，仍报「已纳入版本 …，不可重复纳入」。已发布版本的固化清单才产生排除，未发布计划的占用规则不变。

##### SC-GUARD 未发布计划占用的条目新建版本仍被拒绝（护栏，不登记红灯）

当前即绿，本单不改变该行为，按护栏用例口径不登记引用块；用例在测试文件内，随文件一并执行，断言 400 与原文案不变。

### EXPECT-04 未发布计划的范围装配口径一致

读取未发布计划详情时装配的范围（列表接口对未发布计划用的同一份「当前已合入」范围）同样排除已固化进已发布版本的条目，与创建时的口径一致，不出现「创建时不含、页面上又显示」的不一致。

#### 正常流程

##### SC-03 未发布计划的范围装配同样排除已发布固化条目

- 前置数据：已发布版本 2.0.2 固化清单含 001；未发布计划 2.1.0（记录清单为空）；001 与 002 均已合入。
- 真实入口操作：`GET /api/build/state`。
- 明确预期与独立观测：未发布计划 2.1.0 动态装配的范围恰为 [002]。
- 实际文件/方法：同上文件 · `testUnpublishedPlanScopeExcludesReleasedItems`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs",
  "method": "testUnpublishedPlanScopeExcludesReleasedItems"
}
```

### EXPECT-05 固化清单文件缺失时按版本记录自带清单排除

已发布版本的固化清单文件（`items.json`）缺失或损坏时，排除依据回退到该版本计划记录自带的条目清单——与读取已发布版本条目清单时的既有回退口径一致。固化文件缺失不等于条目没随版本发出，不得因此把它们重新捞进新版本。

#### 异常流程

##### SC-04 固化清单缺失时按版本记录自带清单排除

- 前置数据：已发布版本 2.0.2 没有固化 items.json、版本记录清单含 001；001 与 002 均已合入。
- 真实入口操作：`POST /api/build/version` 创建 2.1.0。
- 明确预期与独立观测：创建成功，清单恰为 [002]。
- 实际文件/方法：同上文件 · `testMissingFixedFileFallsBackToVersionItems`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs",
  "method": "testMissingFixedFileFallsBackToVersionItems"
}
```
