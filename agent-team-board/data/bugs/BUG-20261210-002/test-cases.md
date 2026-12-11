# 测试用例 — BUG-20261210-002 重新认领沿用过期的起点提交，用例保护把随 dev 同步带入的删除误判为本单删除

SC-01～SC-03 是分析阶段确认的用例，按「预期行为」分组登记红灯用例（修复后应转绿）：SC-01、SC-03 验证起点提交在复用与重建两条重新认领路径上都更新到当次认领的目标分支最新提交，SC-02 复现实例误拦（REQ-20261202-002 run-20261210-905）并验证修复后回执放行。

## 用例统计

- 总用例数：3（全部为真实行为用例，经真实 `atb` 命令驱动完整生产逻辑；无占位用例、无护栏用例）。
- 按预期行为分组：
  - EXPECT-01「重新认领（复用工作区）时起点提交更新为当次认领的目标分支最新提交」：SC-01，共 1 例。
  - EXPECT-02「起点更新后，随目标分支同步带入的用例删除不再误判为本单删除」：SC-02，共 1 例。
  - EXPECT-03「工作区目录失效重建时，重建的工作区同样以当次目标分支最新提交为起点」：SC-03，共 1 例。
- 测试文件与方法（均为具名回调）：
  - `scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs`
    - SC-01 `testReclaimUpdatesBaseCommit`
    - SC-02 `testReceiptPassesForTargetBranchDeletion`
    - SC-03 `testRebuildUpdatesBaseCommit`
- 运行命令（在项目根 / 条目工作区根执行；refine done 按用例标题逐例执行）：
  - `node --test --test-name-pattern "^SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交$" scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs`
  - `node --test --test-name-pattern "^SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执$" scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs`
  - `node --test --test-name-pattern "^SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交$" scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs`
- 分析阶段结果（修复前，预期红灯）：3 例全部红灯，均为有效断言红灯（`code: 'ERR_ASSERTION'`，退出码 1），逐例失败点与缺陷对应——SC-01 失败于「重新认领后 `worktree.baseCommit` 仍是首次认领旧值」；SC-02 失败于「回执被『用例保护检查未通过：用例「核对迟到退货」已删除』拦下（与实例 run-20261210-905 的误拦同型），前置断言已确认带运行上报本身成功、迟生文件已随同步离开工作区且被对照基线留存」；SC-03 失败于「重建后起点提交仍沿用旧记录值」。
- lint：`npx eslint --max-warnings 0 scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` 退出码 0（0 错误 0 警告）。
- 用例影响与变更说明：本轮新增 3 例，无既有用例需要修改或删除。核查范围与依据：与本单最接近的既有用例逐例读过其输入与断言——
  - `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`：SC-45 断言**首次认领**的 `baseCommit` 等于认领时分支最新提交（首次认领行为本单不改，保持成立）；SC-02 / SC-17 / SC-24 / SC-44 覆盖退回后重新认领的复用与重建，但都不断言 `baseCommit`，与本单预期行为不冲突。
  - `scripts/tests/bin/agent/receipt-dev-deleted-bug-20261129-002.test.mjs`（SC-01～SC-03）：认领后（**没有退回重排**）dev 删除基准文件的放行口径与本单自己删除仍拦截的边界——本单不改变这些场景：没有重新认领时起点提交本就是当次认领值，判定输入不变，修复后应保持绿。
  - `scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs`（SC-01～SC-03）与 `scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs`（SC-01～SC-09）：退回重排周期的基线刷新与「本单改动只拦本单的」边界——本单修复只允许更新起点提交、不放宽 `f_deletedOnTarget` 其余三项证据（README《预期行为》EXPECT-02 异常与不回归已写明），这些用例的保护语义不受影响。
  - `scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`（SC-01～SC-06）：手工上报路径的拦截口径，不涉及起点提交字段，不受影响。
- 未覆盖范围：批量回执之外的上报路径不会遇到本缺陷（`atb report` 的用例保护先于同步执行，检查时迟生文件仍在工作区，属检查顺序事实而非本单范围）；「起点过期 + 本单分支上确有该文件改动」的组合仍按既有拦截处理（f_deletedOnTarget 其余证据不满足时照常拦），由既有用例与实现共同守护，不单独登记。

## 具体用例

### EXPECT-01 重新认领（复用工作区）时起点提交更新为当次认领的目标分支最新提交

