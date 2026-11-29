# 测试用例 — BUG-20261129-001 用例对照基准坏条目整体拦下上报

SC-01～SC-03 是分析阶段确认的用例：按「预期行为」分组登记红灯用例，先验证缺陷行为（修复后转绿）。SC-04～SC-09 是开发阶段补充的护栏用例：守住修复的两头的边界——真正的留存失败仍要拦，同步清理不能顺手移掉仍需对照的条目。

## 用例统计

- 总用例数：9（全部为真实行为用例，通过真实 `atb` 命令驱动完整生产逻辑；无占位用例）。其中分析阶段确认 3 例，开发阶段补充 6 例。
- 按预期行为分组：
  - EXPECT-01「留存时就不存在的条目不构成基准损坏，不拦上报」：SC-01（分析阶段）、SC-04（文件后来出现）、SC-05（内容对象丢失仍拦）、SC-06（留存失败不是文件不存在仍拦）、SC-09（干净周期的登记检查不受影响），共 5 例。
  - EXPECT-02「同步 dev 后清理已删除文件的陈旧条目」：SC-02（正常流程）、SC-03（异常流程/隔离性），SC-07（本单自己删、dev 仍保留的文件不清理）、SC-08（只在本单工作分支上的文件不清理），共 4 例。
- 测试文件与方法（均为具名回调）：
  - `scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs`
    - SC-01 `testMissingBaselineEntryDoesNotBlockReport`
    - SC-02 `testRequeueSyncDropsDevDeletedStaleEntry`
    - SC-03 `testStaleEntryCleanupDoesNotShieldOwnCaseChange`
    - SC-04 `testAbsentEntryTreatsLateFileAsNewCases`
    - SC-05 `testLostContentObjectStillBlocksReport`
    - SC-06 `testNonAbsentRetainFailureStillBlocksReport`
    - SC-07 `testOwnDeletionOfDevKeptFileIsNotCleaned`
    - SC-08 `testBranchOnlyTestFileEntryIsNotCleaned`
    - SC-09 `testCleanCycleAbsentEntryDoesNotBreakRegistrationCheck`
- 运行命令（单文件）：`node --test scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs`（在项目根/条目工作区根执行）。
- 分析阶段结果（修复前，预期红灯）：3 例全部红灯，均为有效断言失败（`ERR_ASSERTION`，退出码 1），逐例失败点与缺陷对应——SC-01 失败于「上报被『用例对照基准不可用』拦截」、SC-02 失败于「重排认领后基准仍保留 dev 已删除文件的条目」、SC-03 失败于「拦截反馈把 dev 删除的第三仓用例误列为本单删除」。
- 开发阶段结果（修复后）：9 例全部通过（退出码 0）。开发补充的 6 例也用修复前的源码实测过：SC-04、SC-09 红灯（被「基准不可用」拦住），SC-07、SC-08 红灯（第三仓的陈旧条目仍在清单里）；SC-05、SC-06 修复前后都是绿灯（内容对象丢失、读取被拒本来就该拦，补它们是为了防止这次放宽读取口径时把这两种情况一起放过去）。另逐项核对过本次新写的判定分支确有用例守着——把所有读不到的条目都当成不存在时 SC-06 失败，去掉同步清理里「工作区里仍存在则保留」的条件时 SC-08 失败，去掉登记检查里「跳过已不存在的文件」这一行时 SC-09 失败。
- 用例影响与变更说明：本轮新增 3 例，无既有用例需要修改。核查范围与依据：与本单最接近的既有用例是 `scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`（SC-01～SC-06）与 `scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs`（SC-01～SC-03），逐例读过其输入与断言——它们覆盖的是「有留存内容的文件被本单修改/删除必须拦截」「基准记录文件不可读必须拦截」「dev 修改过的文件按 dev 版本刷新对照」，与本单预期行为（无留存内容条目不算损坏、dev 已删除文件条目清理）不冲突：修复后这些既有断言应保持绿（例如 SC-06 的拦截对象是记录文件整体不可读，本单不改这个口径），故不修改。既有用例不因本单规格变化而受影响的判断，已按上述范围核对输入、断言与副作用后作出。
- 开发阶段补充用例的取舍（登记依据）：分析确认的 3 例没有覆盖修复最容易放宽的两处——读取口径（只放行「文件不存在」，其余留存失败照拦）和同步清理（只移出 dev 删掉且工作区里也没有的文件）。这两处正是保护检查自身的判定代码，补 6 例护栏，防止修复把该拦的放过去。

