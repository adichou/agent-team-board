# BUG-20261201-006 测试用例

## 用例统计

本单共登记 3 条用例，都在同一个测试文件里，全部是真实行为用例（没有占位、没有待办）。SC-01、SC-02 是分析阶段登记的红灯用例，修复前执行全部失败，失败原因都是 `node:assert` 断言；SC-03 是开发阶段补的护栏用例，写出时就是绿灯（守住修复不能碰坏的既有行为），不要求红灯。

| 预期行为 | 用例 | 当前结果 |
| --- | --- | --- |
| EXPECT-01-1 dev 改过的文件换成 dev 版本、dev 删掉的文件移出清单 | SC-01 | 绿（修复后） |
| EXPECT-01-2 上报不再被误拦 | SC-01（跨组，主分组 EXPECT-01-1，统计只计一次） | 绿（修复后） |
| EXPECT-02-1 只拦本单改动、不点名 dev 带入的改动 | SC-02 | 绿（修复后） |
| EXPECT-02-2 被拦时不改状态、恢复后可上报 | SC-02（跨组，主分组 EXPECT-02-1，统计只计一次） | 绿（修复后） |
| EXPECT-03-1 留存口径不变 | 无专用红灯用例：复用 SC-01 引用，既有绿灯用例间接覆盖（见下） | 绿 |
| EXPECT-03-2 本单已提交到工作分支的改动不因同步被洗白 | SC-03（开发阶段护栏，覆盖「认领前已同步」变体）；未提交改动变体复用 SC-02 引用 | 绿 |

**测试入口与装配（按 `atb/no-undeclared-entry-in-test` 归类）**

- 文件分区：`scripts/tests/bin/agent/`（bin 分区）。入口：经 `i_createMockAgent` 真实调用 `package.json.bin` 声明的 `scripts/atb.mjs`（`claim`、`show`、`report`），人工退回经 `i_createHumanTerminal` 调用同一入口的 `status <条目> planned`。
- 调用的 helper 链：`i_createMockAgent` / `i_createHumanTerminal`（scripts/tests/lib/mock-agent.mjs）→ `i_seedLedgerItem`（scripts/tests/lib/dispatch-world.mjs）→ `i_seedGitRepository` / `i_gitFace`（scripts/tests/lib/atb-git-proxy.mjs）。
- 环境边界：文件、子进程走 `litenvi-node/lite-fs.mjs`、`lite-child_process.mjs` 显式 `t_mock` 并在 `t.after` 清理；Git、os 命令集经 `lite-cmd-git.mjs`、`lite-cmd-os.mjs` 的 `t_install()` 登记；上报成功后的合回验证沿用项目既有装配（`mgr.t_defineUserCommand('node', …)` 遮蔽 node 同步面，见 baseline-stale-entries-bug-20261129-001）。「别的条目合入 dev」「认领前工作区已同步」都是真实 Git 命令在内存仓库里执行，不 Mock 任何自研业务函数。

**用例影响核查**

- 核查范围：引用 `scripts/lib/test-baseline.mjs`、`scripts/lib/case-protection.mjs` 的既有测试，以及同主题的 `baseline-stale-entries-bug-20261129-001.test.mjs`、`requeue-baseline-bug-20261128-007.test.mjs`、`receipt-dev-deleted-baseline-bug-20261129-002.test.mjs`、`report-confirmed-cases-req-20261125-001.test.mjs`。
- 结论：本单预期行为不改变任何既有用例的输入与预期——认领时发生同步的校正行为（BUG-20261129-001 SC-02/03/07/08、BUG-20261128-007 SC-01～03）与干净周期留存行为保持不变。本轮没有修改或删除任何既有用例。
- 开发阶段需补的护栏（不在分析阶段登记）：「本单已提交到工作分支的改动 + 认领前已同步」组合（EXPECT-03-2 的认领前已同步变体）当前是绿灯，现有绿灯只覆盖认领时同步的变体（BUG-20261129-001 SC-08）；修复时建议补一条护栏守住它。

- 开发阶段补的护栏（SC-03，见 EXPECT-03-2）：「本单已提交到工作分支的改动 + 认领前已同步」组合，分析阶段指出的未覆盖变体。

**实际运行命令**

