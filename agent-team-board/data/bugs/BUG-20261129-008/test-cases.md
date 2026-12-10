# 测试用例 — BUG-20261129-008 合回复验失败后 dev 已前进，修复入库仍无法重试复验

> 第 2 轮（人工已答复三个问题）整理。本轮新增 8 条本单红灯用例，修订 1 条既有护栏用例的断言。

## 用例统计

本单一共涉及 9 条可执行用例，都没有占位、跳过或待办：

- 本单新增 8 条红灯用例（当前代码上全部断言红灯）：命令行 7 条，在 `scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs`；看板 1 条，在 `scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs`。
- 修订 1 条既有护栏用例的断言：BUG-20261128-001 的 SC-POST-REPORT-08（文件 `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`，方法 `testRetryStopsOnForeignCommit`）。它不登记在本单名下，修订后当前为红灯（原因文字尚未更新）。

| 预期行为 | 对应用例 | 本轮实测 | 说明 |
| --- | --- | --- | --- |
| EXPECT-01 看板和命令行都提供「在当前 dev 上重新复验」 | SC-01、SC-08 | 红灯 | 命令行正常流程；看板按钮 → 确认框 → 收口 |
| EXPECT-02 选定版本不含合回提交时拒绝 | SC-03 | 红灯 | 异常流程 |
| EXPECT-03 复验失败或期间 dev 又前进时不能解除挂起 | SC-02、SC-04 | 红灯 | 失败反馈；竞态作废 |
| EXPECT-04 普通重试与重新认领被挡住时指向恢复入口 | SC-05、SC-06、SC-07 | 红灯 | 普通重试拒绝；认领被拒；清理后认领恢复 |
| EXPECT-05 不变的部分 | SC-POST-REPORT-08（修订） | 红灯 | 护栏用例，不登记在本单名下 |
| EXPECT-06 界面文案中英文同步 | 无专门用例 | 未覆盖 | 见下方未覆盖范围 |

### 用例影响

先读了既有用例的输入与断言，再确定影响。`worktree-lifecycle-req-20261125-005.test.mjs` 里其余 40 多条用例里，只有下表这一条断言了「dev 已前进时普通重试的原因文字」，它的行为预期不变，只有原因文字要跟着改，所以只改这一条的断言。没有用例断言「已合回但尚未完成清理，请先重试清理」这句认领提示，也没有既有用例断言详情提示条里的按钮数量，其余用例不受影响。

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261128-001 SC-POST-REPORT-08 复验待重试时主工作区出现别人的提交，重试停下待人工处理（护栏） | `worktree-lifecycle-req-20261125-005.test.mjs` · `testRetryStopsOnForeignCommit` | 本单 EXPECT-04 第 1 点：普通重试仍拒绝，但原因从「请在主工作区检出本次合回的 …」改为说明主工作区已前进并指向 `--at-current` / 看板入口 | 输入不变。仍然断言：退出码非 0、不重跑复验、不新增提交、现场保留。只把「原因含『检出本次合回』」换成「原因含『主工作区已前进』和 `--at-current`」 | 修改断言。旧行为（拒绝）保留；原因文字按人工确认的 EXPECT-04 变化，旧断言会与新产品文案冲突 | 见下方第 3 条 |

### 测试入口与环境装配（Node 测试入口规则）

项目启用 `atb/no-undeclared-entry-in-test`，两个文件都按真实入口归类：

- `scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` → `bin/` 分区：经 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`，内部用 lite 虚拟子进程执行 `package.json` 的 `bin` 声明 `atb`）运行真实的 `atb claim / status / show / report / worktree-cleanup`。
- `scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` → `ui/` 分区：`i_openReqBoard` → `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）执行启动命令 `atb serve` 并用浏览器导航到 `http://127.0.0.1:{port}/?project=…`（首页 `/`，端口由装配动态取得）；认领与上报同样经 `i_createMockAgent`。

环境控制只在外部边界：`lite-fs` 内存卷、`lite-child_process`、`lite-cmd-git`（`t_install()`）、`lite-cmd-os`、`lite-cmd-mgr` 的 `node`/`npm` 命令结果。项目的 lint 脚本经 `mgr.t_defineUserCommand('npm', …)` 记录调用并返回成功。不替换任何自研业务函数，不预置复验步骤的结果——复验用例进程返回「通过 / 失败」是外部命令边界，业务判断（是否重跑、记哪个提交、是否清理）都由真实代码完成。

复用项目已有的 `litenvi-node` 0.1.0（`package.json` 已声明），没有新增依赖，没有发现 litenvi 能力缺口。

### 运行命令与结果