## 具体用例

### EXPECT-01 「留存时就不存在」的条目不构成基准损坏，不拦上报

#### 正常流程

##### SC-01 留存时就不存在的文件条目不拦下上报

- 对应预期行为：EXPECT-01（README《预期行为》）。
- 前置数据：git 项目检出 dev，`scripts/tests/bin/agent/` 下有 stock、returns 两个已提交测试文件；条目用例文档只登记 stock 用例（returns 文件随后被删除，登记它会让分析回执的引用解析失败）。
- 真实入口操作：`atb claim` 首次认领（留存两份文件）→ `atb return-analysis` 交回分析 → `atb refine create` / `refine next` / `refine done` 完成一轮分析（在条目文档追加一行说明）→ 在工作区删除 returns 文件并 `git add` 暂存删除（不提交）→ `atb claim` 重新认领（按当前工作区重新留存，returns 记为「留存时读不到」）→ `atb report` 上报。
- 明确预期：
  1. 基准清单（`agent-team-board/runtime/dispatch/baseline/items/BUG-20261120-002.json`）里 stock 条目有留存内容（40 位十六进制 object），returns 条目无 object 且 missing 说明含 ENOENT（输入前置断言，当前已通过）。
  2. 上报退出码 0，反馈不含「用例保护检查未通过」，也不把「留存时不存在」说成「未能留存/基准不可用」（当前红灯：实际被「用例保护检查未通过：用例对照基准不可用……未能留存（无法读取（ENOENT））」拦下，退出码 1）。
  3. 上报成功后条目状态写入 `agentCompletedAt`（独立观测状态文件），基准清单文件不被检查改写（returns 条目仍无 object）。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testMissingBaselineEntryDoesNotBlockReport`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testMissingBaselineEntryDoesNotBlockReport"}
```

#### 正常流程（开发阶段补充）

##### SC-04 留存时就不存在的文件后来出现时按新增用例对待

- 对应预期行为：EXPECT-01（README《预期行为》：该文件后来在工作区出现，则其中用例全部按新增用例对待）。
- 前置数据：同 SC-01 走到重新认领，退货文件在基准里记为「留存时读不到」（ENOENT）。
- 真实入口操作：在工作区把退货测试文件按最初认领时的内容写回（里面的用例曾被当作已确认用例）→ `atb report` 上报。
- 明确预期：
  1. 上报退出码 0；反馈不含「用例保护检查未通过」「基准不可用」「未能留存」。
  2. 保护检查的结论是通过，而不是「未校验用例是否被改动」（后来出现的文件直接按新增放行，不落成「无法按用例区分」）。
  3. 上报成功后条目状态写入 `agentCompletedAt`。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testAbsentEntryTreatsLateFileAsNewCases`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testAbsentEntryTreatsLateFileAsNewCases"}
```

#### 异常流程（开发阶段补充：真正的留存失败仍要拦）

##### SC-05 留存内容对象丢失仍拦下上报

- 对应预期行为：README《预期行为》EXPECT-03（内容对象丢失或损坏不是「文件不存在」，仍按现状拦截）。
- 前置数据：认领后库存文件有留存内容；从运行数据目录删掉它留存的内容对象。
- 真实入口操作：`atb report` 上报（被拦）→ 把内容对象写回 → 再次上报。
- 明确预期：
  1. 上报退出码非 0，反馈含「用例对照基准不可用」「已丢失或损坏」，并点名库存文件。
  2. 被拦时不生成测试报告、不改条目状态、不动认领锁、dev 无新提交、工作区测试文件不被改写。
  3. 内容对象恢复后重新上报退出码 0。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testLostContentObjectStillBlocksReport`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testLostContentObjectStillBlocksReport"}
```