```bash
node --test scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs
npx eslint scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs --max-warnings 0
```

分析阶段实际结果（2026-12-01）：测试 2 例 0 通过 2 失败，失败点均为 `ERR_ASSERTION`；lint 0 错误 0 警告。
开发阶段实际结果（2026-12-01）：测试 3 例 3 通过（SC-01、SC-02 修复后转绿，SC-03 护栏写出即绿）；lint 见 test-report.md。

## 具体用例

### EXPECT-01-1 dev 改过的文件换成 dev 版本、dev 删掉的文件移出清单

**规格**：前置：条目上一轮认领后被人工退回已计划，期间别的条目的改动已合入 dev，工作区在重新认领之前已与 dev 最新一致。操作：重新认领。预期：对照清单里，本单没有改动痕迹、且 dev 上已被别的条目修改的测试文件，对照版本换成 dev 最新版本；dev 上已删除、工作区里也已不存在的测试文件，条目从清单移出；dev 没改过的文件保持原有对照版本。

#### 正常流程

##### SC-01 认领前已同步 dev 时重新认领的对照版本随目标分支刷新

- 对应预期：EXPECT-01-1（主分组）、EXPECT-01-2、EXPECT-03-1（关联）。
- 前置数据：已接受的条目，三份测试文件（库存、退货、第三仓），用例文档登记库存用例。
- 入口操作：`atb claim` 首次认领 → 人工 `status planned` 退回已计划 → 别的条目在 dev 修改库存文件、删除第三仓文件 → 真实 `git merge dev` 把 dev 并进工作区（认领前已同步）→ `atb claim` 重新认领。
- 预期（独立观测 `runtime/dispatch/baseline/items/<条目>.json`）：记录为重排周期；库存条目的对象哈希等于 dev 版本内容的 SHA-1；第三仓条目不存在；退货条目保持认领时版本。
- 预期（上报）：`atb report` 退出码 0，输出不含「用例保护检查未通过」「核对库存」「核对第三仓」；状态文件出现 `agentCompletedAt`；dev 上库存文件仍是 dev 版本、第三仓仍不存在。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testPresyncedWorktreeRefreshesRequeuedBaseline"}
```

### EXPECT-01-2 上报不再被误拦

**规格**：前置：同 EXPECT-01-1，本单没有改动任何测试文件。操作：上报。预期：上报成功，输出里不出现「用例保护检查未通过」、也不点名 dev 带入的用例；条目被标记为待测试；dev 上的文件保持别的条目合入的版本，不因本单上报而变化。

#### 正常流程

由 SC-01 的后半段验证（本单没有改动任何测试文件，重新认领后直接上报；断言退出码、输出、待测试标记与 dev 内容），复用同一引用块：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testPresyncedWorktreeRefreshesRequeuedBaseline"}
```

### EXPECT-02-1 只拦本单改动、不点名 dev 带入的改动

**规格**：前置：同 EXPECT-01-1，且本单在第一轮开发中改动了工作区里某个已确认用例（未提交，退回后仍在工作区）。操作：重新认领后上报。预期：上报被拦，反馈点名本单改动的文件与用例，不点名 dev 带入改动的用例；反馈保留「恢复后重报」与「交回分析」两条处理路径。

#### 异常流程

##### SC-02 认领前已同步 dev 时基线刷新不包庇本单改动的已确认用例

- 对应预期：EXPECT-02-1（主分组）、EXPECT-02-2、EXPECT-03-2（关联：本单改动仍被拦）。
- 前置数据：已接受的条目，三份测试文件，用例文档登记库存、退货两条用例。
- 入口操作：`atb claim` 首次认领 → 在工作区把库存用例改成 `stock = 5`（不提交）→ 人工 `status planned` 退回 → 别的条目在 dev 修改退货文件 → 真实 `git merge dev` 并进工作区 → `atb claim` 重新认领 → `atb report`。
- 预期：上报退出码非 0；反馈含库存文件路径与「核对库存」，不含退货文件路径与「核对退货」；反馈含「恢复…上报」「交回…分析」两条处理路径。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testPresyncRefreshDoesNotShieldOwnCaseChange"}
```

### EXPECT-02-2 被拦时不改状态、恢复后可上报

**规格**：前置：同 EXPECT-02-1。操作：上报被拦后，把本单改动的文件恢复成认领时的版本，再次上报。预期：被拦时不改条目状态、不改 dev 上的文件；恢复后上报成功，不再出现「用例保护检查未通过」。

#### 异常流程

由 SC-02 的后半段验证（被拦后比对状态文件原文与 dev 文件内容；写回认领时版本后再次上报，断言退出码 0 且输出不含拦截提示），复用同一引用块：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testPresyncRefreshDoesNotShieldOwnCaseChange"}
```

