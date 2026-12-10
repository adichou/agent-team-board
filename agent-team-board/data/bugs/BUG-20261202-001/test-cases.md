# 测试用例 — BUG-20261202-001 atb run autocommit 对手工开发运行重试收口提交时崩溃

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- 总数：2 例可执行黑盒用例，都是本单新增，当前全红（2026-12-02 实测）。另有 1 项预期行为由既有用例间接覆盖、未改动。
- 修复后要验证的行为：手工开发（运行编号 `manual-<单号>`、没有批次号）收口提交挂起后，`atb run autocommit` 能重试合回；不能合回时说清原因；不抛 Node 内部错误；批量运行的既有重试不变。

| 预期行为 | 用例 | 文件 / 方法 | 状态 |
| --- | --- | --- | --- |
| EXPECT-01 手工运行尚未上报时重试，保留现有守卫 | SC-BUG-01 的「上报前先重试」步骤 | `autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryAfterMergeFailure` | 该步骤当前已绿；所在用例整体红（红在 EXPECT-02） |
| EXPECT-02 故障仍在时重试如实返回失败 | SC-BUG-01 | 同上 | 红 |
| EXPECT-03 故障撤销后重试完成合回 | SC-BUG-01 | 同上 | 红 |
| EXPECT-04 成功后重复执行不重复提交 | SC-BUG-02 | `autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryIsIdempotent` | 红 |
| EXPECT-05 批量运行既有重试行为不变 | 间接覆盖：REQ-20261125-005 的 SC-14 | `worktree-lifecycle-req-20261125-005.test.mjs` · `testMergeRetryAfterGitFailure` | 既有用例，未改动，当前绿 |

**用例影响**：核查了所有提到 `autocommit` 的既有用例（`scripts/tests` 全目录搜索）：只有 REQ-20261125-005 的 SC-14 一例，它验证的是批量运行的重试，本单预期行为明确要求它不变，所以保留、不修改、不删除断言。本单不改动任何其他条目的用例。

**未覆盖范围**：
- 没有工作区的手工运行（存量认领）重试：当前 git 项目认领都会创建工作区，黑盒上构造不出稳定的现场，未覆盖。
- 登记复现步骤里的「主仓有与合回结果冲突的遗留文件」这一现场：用例改用注入 Git merge 失败制造同样的挂起（合回失败、待人工确认），两者走同一段合回代码；冲突文件现场没有单独写用例。

**测试入口与装配**（按 `atb/no-undeclared-entry-in-test`）：
- 分区：`scripts/tests/bin/`。清单入口是 `package.json` 的 `bin.atb`（`scripts/atb.mjs`）；用例经 `scripts/tests/lib/mock-agent.mjs` 的 `i_createMockAgent` 启动真实 `atb` 命令（lite 虚拟 node 子进程），Git 经 `scripts/tests/lib/atb-git-proxy.mjs` 的 `i_gitFace` 走 `litenvi-node/lite-cmd-git.mjs` 内存 Git。
- 环境控制：`lite-fs.t_mock`（内存卷，只放行仓库源码与 litenvi-node）、`lite-child_process.t_mock`、`t_installOs` / `t_installGit`；故障注入用 `mgr.command('git').t_onRun` 让主仓下一次 `git merge` 返回 128，每例 `t.after` 与 `finally` 撤销。
- 被测项目清单刻意不含 litenvi-node：本单验证与依赖无关的重试入口，不把用例登记等门槛混进来。
- 运行命令（在条目工作区根执行）：`node --test scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs`；lint：`npx eslint scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs`（2026-12-02 实测 0 错误 0 警告）。

## 具体用例

下面每例写清：对应预期行为、准备什么、从哪里操作、应该看到什么（在哪观测）、在哪个文件和方法（`code-ref-js` 引用块就是登记）。所有命令都在内存卷里的演示项目执行，`atb` 由 mock Agent 启动。

### EXPECT-01 手工运行尚未上报时重试，保留现有守卫

规格原文（与 README 逐字一致）：