##### SC-06 留存失败不是文件不存在时仍按基准不可用拦下

- 对应预期行为：README《预期行为》EXPECT-01「异常流程与不回归」里留给开发阶段取舍的「留存失败但非不存在」；本单取舍为照旧拦截。
- 前置数据：认领后库存文件有留存内容；把清单里的库存条目改成留存失败时写下的形态——没有留存内容，读不到的原因是权限错误（EACCES），不是文件不存在。
- 取样说明：这种失败没法经真实入口稳定复现（认领那一刻给测试文件注入读取错误，会让认领里的 Git 状态快照一并失败、认领直接不留存），所以直接改写清单条目来模拟。
- 真实入口操作：`atb report` 上报。
- 明确预期：
  1. 上报退出码非 0，反馈含「用例对照基准不可用」「未能留存」，并点名库存文件。
  2. 被拦时不改条目状态、dev 无新提交、工作区测试文件不被改写。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testNonAbsentRetainFailureStillBlocksReport`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testNonAbsentRetainFailureStillBlocksReport"}
```

#### 联动核对（开发阶段补充：用例登记检查）

##### SC-09 干净周期里留存时就不存在的条目不影响登记检查

- 对应预期行为：EXPECT-01（设计文档《根因分析》要求联动核对用例登记检查，避免保护检查放行后登记检查报错）。
- 前置数据：项目清单已引入 litenvi-node（登记检查的前提）；条目先完成一轮只补充文档的分析（工作区停放），再首次认领——这是干净周期，清单状态记为 `ok`。
- 真实入口操作：认领前在停放的工作区暂存删除退货测试文件 → `atb claim` 首次认领 → `atb report --dry-run`（只跑登记检查）→ `atb report` 正式上报。
- 明确预期：
  1. 清单状态 `ok`，库存条目有留存内容，退货条目记为读不到（ENOENT）。
  2. 试运行退出码 0，反馈含「用例登记检查通过」，不出现读取已删除文件的报错。
  3. 正式上报退出码 0，反馈不含「用例保护检查未通过」「基准不可用」「未能留存」；条目状态写入 `agentCompletedAt`。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testCleanCycleAbsentEntryDoesNotBreakRegistrationCheck`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testCleanCycleAbsentEntryDoesNotBreakRegistrationCheck"}
```

### EXPECT-02 同步 dev 后清理目标分支上已删除文件的陈旧条目

#### 正常流程

##### SC-02 同步 dev 后清理已删除文件的陈旧条目

- 对应预期行为：EXPECT-02 正常流程。
- 前置数据：dev 上有 stock、third 两个已提交测试文件，均登记进条目用例文档；条目首次认领留存两份文件。
- 真实入口操作：`atb status <ID> planned` 退回已计划 → 真实 git 在 dev 上提交「别的条目」的两处改动（修改 stock、`git rm` 删除 third）→ `atb claim` 重新认领（工作区同步 dev，third 从工作区消失）→ `atb report` 上报。
- 明确预期：
  1. 重新认领后基准清单不再含 third 条目，stock 条目为 dev 版本的留存内容（当前红灯：third 条目仍是 `{object: …}` 陈旧条目）。
  2. 上报退出码 0，反馈不含「用例保护检查未通过」且不点名「核对第三仓」（当前红灯：上报被拦）。
  3. 独立观测：dev 上 third 保持删除（`git show dev:<third>` 非零）、stock 保持 dev 版本；条目状态写入 `agentCompletedAt`。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testRequeueSyncDropsDevDeletedStaleEntry`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testRequeueSyncDropsDevDeletedStaleEntry"}
```

#### 异常流程

##### SC-03 陈旧条目清理不包庇本单改动的已确认用例