### EXPECT-03-1 留存口径不变

**规格**：前置：条目首次认领，或退回期间有新一轮 AI 分析完成。操作：认领。预期：按当前工作区重新留存；同一开发周期内续认保留最早一份基线，不覆写。

#### 正常流程

没有专用红灯用例：这一项是修复不能碰坏的既有行为，当前就是绿灯，构造不出黑盒红灯场景。间接覆盖证据：

- SC-01 的输入前置断言（首次认领留存三份文件；退回后重新认领的记录为 `requeued`；dev 未改动的退货条目保持认领时版本）——复用引用：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testPresyncedWorktreeRefreshesRequeuedBaseline"}
```

- 既有绿灯用例：BUG-20261129-001 `scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` 的 `testMissingBaselineEntryDoesNotBlockReport`（新一轮分析完成后重新认领按当前工作区重新留存）、`testCleanCycleAbsentEntryDoesNotBreakRegistrationCheck`（首次认领干净周期留存）；BUG-20261128-007 `scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs` 的 `testRequeueProtectsDevVersion`。

### EXPECT-03-2 本单已提交到工作分支的改动不因同步被洗白

**规格**：前置：本单在第一轮开发中把对某测试文件的改动提交到了工作分支，之后同步 dev。操作：重新认领后上报。预期：该文件仍按认领时留存的版本对照，本单的改动仍被拦下，不被换成 dev 版本而放行。

#### 异常流程

没有专用红灯用例：这一项同样是修复不能碰坏的既有行为，当前就是绿灯。间接覆盖证据：

- SC-02 验证了未提交的本单改动在基线刷新后仍被拦（关联行为）——复用引用：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testPresyncRefreshDoesNotShieldOwnCaseChange"}
```

- 既有绿灯用例：BUG-20261129-001 `scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` 的 `testBranchOnlyTestFileEntryIsNotCleaned`（SC-08：本单分支上提交过的用例文件，同步后对照版本不被清理、改动仍被拦）。
- 开发阶段补的护栏用例（「认领前已同步」变体，此前未覆盖）：

#### 异常流程

##### SC-03 认领前已同步 dev 时基线刷新不洗白本单已提交到工作分支的用例改动

- 对应预期：EXPECT-03-2（主分组）。
- 前置数据：已接受的条目，库存、退货两份测试文件，用例文档登记两条用例。
- 入口操作：`atb claim` 首次认领 → 在工作区把库存用例改成 `stock = 5` 并**提交到工作分支** → 人工 `status planned` 退回 → 别的条目在 dev 修改退货文件 → 真实 `git merge dev` 并进工作区（产生合并提交）→ `atb claim` 重新认领 → `atb report`。
- 预期：基线清单里库存条目仍是认领时留存的版本（对象哈希等于原文 SHA-1），退货条目换成 dev 版本；上报退出码非 0，反馈含库存文件路径与「核对库存」，不含退货文件路径与「核对退货」；被拦时状态文件原文不变。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs","method":"testCommittedOwnCaseChangeStaysProtectedAfterPresync"}
```

- 说明：开发阶段新增的护栏用例，写出时即绿（修复后的判定本来就不替换本单提交过改动的文件），不要求红灯。

## 未覆盖范围

- 「上一轮上报时已同步 dev」后又被退回的情形（design.md「根因分析」第 2 点）：是否纳入本单待人工确认，确认后需补一条用例。
- 旧格式基线清单（没有记录认领时提交）的处理方式：待人工确认后决定是否需要用例。
- 同步时发生内容冲突、目标分支在认领后继续前进等情形：与本单根因无关，沿用既有行为，未新增用例。
