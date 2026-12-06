# test-cases — BUG-20261205-001 认领重建工作区后测试基线不校正

本单是认领 / 上报命令的纯命令行行为缺陷，不涉及界面改动，无 ui-demo.html。README「不可改变的既有行为」是护栏口径：护栏用例不登记、不做红灯要求，由既有用例与开发回归保障。

## 用例统计

- 总数：3 条真实行为用例，全部为本轮新增（本单此前无用例文档），全部登记为红灯用例——当前实现下必然失败，失败点即本单要修复的缺陷；修复后应转绿。
- 按预期行为分组：
  - EXPECT-01 重建认领后，dev 带入的他单用例改动不算本单改动（正常流程）：SC-01、SC-02，共 2 条；
  - EXPECT-02 重建认领后，用例保护对本单真实改动仍然生效且反馈准确（异常流程）：SC-03，共 1 条。
- 文件与方法（均在 `scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs`）：
  - `testRebuildClaimRefreshesRequeuedBaseline`（SC-01）
  - `testRebuildClaimRemovesTargetDeletedBaselineEntry`（SC-02）
  - `testRebuildRefreshDoesNotShieldOwnCaseChange`（SC-03）
- 用例影响：无既有用例受影响，无需修订。核查范围：`scripts/tests/bin/agent/` 下基线与用例保护相关既有用例（baseline-presync-bug-20261201-006、requeue-baseline-bug-20261128-007、baseline-stale-entries-bug-20261129-001、report-confirmed-cases-req-20261125-001、receipt-dev-deleted-baseline-bug-20261129-002）均驱动「复用」分支或干净周期，不经过「收口清理 → 重建认领」路径，输入与预期不因本单变化，保留原样。
- 测试入口与装配：分区 bin——每例经 mock-agent 驱动真实 `scripts/atb.mjs` 命令（`claim` / `status` / `report`）；helper 链 `i_createMockAgent`（scripts/tests/lib/mock-agent.mjs）→ atb CLI；文件系统、Git、OS 走 litenvi-node lite 环境（`t_mock`）并在用例收尾还原；「别的条目合入 / 删除 dev 上的测试文件」用真实 git 命令（`i_gitFace`）在内存仓库的 dev 上执行；「重建路径」由第一轮真实上报收口后的自动清理触发（`f_retryWorktreeCleanup` 删除工作区目录、工作分支与工作区记录，测试内逐步核验此前置）；上报后的合回验证沿用项目既有装配遮蔽 node 同步面（`t_defineUserCommand`，同 baseline-presync-bug-20261201-006）。
- 执行命令（限定本单）：
  - 用例：`node --test scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs`
  - lint：`npx eslint scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs`（0 错误 0 警告）
- 首轮红灯记录（2026-12-05，修复前真实执行）：3 条全部失败，均为有效断言红灯——
  - SC-01：基线清单库存条目仍是第一轮旧版本对象 `12e67d4d…`，未换成 dev 版本 `fc790b37…`；
  - SC-02：dev 已删除的第三仓条目仍留在清单（对象 `0b75316e…`），未移出；
  - SC-03：拦截反馈把 dev 带入改动的「核对退货」连同本单改动的「核对库存」一并列为被修改用例（与 run-20261205-765 实测事故一致）；恢复本单改动后重报仍因退货用例被拦。
- 未覆盖范围：干净周期重新留存、「复用」分支校正现状、无对照版本放行与对照基准损坏拦截等护栏口径不登记用例（README「不可改变的既有行为」，既有用例已覆盖或属本单不变行为）；重建时工作分支残留提交被硬重置的 SPEC-12 既有口径不在本单范围。

## 具体用例

### EXPECT-01 重建认领后，dev 带入的他单用例改动不算本单改动（正常流程）

#### 正常流程

##### SC-01 重建认领后他单修改的用例随 dev 校正，上报不再误拦

- 对应预期行为：EXPECT-01（README「### EXPECT-01」，含验收条件）。
- 前置数据：条目已移入计划；`scripts/tests/bin/agent/stock.test.mjs` 含已确认用例「核对库存」并已登记；第一轮认领 → 上报收口合回（工作区目录与工作分支被清理）→ 人工退回已计划；期间别的条目在 dev 提交库存文件新版本（真实 git 提交）。
- 真实入口操作：`atb claim`（重建工作区）→ `atb report`，本单未改动任何用例。
- 明确预期：重建认领后基线清单里库存条目内容对象为 dev 当前版本的哈希；上报退出码 0，反馈不含「用例保护检查未通过」、不点名「核对库存」；条目 `agentCompletedAt` 为时间字符串；`git show dev:<库存文件>` 保持他单合入的版本。
- 独立观测：落盘基线清单 `agent-team-board/runtime/dispatch/baseline/items/<ID>.json` 的 `files` 条目（sha1 内容对象，独立于命令回显）；上报命令退出码与完整输出；状态文件 `runtime/status/<ID>.json`；dev 分支文件原文。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs","method":"testRebuildClaimRefreshesRequeuedBaseline"}
```

##### SC-02 dev 上被他单删除的用例文件条目移出基线清单

- 对应预期行为：EXPECT-01（「dev 上已删除、重建后工作区里也不存在的文件条目从清单移出」分句，BUG-20261129-001 同口径）。
- 前置数据：第一轮收口合回并清理（同 SC-01 前置）；测试目录内有未登记的第三份用例文件（登记会让上报的「登记文件被 dev 删除」检查拦下合回，故不登记）；期间别的条目在 dev 上 `git rm` 删除该文件并提交。
- 真实入口操作：`atb claim`（重建工作区，该文件随 dev 删除不在工作区）→ `atb report`。
- 明确预期：认领后基线清单不再有该文件条目；dev 未改动的库存、退货条目保持原对照对象；上报退出码 0、不出现「用例保护检查未通过」、不误报本单删除；条目标记待测试；dev 保持删除状态。
- 独立观测：落盘基线清单 `files` 键集合与各条目对象哈希；上报退出码与输出；状态文件；`git show dev:<第三仓文件>` 退出码非 0（确认删除仍在）。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs","method":"testRebuildClaimRemovesTargetDeletedBaselineEntry"}
```

### EXPECT-02 重建认领后，用例保护对本单真实改动仍然生效且反馈准确（异常流程）

#### 异常流程

##### SC-03 本单改动的用例仍被拦且只点本单用例，恢复后可上报

- 对应预期行为：EXPECT-02（README「### EXPECT-02」，含验收条件）。
- 前置数据：第一轮收口合回并清理；期间别的条目在 dev 修改退货文件（真实 git 提交）；重建认领后，本单在工作区把库存已确认用例改为另一版本（不提交、不恢复）。
- 真实入口操作：`atb report`（第一次，被拦）→ 恢复库存文件为认领时版本 → `atb report`（第二次，成功）。
- 明确预期：第一次上报退出码非 0，反馈点名库存文件与「核对库存」，不点名退货文件与「核对退货」，保留「恢复重报 / 交回分析」两条处理路径；被拦时状态文件字节不变、dev 两份文件各保持应有版本、本单改动不被检查改写；恢复后重报退出码 0 并标记待测试。
- 独立观测：两次上报的退出码与完整输出；状态文件前后快照比对；`git show dev:<文件>`；工作区文件原文；落盘状态文件 `agentCompletedAt`。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs","method":"testRebuildRefreshDoesNotShieldOwnCaseChange"}
```