1. `node --test scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` → 7 条全部红灯，都是断言失败（当前代码对 `--at-current` 不做处理，仍回「请在主工作区检出本次合回的 …」；`verifiedTip` 为 undefined；认领提示仍是「请先重试清理」）。
2. `node --test scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` → 1 条红灯：详情提示条里「在当前 dev 上重新复验」按钮数量为 0。
3. `node --test --test-name-pattern 'SC-POST-REPORT-08' scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` → 修订后红灯：原因仍是旧文案。
4. `npx eslint` 对上述三个测试文件 → 0 错误 0 警告。

说明：本条目的工作区里没有上一轮开发留下的实现，红灯都是真实的「行为未实现」。

### 未覆盖范围

- 「确认并继续」被挡时的原因文字（EXPECT-04 第 2 点）：它与「重试收口」共用 `i_retryWorktreeCleanup` 返回的 reason，命令行 SC-05 已覆盖该 reason；看板确认卡片上的展示没有单独的页面用例，开发时请手动点一次核对。
- 超时：复验命令沿用现有 300 秒上限，没有单独用例。
- 看板上「dev 未检出时新按钮置灰」「复验失败 / 作废后的红色 toast」「英文文案」（EXPECT-02、EXPECT-03 的界面侧、EXPECT-06）：由 ui-demo.html 给出设计，没有可执行用例；i18n 既有测试会在文案进 `i18n.js` 后一并跑到。
- 非工作区路径（普通路径）的收口与确认不受影响，本单没有用例。
- 真实 Git 与真实进程下的表现未测，全部用例跑在内存 Git 与虚拟子进程上。

## 具体用例

### EXPECT-01 看板和命令行都提供「在当前 dev 上重新复验」

#### SC-01 dev 前进后在当前提交上重新复验通过并完成收口

- 对应预期行为：EXPECT-01 验收条件 1、2、3（命令行）。
- 前置数据：内存 Git 项目，`dev` 上一笔基线；项目有 lint 脚本；已计划的需求 REQ-20261008-001；登记一条可执行用例 `scripts/tests/bin/example.test.mjs`。
- 入口操作：`atb claim` → 工作区写实现与用例 → `atb report`（主工作区首次复验失败）→ dev 上提交修复 → `atb worktree-cleanup <ID> --at-current`。
- 预期：退出码 0；输出「本次复验的提交：<当前提交>（原合回提交 <合回提交>」和成功提示；lint 与用例都在主工作区重新执行；工作区目录删除、记录消失；合回提交和修复提交仍是 HEAD 的祖先；已提交的测试报告「合回后复验」节含 `<主工作区> · <当前提交> ·`、不含「复验失败」；本单只新增一笔只含 test-report.md 的留痕提交。
- 独立观测：命令输出、`npm` 调用账本、`node --test` 进程的 cwd、工作区目录是否存在、`atb show --json`、`git merge-base --is-ancestor`、`git show HEAD:…test-report.md`、提交列表。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testReverifiesOnCurrentDevAndClosesOut"}
```

#### SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口

- 对应预期行为：EXPECT-01 验收条件 4；界面设计的正常、确认框、成功三种状态。
- 前置数据：同 SC-01（看板世界的内存 Git 项目），没有 lint 脚本。
- 入口操作：模拟 Agent 认领、上报（主工作区首次复验失败）→ dev 上提交修复 → 页面切到「待确认」→ 打开条目详情 → 点「在当前 dev 上重新复验」→ 确认框点「开始复验」。
- 预期：提示条标题「已合回，收口待处理」，同时有「重试收口」和「在当前 dev 上重新复验」两个按钮，此时还没有发请求；确认框显示标题、原合回提交与本次提交的 7 位短号、「作废」说明，确认前仍未发请求；确认后恰好一次 `POST /api/item/<ID>/worktree-cleanup`，请求体 `atCurrent: true`；toast「已在当前 dev 上重新复验通过」；提示条消失；工作区记录文件与目录消失；修复提交未被回退；已提交报告的复验节含当前提交号、不含失败记录。
- 独立观测：页面可见文本与按钮、请求账本 `f.requests`、`runtime/workspaces/<ID>.json` 是否存在、`git merge-base`、`git show HEAD:…test-report.md`。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs","method":"testBoardReverifyOnCurrentDev"}
```

### EXPECT-02 选定版本不含合回提交时拒绝，不做任何复验

#### SC-03 选定版本不包含合回提交时拒绝且不复验