- 前置环境：手工开发已认领条目（带独立工作区），还没有上报；运行账本 `manual-<单号>` 的阶段是 reserved（预留）。
- 操作：执行 `atb run autocommit manual-<单号>`。
- 预期结果：不执行任何提交，退出码非 0，输出「只有回执核验通过（reported）的运行才能重试」，不出现 Node 内部类型错误（如 `"path" argument`）。


#### 正常流程（守卫）

##### SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回（上报前先重试步骤）

对应预期行为：EXPECT-01（本步）、EXPECT-02、EXPECT-03。一项用例覆盖同一现场的三步，统计只计一次。
- 前置数据：dev 上有一笔基线提交、一个已计划条目；`atb claim <单号> --by w1` 后条目带独立工作区，运行账本 `manual-<单号>` 阶段为 reserved。
- 操作：执行 `atb run autocommit manual-<单号>`。
- 预期：退出码非 0；输出含「只有回执核验通过（reported）的运行才能重试」；输出不含 `"path" argument`。
- 观测：命令的退出码与输出。
- 文件 / 方法：`scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryAfterMergeFailure`

```code-ref-js
{"path": "scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs", "method": "testManualRunRetryAfterMergeFailure"}
```

- 当前结果：这一步本身已绿（现有守卫在取批次之前）；用例整体红在后面的 EXPECT-02。

### EXPECT-02 手工运行合回失败挂起后重试，故障仍在时如实返回失败

规格原文（与 README 逐字一致）：

- 前置环境：手工开发已不带 `--run` 上报，收口时合回被 Git 拒绝；条目在「待人工确认」清单里，工作区保留并记为「合回失败」，dev 上没有本单提交。运行账本阶段为 reported、批次号为空。
- 操作：让合回继续被 Git 拒绝，执行 `atb run autocommit manual-<单号>`。
- 预期结果：命令正常返回（退出码 0），不抛 Node 内部类型错误、不输出异常堆栈；输出说明自动提交没有完成，并带上 Git 拒绝的原因；工作区仍保留且状态为「合回失败」；dev 的 HEAD 不变、没有本单提交；条目仍在「待人工确认」清单里。


#### 异常流程

##### SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回

对应预期行为：EXPECT-02（主）、EXPECT-01、EXPECT-03。
- 前置数据：认领后在工作区写 `src/fix.js`；注入一次 Git merge 失败后 `atb report <单号> --summary 完成 --by w1`（不带 `--run`）。基线断言：运行账本阶段 reported、`batchId` 为 null，条目在 `atb confirm list --json` 的清单里。
- 操作：再次注入 Git merge 失败，执行 `atb run autocommit manual-<单号>`，随后撤销故障。
- 预期：输出不含 `"path" argument`，stderr 不含异常堆栈；退出码 0；输出含「未完成 / 失败 / 跳过」之一，并带上注入的原因 `fatal: fixture: merge denied`；`atb show --json` 的工作区状态为 merge-failed，工作区目录仍在；dev 上没有主题带单号的提交，HEAD 与挂起前相同；条目仍在待人工确认清单里。
- 观测：命令退出码与输出、`atb show --json`、文件系统、Git 历史、`atb confirm list --json`。
- 文件 / 方法：`scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryAfterMergeFailure`

```code-ref-js
{"path": "scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs", "method": "testManualRunRetryAfterMergeFailure"}
```

- 当前红灯（2026-12-02 实测断言消息）：`重试不得抛出 Node 内部类型错误：✗ The "path" argument must be of type string. Received null`。

### EXPECT-03 故障撤销后重试完成合回

规格原文（与 README 逐字一致）：

- 前置环境：同 EXPECT-02，随后撤销了让合回失败的故障。
- 操作：再次执行 `atb run autocommit manual-<单号>`。
- 预期结果：退出码 0，输出「已完成 <单号> 的自动提交」；dev 上出现主题带本单号的新提交，本单实现（`src/fix.js`）进入 dev；工作区被删除；条目退出「待人工确认」清单；运行账本 `manual-<单号>` 的 `autoCommit.status` 为 committed、`worktree.state` 为 merged。走的是与批量运行相同的重试合回流程。


