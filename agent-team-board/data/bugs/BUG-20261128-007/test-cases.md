# 用例 — BUG-20261128-007

测试文件：scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs（bin 分区：经模拟 Agent 走真实 `atb` 入口 claim / status / show / report；文件系统、子进程、Git 走 litenvi lite 环境，仓库源码目录经 `exclude` 走真实磁盘）。

## 用例统计

共 3 个用例，全部是真实行为用例，当前均为红灯（修复前应失败）。没有占位用例。

| 预期行为 | 用例 | 测试方法 |
| --- | --- | --- |
| EXPECT-01 工作区与 dev 一致的测试文件不算本单改动 | SC-01 | testRequeueIgnoresDevBroughtTestChange |
| EXPECT-03 本单自己改已确认用例的保护不变、EXPECT-04 提示区分 dev 带入的改动 | SC-02 | testRequeueBlocksOnlyOwnChange |
| EXPECT-02 dev 带入的版本成为新的受保护版本 | SC-03 | testRequeueProtectsDevVersion |

SC-02 主分组为 EXPECT-03，同时覆盖 EXPECT-04（统计只计一次）。

### 样本与装配说明

- 样本：库存文件 stock.test.mjs（用例「核对库存」）、退货文件 returns.test.mjs（用例「核对退货」）。第一次认领版本库存断言为 3、退货断言为 2+1=3。
- 「别的条目收口合入 dev」：在项目根（检出 dev）写入新版本，用真实 Git 命令 `add` + `commit` 提交。库存文件的 dev 版本把库存用例断言改成 4；退货文件的 dev 版本把退货用例断言改成 2+2=4。
- 「本单自己改用例」：库存用例断言改成 5（与第一次认领版本、dev 版本都不同）。
- 上报合回前后对已登记用例的同步运行（`node --test`）沿用项目既有装配：用户级 node 命令遮蔽同步面，按用例名返回 TAP ok 行，不执行断言；异步面转发系统 node。
- helper 链：f_world → i_seedLedgerItem / i_seedGitRepository / i_createMockAgent；f_mergeOtherItemToDev → git.i_run（真实内存 Git）；f_path → `atb show --json`；f_report → `atb report`。

### 既有用例影响

核查范围：scripts/lib/test-baseline.mjs、scripts/lib/case-protection.mjs 的引用方，以及 scripts/tests 下引用基线 / 用例保护 / 重排的测试文件（report-confirmed-cases-req-20261125-001.test.mjs、case-registration-req-20261125-004.test.mjs、test-changes-bug-20261124-001.test.mjs、test-change-details-req-20261125-002.test.mjs）。

结论：没有需要修改的既有用例。

| 既有用例 | 文件 / 方法 | 核查结果 | 修订动作 |
| --- | --- | --- | --- |
| SC-05 重排后继续保护第一次认领的版本 | scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs / testRequeueRetainsFirstBaseline | 场景里 dev 在退回期间没有变化，本单修复后预期不变（本单自己改的用例仍被拦，恢复后可上报） | 保留 |
| SC-01 经分析修订并重新认领后保护修订版 | 同上 / testReanalysisReplacesProtectedBaseline | 场景经「新一轮分析完成」重新留存，不经过 dev 带入改动路径 | 保留 |
| 其余引用基线的用例 | 见上方核查范围 | 只涉及干净周期认领或检视报告读取口径，与退回后重新认领的基准更新无关 | 保留 |

### 未覆盖范围

- 批量路径（`atb report --run`、`run receipt`）未单独驱动，与手工上报共用 i_checkConfirmedCases。
- 同一文件既有本单退回轮次改动、又有 dev 改动；dev 删除或新增测试文件：README 中列为待确认，未写用例。

### 运行命令

在条目工作区根目录执行：

```bash
node --test scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs
npx eslint scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs --max-warnings 0
```

本轮实际结果（2026-11-28，修复前）：