- 对应预期行为：EXPECT-02 第 1 条及验收条件。
- 前置数据：上报后主工作区复验失败，得到合回提交；`git reset --hard <合回提交>^` 把 dev 重置到合回之前。
- 入口操作：`atb worktree-cleanup <ID> --at-current --json`。
- 预期：退出码 1；`reason` 含「不包含本次合回的提交 <合回提交>」和当前提交号；`removed: false`；复验用例进程运行次数不变；本单提交列表不变；工作区记录仍是 cleanup-pending、目录仍在。
- 独立观测：命令输出、`node --test` 进程调用账本、提交列表、`atb show --json`、目录是否存在。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testReverifyRejectsVersionWithoutMerge"}
```

### EXPECT-03 复验失败或执行期间 dev 又前进时，结果不能用于解除挂起

#### SC-02 当前提交上的复验仍失败时如实记录并保留现场

- 对应预期行为：EXPECT-03 验收条件 1。
- 前置数据：上报后复验失败；dev 上提交修复；主工作区的复验用例进程始终返回失败。
- 入口操作：`atb worktree-cleanup <ID> --at-current --json`。
- 预期：退出码 1；`status: failed`；`verifiedTip` 等于当前提交；`reason` 以「已合回，复验失败：」开头并带出用例名「验证示例」；`removed: false`；主工作区确实运行了用例；已提交报告复验节含 `<主工作区> · <当前提交> ·` 和「复验失败」；原有提交原样在前，只新增一笔只含 test-report.md 的提交；工作区记录仍是 cleanup-pending 且原因等于命令的 reason，目录仍在。
- 独立观测：命令输出、进程调用账本、`git show`、提交列表、`atb show --json`、目录。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testReverifyFailureKeepsScene"}
```

#### SC-04 复验期间 dev 再次前进时本次结果作废

- 对应预期行为：EXPECT-03 验收条件 2。
- 前置数据：上报后复验失败；dev 上提交修复（这是本次选定版本）。
- 入口操作：主工作区复验用例进程启动的那一刻，在 dev 上再提交一笔；命令为 `atb worktree-cleanup <ID> --at-current --json`。
- 预期：退出码 1；`status: failed`；`reason` 含「复验期间 dev 已前进」「本次结果作废」，并同时含选定提交与复验期间的新提交；复验用例确实启动过 1 次；`removed: false`；工作区记录仍是 cleanup-pending，目录仍在；已提交报告的复验节要么为空、要么带着「已前进」的作废原因；存在确认记录时其状态不是 resolved。
- 独立观测：命令输出、进程启动计数、`atb show --json`、目录、`git show`、`runtime/confirms/confirms.json`。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testReverifyVoidsWhenDevAdvances"}
```

### EXPECT-04 普通重试与重新认领被挡住时，明确指向恢复入口

#### SC-07 复验通过并清理后可以重新认领

- 对应预期行为：EXPECT-04 第 3 条后半句及验收条件 3。
- 前置数据：上报后复验失败；dev 上提交修复；`--at-current` 复验通过并清理；人工把条目退回已计划。
- 入口操作：另一会话 `atb claim <ID> --by w2`。
- 预期：退出码 0；条目状态 in-progress、认领人 w2；`atb show --json` 的 worktree.state 为 active 且有路径；新工作区的 HEAD 等于 dev 最新提交。
- 独立观测：`runtime/status/<ID>.json`、`atb show --json`、工作区目录里的 `git rev-parse HEAD`。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testClaimWorksAfterReverifyCleanup"}
```

#### SC-05 普通重试在 dev 已前进时拒绝并指向恢复入口

- 对应预期行为：EXPECT-04 第 1 条及验收条件 1。
- 前置数据：上报后复验失败；dev 上提交修复。
- 入口操作：`atb worktree-cleanup <ID> --json`（不带 `--at-current`）。
- 预期：退出码 1；`reason` 含「主工作区已前进」、当前提交号、合回提交号、`atb worktree-cleanup <ID> --at-current` 和「在当前 dev 上重新复验」；复验用例进程运行次数不变；本单提交列表不变；工作区记录仍是 cleanup-pending，目录仍在。
- 独立观测：命令输出、进程调用账本、提交列表、`atb show --json`、目录。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testPlainRetryPointsToReverifyEntry"}
```

#### SC-06 复验未通过前重新认领被挡住并指向恢复入口

- 对应预期行为：EXPECT-04 第 3 条及验收条件 2。
- 前置数据：上报后复验失败；dev 上提交修复；人工把条目退回已计划。
- 入口操作：另一会话 `atb claim <ID> --by w2`。
- 预期：退出码非 0；输出含「已合回但尚未完成清理」、`atb worktree-cleanup <ID> --at-current` 和「在当前 dev 上重新复验」；条目仍是 planned、owner 为 null、没有认领锁；工作区记录文件与目录都还在。
- 独立观测：命令输出、`runtime/status/<ID>.json`、`runtime/.locks/<ID>.lock` 是否存在、`runtime/workspaces/<ID>.json` 是否存在、目录。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs","method":"testClaimBlockedPointsToReverifyEntry"}
```
