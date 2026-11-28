# 测试用例 — BUG-20261128-005 收口验证失败原因显示 Node 警告并被截断

本单要验证的是：收口时关联测试没通过，给出失败原因的地方（命令回显、工作区状态记录、条目报告、看板确认面板）要先说清哪条用例失败、期望与实际各是什么。下面的用例从真实入口（`atb report` 命令、浏览器里的任务页）驱动完整生产逻辑，只在「测试子进程的输出」这一环境边界上打桩。

## 用例统计

**总数：5 条**，全部是真实行为用例（没有占位、没有跳过），本轮执行结果全部红灯——这正是预期：修复还没做。

| 预期行为 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 单条用例失败：原因先写用例名、期望与实际 | SC-01 | `scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs` → `testReasonNamesFailedCaseBeforeWarning` |
| EXPECT-02 多条用例失败或用例名很长 | SC-02、SC-03 | 同上文件 → `testReasonListsEveryFailedCase`、`testReasonKeepsCountAndLeadingNamesWhenTooLong` |
| EXPECT-03 合回后复验失败同口径 | SC-05 | 同上文件 → `testRecheckReasonNamesFailedCase` |
| EXPECT-04 面板归类能识别「关联用例未通过」 | SC-04 | `scripts/tests/ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs` → `testPanelClassifiesFailedCases` |

### 测试入口与装配

- 项目启用了 `atb/no-undeclared-entry-in-test`（入口分区检查），两个文件分别落在：
  - `bin/`：经 lite 虚拟子进程执行真实 `atb` 入口（`package.json` 的 `bin.atb` → `scripts/atb.mjs`）。调用链：`i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）→ `agent.run / call / json`；Git 走 `i_gitFace`（`scripts/lib/atb-git-proxy.mjs`）+ `lite-cmd-git` 内存 Git。
  - `ui/`：执行 `uiTest.startup`（`atb serve`）并用浏览器进入 `http://127.0.0.1:{port}/`（端口取自装配结果），再点「任务」进入任务页。调用链：`i_openConfirmation` → `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）+ 种子 `i_seedDevelopConfirm`（`scripts/tests/lib/confirm-data.mjs`）。
- 依赖：沿用项目已有的 `litenvi-node`（package.json 当前为 `0.1.0`），没有新增依赖，不需要 licenses.md。
- 环境边界控制：`mgr.command('node').t_onRun` 只对「`node --test … <关联用例文件>`」这一条子进程调用返回预设的退出码、TAP 标准输出和 stderr，并记录调用目录；`atb` 本身、lint 判定、原因提取、截断、报告与记录写入都是生产代码真实执行。文件系统用 lite 内存卷，每例 `t_unmock` 复位。

### 用例影响（既有用例）

核查范围：`scripts/tests/` 下所有涉及 `i_closeoutFailure` / `i_runCloseoutChecks`、「合回前验证」「合回后复验」、`merge-failed`、确认面板原因归类的用例文件，共两个：

- `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`：其中「本单收口 SC-03」（只断言不快进、调用目录、工作区保留）、「本单收口 SC-04 / 06 / 11」（断言合回、检视文档、报告三阶段标题与「失败」字样）都不对失败原因的文字内容做断言，修复后预期不变，**保留不改**。
- `scripts/tests/ui/tasks/confirms.test.mjs` 的 SC-CONFIRM-12：验证 Git 索引锁的归类，原因文字不含「关联用例未通过」，新归类不触发，**保留不改**。

没有需要修订或删除的既有用例。以下是新增用例。

## 具体用例

### EXPECT-01 单条用例失败：原因先写用例名、期望与实际

#### 正常流程

##### SC-01 单条用例红灯时原因写明用例名、期望与实际

- **对应预期**：EXPECT-01 全部判定条件，以及「不改变的行为」。
- **前置数据**：dev 上一笔基线提交；一条已计划的 Bug 条目；认领后在工作区的 `test-cases.md` 里登记一条关联用例（`code-ref-js` 引用块）。
- **真实入口操作**：测试子进程（环境边界）返回退出码 1、一条 `not ok` 的 TAP 记录（含 `expected: 'committed'`、`actual: 'failed'`）、stderr 为 Node 的 inspector 警告；执行 `atb report BUG-20261128-001 --summary "开发自测通过" --by w1 --json`。
- **预期与观测位置**：
  1. dev 提交号不变；测试进程只在工作区目录调用一次；`runtime/workspaces/<单号>.json` 的 `state` 为 `merge-failed`。
  2. 同一文件的 `reason` 以 `合回前验证失败：关联用例未通过（1 条）：<用例名>` 开头，含 `期望 'committed'` 与 `实际 'failed'`，不含 `Using the inspector`，不超过 200 字。
  3. 命令 JSON 输出的 `closeout.suspended.reason` 以 `自动提交失败：合回前验证失败：关联用例未通过（1 条）：` 开头。
  4. `closeout.autoCommit.errorFull`（完整原因）同时含用例名和警告原文。
  5. 工作区里条目报告 `test-report.md` 的「合回前验证」段含 `not ok 2 - <用例名>`。
  6. `runtime/commits/verification/<单号>/<最新目录>/` 下的运行记录含测试进程条目，`stderr` 与 `stdout` 完整保存。
- **实际文件 / 方法**：

```code-ref-js
{ "path": "scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs", "method": "testReasonNamesFailedCaseBeforeWarning" }
```