#### 正常流程

##### SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交

- 对应预期行为：EXPECT-01（README《预期行为》）。
- 前置数据：git 项目检出 dev，`scripts/tests/bin/agent/stock.test.mjs` 已提交；看板上有已计划条目，用例文档登记库存用例。
- 真实入口操作：`atb claim` 首次认领（记录起点 = 当时 dev 最新提交）→ 人工 `atb status <ID> planned` 退回已计划 → 真实 Git 在 dev 提交一笔别人的改动 → `atb claim` 重新认领（复用原工作区并同步 dev）→ `atb show <ID> --json` 读取 `worktree`。
- 明确预期：
  1. 重新认领复用原工作区目录、状态回到在途、条目回到开发中（复用行为不变，输入前置断言）。
  2. `worktree.baseCommit` 等于当次认领时 dev 的提交号，不再是首次认领的旧值（当前红灯：实际仍是首次认领旧值，`ERR_ASSERTION`）。
- 实际文件/方法：`scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` · `testReclaimUpdatesBaseCommit`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs","method":"testReclaimUpdatesBaseCommit"}
```

### EXPECT-02 起点更新后，随目标分支同步带入的用例删除不再误判为本单删除

#### 正常流程

##### SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执

- 对应预期行为：EXPECT-02（README《预期行为》，实例 REQ-20261202-002 run-20261210-905 的误拦形态）。
- 前置数据：git 项目检出 dev，库存测试文件已提交并在用例文档登记；迟生用例文件（`late.test.mjs`，含用例「核对迟到退货」）在首次认领之后才由别的条目合入 dev。
- 真实入口操作：`atb claim` 首次认领 → 真实 Git 在 dev 新增迟生用例文件 → `atb return-analysis` 交回分析 → `atb refine next` / `refine done` 完成一轮分析（重新认领按当前工作区重新留存）→ `atb loop next` 领取并 `atb claim` 重新认领（迟生文件随同步进入工作区、被留存进对照基线）→ 真实 Git 在 dev 删除迟生文件 → 本单只新增业务实现，`atb report --run <RUN-ID>` 带运行上报 → `atb run receipt <RUN-ID> --result reported` 交回执。
- 明确预期：
  1. 带运行上报成功，上报同步后工作区不再有迟生文件，且它确被对照基线留存（输入前置断言；`atb report` 的用例保护先于同步执行，本就该通过）。
  2. 回执成功（退出码 0），反馈不含「用例保护检查未通过 / 已确认用例检查未通过」，不把「核对迟到退货」列为本单删除；运行账本记 `reported`（当前红灯：回执被「已删除的用例：核对迟到退货」拦下，`ERR_ASSERTION`）。
  3. 独立事实：dev 合入本单业务实现；dev 保持迟生文件的删除状态（不被复活）；条目状态写入 `agentCompletedAt`。
- 实际文件/方法：`scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` · `testReceiptPassesForTargetBranchDeletion`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs","method":"testReceiptPassesForTargetBranchDeletion"}
```

### EXPECT-03 工作区目录失效重建时，重建的工作区同样以当次目标分支最新提交为起点

#### 正常流程

##### SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交

- 对应预期行为：EXPECT-03（README《预期行为》）。
- 前置数据：同 SC-01 的世界；重新认领前把工作区目录连同 Git 登记移除（真实 `git worktree remove`，工作分支与工作区记录保留），模拟目录失效后被清走。
- 真实入口操作：`atb claim` 首次认领 → 人工 `atb status <ID> planned` 退回已计划 → 真实 Git 在 dev 提交一笔别人的改动 → `git worktree remove` 移除工作区目录 → `atb claim` 重新认领（目录缺失走重建路径：按 dev 最新提交重建并硬重置工作分支）→ `atb show <ID> --json` 读取 `worktree` 并核对重建工作区的 HEAD。
- 明确预期：
  1. 在原路径重建工作区、状态在途、HEAD 为 dev 最新提交（重建行为不变，输入前置断言）。
  2. 重建后的 `worktree.baseCommit` 等于当次认领时 dev 的提交号，不再沿用旧记录值（当前红灯：实际仍是首次认领旧值，`ERR_ASSERTION`）。
- 实际文件/方法：`scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` · `testRebuildUpdatesBaseCommit`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs","method":"testRebuildUpdatesBaseCommit"}
```