- 对应预期行为：EXPECT-02 异常流程（隔离性，防止修复过度）；主分组归 EXPECT-02，另关联验证 EXPECT-01 的「其余文件保护行为不变」。
- 前置数据：同 SC-02 的世界；本单在第一轮开发里自己把 stock 的已确认用例断言从 3 改成 5 后退回已计划，期间别的条目在 dev 删除 third。
- 真实入口操作：`atb claim` 重新认领（工作区同步 dev：third 消失、本单 stock 改动保留）→ `atb report` 上报（被拦）→ 恢复 stock 为留存版本后重新上报（成功）。
- 明确预期：
  1. 上报退出码非 0，反馈点名本单改动的「核对库存」，但不得把 dev 删除的第三仓文件/「核对第三仓」列进「已删除的用例」（当前红灯：反馈把两者并列，共 2 个用例被拦）。
  2. 被拦时条目状态不变、dev 不新增提交（仅别的条目的删除提交，`git.i_log()` 长度 1）；反馈保留「恢复后重新上报 / 交回分析」两条处理路径。
  3. 恢复 stock 留存版本后重新上报退出码 0，dev 的 stock 收口为恢复出的版本。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testStaleEntryCleanupDoesNotShieldOwnCaseChange`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testStaleEntryCleanupDoesNotShieldOwnCaseChange"}
```

#### 异常流程（开发阶段补充：同步清理不能顺手移掉仍需对照的条目）

##### SC-07 同步清理不移除本单自己删除、目标分支仍保留的文件条目

- 对应预期行为：EXPECT-02 异常流程（本单删除「有留存内容」的已确认用例文件，整文件删除仍按现行行为拦下）。
- 前置数据：dev 上有库存、退货、第三仓三个测试文件；条目首次认领留存三份文件。第三仓只作为对照基准里的样本，不登记进用例文档。
- 真实入口操作：本单在工作区删掉退货测试文件（不暂存，dev 上它仍在）→ `atb status planned` 退回已计划 → 别的条目在 dev 删除第三仓文件（真实 `git rm` 后提交）→ `atb claim` 重新认领 → `atb report` 上报（被拦）→ 写回退货文件后再次上报。
- 明确预期：
  1. 重新认领后清单不再含第三仓条目；退货条目仍留有对照内容（本单自己删、dev 仍保留的文件不能被清理）。
  2. 上报退出码非 0，反馈点名退货文件与「核对退货」用例，不点名第三仓；条目状态不变。
  3. 恢复退货文件后重新上报退出码 0，dev 的退货文件保持原版本。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testOwnDeletionOfDevKeptFileIsNotCleaned`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testOwnDeletionOfDevKeptFileIsNotCleaned"}
```

##### SC-08 同步清理不移除只在本单工作分支上的用例文件条目

- 对应预期行为：EXPECT-02 正常流程的边界（清理的只应是「目标分支已删除、同步后工作区里也没有」的文件）。
- 前置数据：分析阶段产出一个新用例文件并提交到本单工作分支，dev 上从来没有这个文件（分析阶段产出的用例文件在合回前都是这种状态）。第三仓只作为对照基准里的样本，不登记进用例文档。
- 真实入口操作：认领 → 完成一轮分析 → 在工作区用真实 Git 提交新用例文件 → `atb claim` 重新认领（按当前工作区重新留存，新文件有了对照内容）→ `atb status planned` 退回已计划 → 别的条目在 dev 删除第三仓文件 → `atb claim` 重新认领 → 本单改动新用例文件里的已确认用例 → `atb report` 上报（被拦）→ 恢复后再次上报。
- 明确预期：
  1. 最后一次重新认领后：清单不再含第三仓条目；新用例文件的对照内容仍在清单里、文件仍在工作区。
  2. 改动它的已确认用例后上报退出码非 0，反馈点名该文件与用例，不点名第三仓。
  3. 恢复后重新上报退出码 0，该文件随收口进入 dev 且是原始版本。
- 实际文件/方法：`scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · `testBranchOnlyTestFileEntryIsNotCleaned`。

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs","method":"testBranchOnlyTestFileEntryIsNotCleaned"}
```