### EXPECT-02 多条用例失败或用例名很长：保留总条数，尽量多列用例名

#### 正常流程

##### SC-02 多条用例红灯时原因按顺序列出全部失败用例

- **对应预期**：EXPECT-02 多条失败；EXPECT-01 的「没有期望/实际值时写错误首行」。
- **前置数据**：同 SC-01。
- **真实入口操作**：测试子进程返回三条 `not ok`（第一条是用例代码抛错、没有 expected/actual，错误文字为「等待合回锁超时」；后两条带期望/实际），stderr 为 Node 警告；执行 `atb report`。
- **预期与观测位置**：dev 不变；`runtime/workspaces/<单号>.json` 的 `reason` 以 `合回前验证失败：关联用例未通过（3 条）：<名 1>；<名 2>；<名 3>` 开头，含「等待合回锁超时」，不含 Node 警告，不超过 200 字。
- **实际文件 / 方法**：

```code-ref-js
{ "path": "scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs", "method": "testReasonListsEveryFailedCase" }
```

#### 边界

##### SC-03 用例名过长时原因保留条数、前几条与剩余条数

- **对应预期**：EXPECT-02 放不下时的规则。
- **前置数据**：同 SC-01。
- **真实入口操作**：测试子进程返回五条 `not ok`，每条用例名约 100 字；执行 `atb report`。
- **预期与观测位置**：`reason` 以 `合回前验证失败：关联用例未通过（5 条）：` 开头；含第一条用例名；含「另 M 条」且「原因里出现的用例名个数 + M = 5」；列出条数介于 1 到 4 之间；不含 Node 警告；不超过 200 字。
- **实际文件 / 方法**：

```code-ref-js
{ "path": "scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs", "method": "testReasonKeepsCountAndLeadingNamesWhenTooLong" }
```

### EXPECT-03 合回后复验失败同口径

#### 正常流程

##### SC-05 合回后复验失败的原因同口径

- **对应预期**：EXPECT-03。
- **前置数据**：同 SC-01。
- **真实入口操作**：测试子进程按调用目录区分——在工作区目录运行时通过（`ok 1`），在看板目录（合回后复验）运行时失败（一条 `not ok` + Node 警告）；执行 `atb report`。
- **预期与观测位置**：dev 已前进（合回前通过所以已合回）；命令输出里有一行以 `已合回，复验失败：关联用例未通过（1 条）：<用例名>` 开头并含 `期望 'committed'` 与 `实际 'failed'`；复验失败的原因里不出现 `Using the inspector`。
- **实际文件 / 方法**：

```code-ref-js
{ "path": "scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs", "method": "testRecheckReasonNamesFailedCase" }
```

### EXPECT-04 看板面板归类能识别「关联用例未通过」

#### 正常流程

##### SC-04 关联用例未通过时面板归类不再显示原因未知

- **对应预期**：EXPECT-04 正常状态与不变的行为。
- **前置数据**：浏览器打开看板任务页；一条开发确认记录（waiting），把它的 `reason`、`error.summary`、`error.full` 换成收口会写出的关联用例失败原因（摘要以 `关联用例未通过（1 条）：<用例名> 期望 'committed' 实际 'failed'` 开头，完整原因另带「附：」Node 警告）。
- **真实入口操作**：关闭并重新打开「待人工确认提交」面板；点击「完整错误」展开。
- **预期与观测位置**：
  1. 面板出现归类条 `.confirm-classify.k-case-failed`，结论含「关联用例未通过」，处理指引含「用例」。
  2. 整个任务页（`#reqView`）不含「原因未知」，没有 `.confirm-classify.k-unknown`。
  3. `.confirm-err-summary` 含用例名与 `实际 'failed'`；展开后 `.confirm-err-full pre` 含用例名与 `Using the inspector`。
  4. 没有发出 `/api/confirms/<单号>/continue` 请求；确认记录仍是 `waiting`。
- **实际文件 / 方法**：

```code-ref-js
{ "path": "scripts/tests/ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs", "method": "testPanelClassifiesFailedCases" }
```

### 实际运行命令与结果

```bash
# 在条目工作区（atb refine next 返回的 分析工作区）执行
node --test scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs scripts/tests/ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs
npx eslint scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs scripts/tests/ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs
```

2026-11-28 分析阶段实际结果：lint 0 错误 0 警告；5 条用例全部红灯，失败点都是本单要修的行为：

- SC-01 / 02 / 03：`reason` 是 `合回前验证失败：(node:93196) Warning: Using the inspector…`（现网现象原样复现）。
- SC-05：复验失败原因同样是 Node 警告。
- SC-04：面板上找不到 `k-case-failed` 归类条。

修复后同一命令应 5 条全绿。

### 未覆盖范围（如实说明）

- 多个关联用例文件分别失败时的合并（待确认建议 1）、lint 失败标签（建议 2）、超长 TAP 输出（建议 3）：未登记用例。
- 进程无法启动 / 超时、依赖安装失败的原因取材：本单要求保持现状，没有新增用例；现有 REQ-20261127-002 的「依赖安装失败后重试」等用例继续覆盖流程本身。
- 面板的「重新核验 / 确认并继续」触发合回前验证的完整闭环：SC-04 只验证归类呈现，触发链路由 REQ-20261125-005 / REQ-20261127-002 的既有用例覆盖。