- 3 个用例全部红灯，均为断言失败：SC-01「上报应成功」实为退出码 1 并点名「核对库存」；SC-02「不点名退货文件」实为点名了「核对退货」；SC-03「恢复到 dev 版本后应能上报」实为退出码 1。
- lint：0 错误 0 警告。

## 具体用例

### EXPECT-01 工作区与 dev 一致的测试文件不算本单改动

#### 正常流程

##### SC-01 退回后重新认领不把 dev 带入的用例改动算作本单改动

- 对应预期：EXPECT-01；关联 EXPECT-04。
- 前置数据：库存、退货两个测试文件各一个已确认用例并已登记。
- 入口操作：`atb claim` → `atb status planned` → 在 dev 上提交库存文件的新版本（断言 4）→ 再次 `atb claim` → `atb report`。
- 输入前置断言：第一次认领时工作区库存文件是原版本；重新认领复用同一工作区；工作区库存文件等于 dev 版本；条目状态为 in-progress。
- 预期：report 退出码 0；输出不含「用例保护检查未通过」与「核对库存」；收口后 `git show dev:<库存文件>` 等于 dev 版本；上报后 agentCompletedAt 为字符串且状态文件已更新。
- 不应发生：别的条目合入的版本被回退。
- 实际位置：requeue-baseline-bug-20261128-007.test.mjs / testRequeueIgnoresDevBroughtTestChange。

```code-ref-js
{"path":"scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs","method":"testRequeueIgnoresDevBroughtTestChange"}
```

### EXPECT-02 dev 带入的版本成为新的受保护版本

#### 正常流程

##### SC-03 重新认领后以 dev 版本作为受保护的对照版本

- 对应预期：EXPECT-02。
- 前置数据：同 SC-01。
- 入口操作：`atb claim` → `atb status planned` → 在 dev 上提交库存文件新版本（断言 4）→ 再次 `atb claim` → 在工作区把库存用例断言改成 5 → `atb report` → 把库存文件恢复成 dev 版本（断言 4）→ `atb report`。
- 输入前置断言：重新认领后工作区库存文件是 dev 版本；基准记录里有库存文件的对照版本。
- 预期：改成 5 后 report 退出码非 0，输出含库存文件路径与「核对库存」；恢复成 dev 版本后 report 退出码 0；收口后 `git show dev:<库存文件>` 等于 dev 版本（不回退到断言 3 的第一次认领版本）。
- 实际位置：requeue-baseline-bug-20261128-007.test.mjs / testRequeueProtectsDevVersion。

```code-ref-js
{"path":"scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs","method":"testRequeueProtectsDevVersion"}
```

### EXPECT-03 本单自己改已确认用例的保护不变

#### 异常流程

##### SC-02 dev 带入的改动与本单改动并存时只拦本单改动

- 对应预期：EXPECT-03、EXPECT-04。
- 前置数据：同 SC-01。
- 入口操作：`atb claim` → 在工作区把库存用例断言改成 5 → `atb status planned` → 在 dev 上提交退货文件新版本（断言 2+2=4）→ 再次 `atb claim` → `atb report` → 把库存文件恢复成第一次认领版本（断言 3）→ `atb report`。
- 输入前置断言：重新认领复用同一工作区；工作区库存文件仍是本单改的断言 5；工作区退货文件等于 dev 版本。
- 预期：第一次 report 退出码非 0，输出含「用例保护检查未通过」、库存文件路径、「核对库存」；输出不含退货文件路径、「核对退货」「核对换货」；条目状态文件不变；dev 只有别的条目的那一次提交；工作区库存文件未被改写。恢复后 report 退出码 0；dev 上库存文件是第一次认领版本、退货文件是别的条目合入的版本。
- 实际位置：requeue-baseline-bug-20261128-007.test.mjs / testRequeueBlocksOnlyOwnChange。

```code-ref-js
{"path":"scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs","method":"testRequeueBlocksOnlyOwnChange"}
```