#### 正常流程

##### SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回

对应预期行为：EXPECT-03（主）、EXPECT-01、EXPECT-02。
- 前置数据：同 EXPECT-02 的步骤做完，故障已撤销。
- 操作：执行 `atb run autocommit manual-<单号>`。
- 预期：退出码 0；输出含「已完成 <单号> 的自动提交」；dev 上出现主题带单号的提交，`src/fix.js` 已提交；工作区目录已删除；`atb confirm list --json` 不再有该条目；运行账本 `autoCommit.status` 为 committed、`worktree.state` 为 merged。
- 观测：命令退出码与输出、Git 历史、文件系统、`atb confirm list --json`、运行账本文件 `runtime/dispatch/runs/manual-<单号>/run.json`。
- 文件 / 方法：`scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryAfterMergeFailure`

```code-ref-js
{"path": "scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs", "method": "testManualRunRetryAfterMergeFailure"}
```

- 当前红灯：同一用例，红在 EXPECT-02 的崩溃处，走不到这一步。

### EXPECT-04 合回成功后再执行同一命令不重复提交

规格原文（与 README 逐字一致）：

- 前置环境：同 EXPECT-03，重试已经完成合回。
- 操作：再执行 `atb run autocommit manual-<单号>` 两次。
- 预期结果：两次都正常返回（退出码 0），不抛 Node 内部类型错误、不输出异常堆栈；dev 的 HEAD 不变，主题带本单号的提交数量不变（不产生重复提交）。再次执行的输出文案不在本单约定内，见文末「分析补充，待人工确认」。


#### 异常流程（重复操作）

##### SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交

对应预期行为：EXPECT-04。
- 前置数据：与 SC-BUG-01 相同的挂起现场（认领、写实现、注入合回失败后上报）。
- 操作：执行 `atb run autocommit manual-<单号>` 完成合回；记下 dev 的 HEAD 与主题带单号的提交数；再执行同一命令两次。
- 预期：第一次重试退出码 0；后两次每次都不含 `"path" argument`、stderr 不含异常堆栈、退出码 0；dev 的 HEAD 与提交数与记下的相同。
- 观测：命令退出码与输出、Git 历史。
- 文件 / 方法：`scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryIsIdempotent`

```code-ref-js
{"path": "scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs", "method": "testManualRunRetryIsIdempotent"}
```

- 当前红灯（2026-12-02 实测断言消息）：`重试应成功：✗ The "path" argument must be of type string. Received null`（第一次重试就崩了）。

### EXPECT-05 批量运行（有批次号）的既有重试行为不变

规格原文（与 README 逐字一致）：

- 前置环境：批量运行（运行编号形如 `run-…`、带批次号）收口时合回失败并挂起。
- 操作：撤销故障后执行 `atb run autocommit <运行编号>`。
- 预期结果：与修复前相同——重试完成合回，dev 出现本单提交，工作区删除，条目退出待人工确认（即 REQ-20261125-005 的 SC-14 所验证的行为）。


#### 既有用例间接覆盖（本单不改）

这一项没有专用新用例：它验证的是「行为不变」，能证明它的只有既有绿灯用例 REQ-20261125-005 的 SC-14「Git 写入失败后合回失败，用原运行重试成功」（文件 `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`，方法 `testMergeRetryAfterGitFailure`，断言批量运行重试后合回成功、工作区删除、退出待人工确认）。该用例不属于本单，本单不登记、不改动；开发合入后它必须仍然绿。

为满足「每项预期行为至少登记一个引用」，这里复用本单红灯用例的引用块：

##### SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回（作为 EXPECT-05 的登记引用）

- 文件 / 方法：`scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · `testManualRunRetryAfterMergeFailure`

```code-ref-js
{"path": "scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs", "method": "testManualRunRetryAfterMergeFailure"}
```
