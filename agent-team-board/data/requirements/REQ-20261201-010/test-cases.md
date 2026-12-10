# 测试用例 — REQ-20261201-010 点击发布时先跑 main 全量测试并推送 main 和 dev 到远端，成功才置为已发布，然后发布到 npm

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮分两部分：本单新写的 11 个用例（一个文件），以及按人工确认的规格同步修订的 10 个既有用例（两个既有文件）。全部是浏览器黑盒用例，都走真实页面和生产前后端。

| 规格 | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 | SC-01 | 1 |
| SPEC-02 | SC-01, SC-02, SC-BUILD-PUBLISH-01, SC-BUILD-PUBLISH-06, SC-BUILD-PUBLISH-07, 主干前进后仍可发布（main / master 循环 2 例） | 7 |
| SPEC-02-1 | SC-04 | 1 |
| SPEC-03 | SC-01, SC-03, SC-BUILD-PUBLISH-01, SC-BUILD-PUBLISH-06, SC-BUILD-PUBLISH-07, 主干前进后仍可发布（2 例） | 7 |
| SPEC-04 | SC-01, SC-02, SC-03, SC-BUILD-PUBLISH-01 | 4 |
| SPEC-05 | SC-09, SC-NPM-01 | 2 |
| SPEC-05-1 | SC-10, SC-NPM-03 | 2 |
| SPEC-05-2 | SC-11, SC-NPM-04, SC-NPM-05 | 3 |
| SPEC-10 | SC-01 | 1 |
| SPEC-11 | SC-01, SC-BUILD-PUBLISH-01 | 2 |
| SPEC-09 | SC-08 | 1 |
| SPEC-06 | SC-01, SC-02, SC-08, SC-10 | 4 |
| SPEC-07 | SC-02, SC-03, SC-07, SC-10, SC-11 | 5 |
| SPEC-08 | SC-05, SC-06, SC-07 | 3 |

合计 21 个用例：本单新写 11 个（SC-01 ～ SC-11），修订既有 10 个（`build-publish.test.mjs` 里 5 个：SC-BUILD-PUBLISH-01 / 06 / 07 和「主干前进后仍可以从页面发布」的 main、master 2 例；`publish-npm-req-20261127-003.test.mjs` 里 5 个：SC-NPM-01 ～ 05）。跨规格的用例只在它主的规格下计数一次（SC-01 归 SPEC-01，SC-02 归 SPEC-02，SC-03 归 SPEC-03，SC-04 归 SPEC-02-1，SC-05/06/07 归 SPEC-08，SC-08 归 SPEC-09，SC-09 归 SPEC-05，SC-10 归 SPEC-05-1，SC-11 归 SPEC-05-2；既有用例按原条目计数，这里只列关联）。没有占位用例，不删除任何用例或测试文件。

2026-12-01 实际执行结果（规格尚未实现）：本单新写 11 例全部红灯；修订的 10 例里 9 例红灯（SC-BUILD-PUBLISH-01 / 06 / 07、循环 2 例、SC-NPM-01 / 03 / 04 / 05），失败类型均为 `ERR_ASSERTION`，红在「推送 main、dev」「置为已发布后才上传 npm」「npm 失败保留已发布」这几条新断言上；SC-NPM-02（取消确认）只加了远端夹具、断言没动，仍是绿灯，所以不登记引用。三个测试文件加一个共享辅助的 lint（命令见文末）0 错误 0 警告。

### 环境装配与测试入口

- 分区：`ui/`。经 `i_openBuild`（`scripts/tests/lib/lite-build-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）启动 `atb serve` 并进入首页 `http://127.0.0.1:{port}/?project=…`。
- 远端 Git：测试环境用的是 litenvi 的内存 Git，项目目录和仓库都不在磁盘上，挂不了人工答复里说的本地裸仓库。所以用例在「git 命令」这个环境边界上装了一个极简远端（共享辅助 `scripts/tests/lib/publish-remote.mjs`：`i_createPublishRemote` 建观测句柄，`i_installPublishRemote` 挂 `mgr.command('git').t_onRun` 钩子并返回清理函数，各用例在 openBoard 的 setup 里挂钩子、用 `t.after` 登记）。它的作用等同本地裸仓库：记下每个分支当前指向的提交，按配置回包（成功 / 被拒 / 超时 / 没有 origin），并记录「哪个分支被推成了哪个提交」「查询过哪些分支」。发布业务怎么决定推不推、推什么，全部由真实产品代码完成。已列在 README「分析补充，待人工确认」第 3 点。
- npm 仓库：npm 命令走 litenvi 的命令边界（`mgr.command('npm').t_onRun`），只在「上传被拒 / 超时 / 查询失败 / 查询不到」这些环境结果上回包，成功路径回落内置实现；上传成功的对账查询（`npm view`）也用内置实现。
- main 全量测试：SC-08 给夹具项目提交带 `test` 脚本的 `package.json`，再让 `npm`（参数含 `test`）与 `node`（参数含 `--test`）命令一律失败。REQ-20261201-009 的分析已完成但尚未实现，它实际用什么命令跑测试要在它实现后核对一次。
- npm 夹具：SC-09 ～ SC-11 给夹具项目提交带 `publishConfig.registry` 的 `package.json`，启用 npm 发布（检查阶段会真实执行 `npm pack`）。

### 用例影响（既有用例）

对照产品代码逐条读过既有发布用例。下面 10 个用例验证的行为被本单规格（人工第 1 轮答复）明确改变，本轮已直接修订；修订都是把断言改成新行为或加严，没有放宽，没有删除：

| 用例编号与名称 | 实际文件 / 方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUILD-PUBLISH-01 检查与明确确认分离（REQ-20261025-001 等多条目） | `scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_01_检查与明确确认分离` | SPEC-02 / SPEC-03 / SPEC-04 | 夹具没有远端；确认后直接「已发布」 | 夹具加测试远端；新增断言「推送 main、dev 各一次且不强制」；原有断言（token、已发布、发布时间、卡片标签、无官网请求）全部保留。已改，红灯 | `node --test scripts/tests/ui/build/build-publish.test.mjs` |
| SC-BUILD-PUBLISH-06 发布零 git 工作区操作（BUG-20260928-014） | 同上 → `test_SC_BUILD_PUBLISH_06_发布零_git_工作区操作` | SPEC-02 / SPEC-03 | 断言「零推送」改为「main、dev 各一次普通推送且不强制」 | 修改断言（不是放宽：从「零推送」改成「恰好两次成功且不带强制参数的推送」）；「不 checkout / switch / pull / reset / revert / merge、仍在 dev」原样保留。原因：REQ-20260929-002 的「不推送」被本单明确取消。已改，红灯 | 同上 |
| main / master 主干前进后仍可以从页面发布（循环 2 例，BUG-20260928-014 / BUG-20260929-003 / REQ-20261031-004） | 同上 → `test_build_publish__$_branch_主干前进后仍可以从页面发布` | SPEC-02 / SPEC-03 | 断言「发布不推送远端」；夹具没有远端 | 夹具加测试远端；断言改为「推送 `[主干, dev]` 各一次、不强制、都成功」；冻结基线、仍在 dev、HEAD 不变等原断言保留。已改，红灯 | 同上 |
| SC-BUILD-PUBLISH-07 冻结链主分支解析（BUG-20260929-003） | 同上 → `test_SC_BUILD_PUBLISH_07_冻结链主分支解析` | SPEC-02 / SPEC-03 | 夹具没有远端 | 夹具加测试远端；新增断言「推送 main、dev 各一次且不强制」；冻结 mainBranch=main 原断言保留。已改，红灯 | 同上 |
| SC-NPM-01 二次确认才提交到仓库（REQ-20261127-003） | `scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` → `testConfirmNpm` | SPEC-05 | 原断言「上传成功后置为已发布」；夹具没有远端 | 夹具加测试远端并提交 `package.json`；新增断言「上传前已推送 main、dev」「上传时版本已是已发布」；原断言（预检不上传、弹窗展示产物与仓库、恰好一次上传、上传确认过的归档、已发布落盘）保留。已改，红灯 | `node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` |
| SC-NPM-02 取消确认不提交（REQ-20261127-003） | 同上 → `testCancelNpm` | —（行为未变） | 夹具没有远端 | 只加远端夹具，断言不变；仍绿灯，不登记引用 | 同上 |
| SC-NPM-03 仓库拒绝后保持未发布 → 改名「仓库拒绝后保留已发布」（REQ-20261127-003） | 同上 → `testRejectNpm` | SPEC-05-1 | 断言「仓库拒绝后不得落盘已发布」 | 断言反转为「npm 被拒时版本应保持已发布」；失败原因改在发布页签断言（弹窗应关闭）；「恰好一次上传」保留。已改，红灯 | 同上 |
| SC-NPM-04 响应超时后查询已提交版本（REQ-20261127-003） | 同上 → `testReconcileNpm` | SPEC-05-2 / SPEC-05 | 顺序变化 | 新增断言「上传时版本已置为已发布」；查询一次、绑定精确版本与目标仓库、不重复上传、已发布落盘等原断言保留。已改，红灯 | 同上 |
| SC-NPM-05 查询失败时维持待核对 → 改名「查询失败时维持待核对且保留已发布」（REQ-20261127-003） | 同上 → `testQueryFailureNpm` | SPEC-05-2 | 断言「查询失败不得落盘已发布」 | 断言反转为「npm 结果不明时版本应保持已发布」；待核对提示与查询入口改在发布页签断言（弹窗应关闭）；「不重复提交」「实际查询一次」保留。已改，红灯 | 同上 |

**需要人工或 REQ-20261127-003 自己的流程同步的文档**（本轮没有改它的条目文档）：REQ-20261127-003 的 README 规格里「仓库确认发布成功后，看板版本才置为已发布」「检查或发布失败时保留未发布状态」要改成「置为已发布后上传 npm；npm 失败保留已发布」；它的 test-cases.md 里 SC-NPM-03 / SC-NPM-05 的名称要跟上表的新名字，失败断言的位置从弹窗改为发布页签。

**未受影响的既有用例（已逐条读过）**：SC-BUILD-PUBLISH-02 / 03 / 04 / 05 和「没有主干的项目在页面显示发布检查错误」不涉及推送或 npm，断言未动（SC-BUILD-PUBLISH-04 的夹具顺带配了远端，但它不点发布）。`build-workflows.test.mjs` 只引用发布文档流程，不经过确认后的动作。不涉及 REQ-20261124-004 改过的文件（requirements-policy、dispatch-*、batch-*、lite-board.mjs 等）。

**开发阶段补充（2026-12-01，只加环境夹具，断言未动）**：分析时 REQ-20261201-004 的用例文件（`scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`）还没进基线，开发时它已经在 dev 上。它的 11 个用例里 SC-VP-03 / 04 / 05 / 11 会点「确认发布」走完发布动作，而夹具没有远端——按本单规格第②步会因「没有 origin」失败，这 4 例在实现后转红。处理方式与分析阶段对 SC-BUILD-PUBLISH-01 / 06 / 07 的做法相同：在该文件的 `f_openPublish` 夹具里挂上同一个测试远端（`i_installPublishRemote(i_createPublishRemote())`），不改任何断言、预期或步骤。改后 11 例全部通过。这属于对另一条目（REQ-20261201-004）用例文件的夹具改动，请人工复核。

### 未覆盖范围

- 执行中弹窗的「进行中」状态：git 命令在测试里是同步钩子，无法冻结在推送途中，只验证了结束后的状态。
- SPEC-05-2「查到版本已在仓库时按成功处理」由 SC-NPM-04 覆盖；「再次查询查到版本已在仓库」没有单独用例（SC-NPM-04 已验证同一条对账路径）。
- 没有 dev 分支的项目：现有检查阶段就拦住，本单不改该路径。
- REQ-20261201-009（main 全量测试）实现后，SC-08 里让 `npm test` / `node --test` 失败的模拟方式要按它实际跑的命令核对一次。

## 具体用例

### SPEC-01 发布动作顺序。

#### SC-12 main 全量测试通过后继续发布（本轮 QA 新增）

- 对应规格：本条（跨规格用例，主分组见统计表）；正常流程
- 前置数据与操作：项目配置 test 脚本，npm test 通过 → 确认发布
- 预期：main 全量测试实际执行且一步显示成功（main-test=done，不是 skipped）；随后推送 main、dev 各一次，版本置为已发布
- 观测位置：npm 命令账本（test 参数的调用）、远端模拟器的推送账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单、发布主按钮
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testMainTestPassContinuesPublish`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testMainTestPassContinuesPublish"}
```

**SPEC-01 发布动作顺序。** 前置环境：版本计划已合并、文档已合并入 main，进入「发布」步。操作：点「发布」，检查通过后二次确认。预期结果：按下面的顺序一个接一个执行，前一步成功才做下一步：① main 全量测试（REQ-20261201-009）→ ② 推送 main → ③ 推送 dev → ④ 版本计划置为已发布 → ⑤ 发布到 npm（已配置的项目）。不并行、不跳步。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

### SPEC-02 推送 main。

**SPEC-02 推送 main。** 前置环境：main 全量测试已通过（项目没有 `test` 脚本时按 REQ-20261201-009 跳过）；项目配置了名为 `origin` 的远端。操作：系统执行推送。预期结果：把本地 main 推到 `origin`，不带强制参数；推送后远端 main 等于本地 main 的提交。远端 main 有本地没有的提交时推送被拒绝：这一步失败并显示远端给出的原因，不推 dev，版本保持未发布。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

#### SC-BUILD-PUBLISH-01 检查与明确确认分离（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：已合并版本、远端可访问 → 点「发布」→ 等检查 → 确认发布
- 预期：原有断言全部保留（进入步骤不创建运行、检查绑定版本、确认带 token、已发布落盘、卡片标签、无官网请求），另加：推送 main、dev 各一次且不强制
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_01_检查与明确确认分离`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_01_检查与明确确认分离"}
```

#### SC-BUILD-PUBLISH-06 发布零 git 工作区操作（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：在 dev 分支 → 检查 → 确认发布
- 预期：发布全程无 checkout / switch / pull / reset / revert / merge；main、dev 各一次普通推送、不强制、都成功；仍在 dev
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_06_发布零_git_工作区操作`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_06_发布零_git_工作区操作"}
```

#### SC-BUILD-PUBLISH-07 冻结链主分支解析（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：检查 → 确认发布
- 预期：发布运行冻结 mainBranch=main（原断言）；推送 main、dev 各一次且不强制
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_07_冻结链主分支解析`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_07_冻结链主分支解析"}
```

#### main / master 主干前进后仍可以从页面发布（循环 2 例，既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：冻结后主干前进一次提交 → 确认发布
- 预期：冻结基线含主干名与主干提交（原断言）；推送 `[主干, dev]` 各一次、不强制、都成功；仍在 dev、HEAD 不变
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_build_publish__$_branch_主干前进后仍可以从页面发布`（循环生成的 2 例，main / master 各一）
- 引用说明：这两例由 `for` 循环生成，用例名是模板字符串，核验器不认它为具名用例，所以不登记引用块。它们本轮已修订且为红灯（断言「推送 `[主干, dev]` 各一次、不强制、都成功」），执行命令见文末；本规格的登记引用是上面的 SC-BUILD-PUBLISH-01 / 06 / 07。

#### 异常流程

#### SC-02 远端 main 有新提交时拒绝推送并可重试

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：远端 main 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：版本未发布；只尝试推 main 不推 dev；失败原因含「fetch first」；push-main=failed、其后 pending；重试后推送记录为 main、main、dev，发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRemoteMainDivergedRejectsThenRetry`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRemoteMainDivergedRejectsThenRetry"}
```

### SPEC-02-1 没有 origin。

**SPEC-02-1 没有 origin。** 前置环境：项目没有 `origin` 远端。操作：同上。预期结果：这一步失败，原因里提到 `origin`；后面的动作都不执行。

#### 异常流程

#### SC-04 没有 origin 远端时发布失败并说明

- 对应规格：本条；异常流程
- 前置数据与操作：项目没有 origin → 确认发布
- 预期：版本未发布；没有任何推送成功；失败原因提到 origin
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testMissingOriginFails`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testMissingOriginFails"}
```

### SPEC-03 推送 dev。

**SPEC-03 推送 dev。** 前置环境：推送 main 已成功。操作：系统执行推送。预期结果：把本地 dev 推到 `origin`，不带强制参数；推送后远端 dev 等于本地 dev 的提交。第一次推送提交很多时不另作提示（默认）。远端 dev 有本地没有的提交时推送被拒绝：这一步失败并显示远端给出的原因，版本保持未发布。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

#### SC-BUILD-PUBLISH-01 检查与明确确认分离（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：同 SPEC-02
- 预期：推送 main、dev 各一次且不强制
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_01_检查与明确确认分离`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_01_检查与明确确认分离"}
```

#### SC-BUILD-PUBLISH-06 发布零 git 工作区操作（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：同 SPEC-02
- 预期：main、dev 各一次普通推送、不强制、都成功
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_06_发布零_git_工作区操作`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_06_发布零_git_工作区操作"}
```

#### SC-BUILD-PUBLISH-07 冻结链主分支解析（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：同 SPEC-02
- 预期：推送 main、dev 各一次且不强制
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_07_冻结链主分支解析`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_07_冻结链主分支解析"}
```

#### main / master 主干前进后仍可以从页面发布（循环 2 例，既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：同 SPEC-02
- 预期：推送 `[主干, dev]` 各一次、不强制、都成功
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_build_publish__$_branch_主干前进后仍可以从页面发布`（循环生成的 2 例，main / master 各一）
- 引用说明：这两例由 `for` 循环生成，用例名是模板字符串，核验器不认它为具名用例，所以不登记引用块。它们本轮已修订且为红灯（断言「推送 `[主干, dev]` 各一次、不强制、都成功」），执行命令见文末；本规格的登记引用是上面的 SC-BUILD-PUBLISH-01 / 06 / 07。

#### 异常流程

#### SC-03 推送 dev 失败后重试不重复推送 main

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：远端 dev 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：main 推成功后 dev 被拒，版本未发布，原因含「fetch first」；重试只再推 dev（记录 main、dev、dev），发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRetryDoesNotRepushSucceededMain`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRetryDoesNotRepushSucceededMain"}
```

### SPEC-04 推送成功才置为已发布。

**SPEC-04 推送成功才置为已发布。** 前置环境：main、dev 都已推到远端。操作：系统更新版本计划。预期结果：版本计划变为「已发布」，发布时间取这一步完成的时点；发布页左侧版本卡片显示「已发布」标签，发布主按钮显示「已发布」且不可再点。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

#### SC-BUILD-PUBLISH-01 检查与明确确认分离（既有用例，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：确认发布后
- 预期：版本记录标记已发布，releasedAt 与确认时点同刻（原断言）；推送 main、dev 各一次且不强制
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/build-publish.test.mjs` → `test_SC_BUILD_PUBLISH_01_检查与明确确认分离`

```code-ref-js
{"path":"scripts/tests/ui/build/build-publish.test.mjs","method":"test_SC_BUILD_PUBLISH_01_检查与明确确认分离"}
```

#### 异常流程

#### SC-02 远端 main 有新提交时拒绝推送并可重试

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：远端 main 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：版本未发布；只尝试推 main 不推 dev；失败原因含「fetch first」；push-main=failed、其后 pending；重试后推送记录为 main、main、dev，发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRemoteMainDivergedRejectsThenRetry`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRemoteMainDivergedRejectsThenRetry"}
```

#### SC-03 推送 dev 失败后重试不重复推送 main

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：远端 dev 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：main 推成功后 dev 被拒，版本未发布，原因含「fetch first」；重试只再推 dev（记录 main、dev、dev），发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRetryDoesNotRepushSucceededMain`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRetryDoesNotRepushSucceededMain"}
```

### SPEC-05 发布到 npm。

**SPEC-05 发布到 npm。** 前置环境：main、dev 都已推送成功，版本计划已置为已发布；项目的 `package.json` 配置了 `publishConfig.registry`。操作：系统沿用 REQ-20261127-003 的检查与上传。预期结果：把预检时打好的包上传到配置的 npm 仓库；成功时这一步显示成功，发布整体算成功。

#### 正常流程

#### SC-09 置为已发布后才上传 npm

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问、package.json 配置了 npm 仓库 → 点「发布」→ 检查通过后确认
- 预期：推送 main、dev 各一次且在 npm 之前完成；恰好一次 npm 上传，上传时版本记录已是「已发布」；步骤状态 main-test=skipped、push-main/push-dev/released/npm=done；主按钮「已发布」
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testNpmUploadHappensAfterReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testNpmUploadHappensAfterReleased"}
```

#### SC-NPM-01 二次确认才提交到仓库（REQ-20261127-003，本轮修订）

- 对应规格：本条（跨条目用例）；正常流程
- 前置数据与操作：已合并版本、配置了模拟 npm 仓库、远端可访问 → 检查 → 确认发布
- 预期：确认前零上传；弹窗展示打包产物与仓库；推送 main、dev 各一次；恰好一次上传且上传时版本已是已发布；上传的是检查过的归档；已发布落盘
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` → `testConfirmNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testConfirmNpm"}
```


### SPEC-05-1 npm 上传失败不回退已发布。

**SPEC-05-1 npm 上传失败不回退已发布。** 前置环境：npm 仓库明确拒绝上传（例如权限不足、版本已存在）。操作：观察发布页签；解决原因后点「重试」并再次确认。预期结果：版本保持「已发布」（推送已完成，不回退），主按钮显示「已发布」且不可再点；「发布到 npm」一行显示失败和仓库给出的原因；重试只重新上传 npm，不再推送 main、dev，不重复置为已发布；上传成功后这一步显示成功。

#### 异常流程

#### SC-10 npm 上传失败保留已发布且重试只发 npm

- 对应规格：本条；异常流程
- 前置数据与操作：配置了 npm；仓库第一次拒绝、第二次接受 → 确认发布；点「重试」再确认
- 预期：首次：版本保持已发布、main 与 dev 已推送、弹窗关闭、页签显示「仓库拒绝上传」、主按钮「已发布」、只有 npm 一步失败；重试后：上传共 2 次、推送仍只有 main、dev 各一次、npm=done
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testNpmRejectKeepsReleasedAndRetryOnlyNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testNpmRejectKeepsReleasedAndRetryOnlyNpm"}
```

#### SC-NPM-03 仓库拒绝后保留已发布（REQ-20261127-003，本轮修订）

- 对应规格：本条（跨条目用例）；异常流程
- 前置数据与操作：配置了 npm；仓库拒绝上传 → 确认发布
- 预期：上传恰好 1 次；弹窗关闭；发布页签显示「仓库拒绝上传」；版本保持已发布
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` → `testRejectNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testRejectNpm"}
```


### SPEC-05-2 npm 上传结果不明时先查仓库。

**SPEC-05-2 npm 上传结果不明时先查仓库。** 前置环境：上传命令超时或被中断，不知道仓库收没收到。操作：系统先向同一仓库查询同一版本。预期结果：查到版本已在仓库时这一步按成功处理；仓库明确说没有该版本时显示失败原因并允许按 SPEC-05-1 重试；查询本身失败时显示「结果待核对」，只提供「查询版本」入口、不重复上传，版本保持「已发布」；再次查询有了明确结果后，按前两种情况处理。

#### 异常流程

#### SC-11 npm 结果不明先查仓库再重试只发 npm

- 对应规格：本条；异常流程
- 前置数据与操作：上传超时；第一次查询失败、第二次查询确认仓库没有该版本 → 确认发布；点「查询版本」；点「重试」再确认
- 预期：待核对：弹窗关闭、页签显示「待核对」、上传仍 1 次、版本保持已发布；查询后出现「重试」入口且仍 1 次上传；重试后上传共 2 次、推送仍只有 main、dev、主按钮「已发布」
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testNpmUnknownResultQueriesRegistryThenRetryNpmOnly`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testNpmUnknownResultQueriesRegistryThenRetryNpmOnly"}
```

#### SC-NPM-04 响应超时后查询已提交版本（REQ-20261127-003，本轮修订）

- 对应规格：本条（跨条目用例）；异常流程
- 前置数据与操作：上传时仓库先收下版本再丢失响应 → 确认发布
- 预期：上传时版本已是已发布；向仓库查询恰好一次、绑定精确版本与目标仓库；不重复上传；已发布落盘；主按钮「已发布」
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` → `testReconcileNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testReconcileNpm"}
```

#### SC-NPM-05 查询失败时维持待核对且保留已发布（REQ-20261127-003，本轮修订）

- 对应规格：本条（跨条目用例）；异常流程
- 前置数据与操作：上传超时、随后查询仓库失败 → 确认发布
- 预期：弹窗关闭；发布页签显示「待核对」；保留查询入口；上传恰好 1 次、查询恰好 1 次；版本保持已发布
- 观测位置：远端模拟器的推送账本（环境边界）、`liteChildProcess.t_calls()` 命令账本、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布运行记录 `run.json`、npm 命令账本、发布页签
- 实际文件 / 方法：`scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` → `testQueryFailureNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testQueryFailureNpm"}
```


### SPEC-10 未配置 npm 时跳过。

**SPEC-10 未配置 npm 时跳过。** 前置环境：项目的 `package.json` 没有配置 `publishConfig.registry`。操作：系统走到第 ⑤ 步。预期结果：这一步显示「已跳过」，不执行任何 npm 命令，发布整体算成功。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

### SPEC-11 不构建、不更新官网。

**SPEC-11 不构建、不更新官网。** 前置环境：任意发布。操作：发布全过程。预期结果：不构建产品源码，不构建、不更新、不部署官网；没有任何官网构建类请求。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

### SPEC-09 main 全量测试失败则全部停止。

**SPEC-09 main 全量测试失败则全部停止。** 前置环境：项目配置了 `test` 脚本，main 上的测试会失败。操作：点「发布」并二次确认。预期结果：「main 全量测试」一步显示失败并列出失败用例，后面的推送、置为已发布、发 npm 都不执行，版本保持未发布。

#### 异常流程

#### SC-08 main 全量测试失败后不推送

- 对应规格：本条；异常流程
- 前置数据与操作：项目配置 test 脚本，npm test / node --test 一律失败 → 确认发布
- 预期：版本未发布；没有任何推送；原因含失败用例；main-test=failed，其后 pending，npm=skipped
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testMainTestFailureStopsPublish`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testMainTestFailureStopsPublish"}
```

### SPEC-06 每个动作分别反馈。

**SPEC-06 每个动作分别反馈。** 前置环境：发布动作开始后。操作：观察执行弹窗，或发布结束后回到发布页签。预期结果：五个动作各占一行，分别是「main 全量测试」「推送 main 到 origin」「推送 dev 到 origin」「版本计划置为已发布」「发布到 npm」，每行带一个状态：未开始 / 进行中 / 成功 / 失败 / 已跳过；失败的行后面写明原因。

#### 正常流程

#### SC-01 发布按顺序推送 main 和 dev 后才置为已发布

- 对应规格：本条；正常流程
- 前置数据与操作：已合并版本、远端 origin 可访问 → 点「发布」→ 检查通过后确认
- 预期：推送顺序 main→dev 各一次且不强制；远端 main/dev 等于本地提交；版本记录有发布确认；步骤状态 main-test=skipped、push-main/push-dev/released=done、npm=skipped；无官网构建类请求
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testPushOrderThenReleased`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testPushOrderThenReleased"}
```

#### 异常流程

#### SC-02 远端 main 有新提交时拒绝推送并可重试

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：远端 main 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：版本未发布；只尝试推 main 不推 dev；失败原因含「fetch first」；push-main=failed、其后 pending；重试后推送记录为 main、main、dev，发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRemoteMainDivergedRejectsThenRetry`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRemoteMainDivergedRejectsThenRetry"}
```

#### SC-10 npm 上传失败保留已发布且重试只发 npm

- 对应规格：本条（跨规格用例）；异常流程
- 前置数据与操作：npm 被拒 → 确认发布
- 预期：只有 npm 一步 failed，其余 done；页签显示失败原因
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testNpmRejectKeepsReleasedAndRetryOnlyNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testNpmRejectKeepsReleasedAndRetryOnlyNpm"}
```

#### SC-08 main 全量测试失败后不推送

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：项目配置 test 脚本，npm test / node --test 一律失败 → 确认发布
- 预期：版本未发布；没有任何推送；原因含失败用例；main-test=failed，其后 pending，npm=skipped
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testMainTestFailureStopsPublish`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testMainTestFailureStopsPublish"}
```

### SPEC-07 失败可重试，成功的不再做。

**SPEC-07 失败可重试，成功的不再做。** 前置环境：某个动作失败（例如推送 dev 被拒）。操作：解决原因后点发布页签的「重试」，重新检查并再次确认。预期结果：从失败的那一步继续，之前成功的动作不重做（例如推送 main 成功、推送 dev 失败时，重试只推 dev）；发布页签保留失败原因，直到重试开始。

#### 异常流程

#### SC-02 远端 main 有新提交时拒绝推送并可重试

- 对应规格：本条；异常流程
- 前置数据与操作：远端 main 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：版本未发布；只尝试推 main 不推 dev；失败原因含「fetch first」；push-main=failed、其后 pending；重试后推送记录为 main、main、dev，发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRemoteMainDivergedRejectsThenRetry`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRemoteMainDivergedRejectsThenRetry"}
```

#### SC-03 推送 dev 失败后重试不重复推送 main

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：远端 dev 有本地没有的提交 → 确认发布；解决后点「重试」再确认
- 预期：main 推成功后 dev 被拒，版本未发布，原因含「fetch first」；重试只再推 dev（记录 main、dev、dev），发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testRetryDoesNotRepushSucceededMain`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testRetryDoesNotRepushSucceededMain"}
```

#### SC-10 npm 上传失败保留已发布且重试只发 npm

- 对应规格：本条（跨规格用例）；异常流程
- 前置数据与操作：npm 失败后点「重试」再确认
- 预期：重试只再上传一次 npm，推送仍只有 main、dev
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testNpmRejectKeepsReleasedAndRetryOnlyNpm`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testNpmRejectKeepsReleasedAndRetryOnlyNpm"}
```

#### SC-11 npm 结果不明先查仓库再重试只发 npm

- 对应规格：本条（跨规格用例）；异常流程
- 前置数据与操作：npm 待核对 → 查询版本 → 重试再确认
- 预期：重试只再上传一次 npm，推送仍只有 main、dev
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testNpmUnknownResultQueriesRegistryThenRetryNpmOnly`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testNpmUnknownResultQueriesRegistryThenRetryNpmOnly"}
```

#### SC-07 结果不明且远端查不到时失败待核对

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：推送 main 超时且远端查询失败 → 确认发布；恢复后点「重试」
- 预期：版本未发布；不推 dev（记录 main）；原因含「待核对」；重试后记录 main、main、dev，发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testUnknownPushResultUnverifiableFails`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testUnknownPushResultUnverifiableFails"}
```

### SPEC-08 推送结果不明时先查远端。

#### SC-13 推送 dev 结果不明先查远端且不重复推送（本轮 QA 新增）

- 对应规格：本条；异常流程
- 前置数据与操作：推送 dev 超时但远端 dev 已是本地提交 → 确认发布
- 预期：至少查询一次远端；不重推 dev（推送记录 main、dev）；远端 dev 保持本地提交；发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testUnknownDevPushResultCheckedAgainstRemote`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testUnknownDevPushResultCheckedAgainstRemote"}
```

#### SC-14 推送 dev 结果不明且远端没有时重新推送（本轮 QA 新增）

- 对应规格：本条；异常流程
- 前置数据与操作：第一次推送 dev 超时且远端没有该提交 → 确认发布
- 预期：重推 dev 一次成功（推送记录 main、dev、dev）后再置为已发布；重推后远端 dev 等于本地提交
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testUnknownDevPushResultNotOnRemoteIsRetried`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testUnknownDevPushResultNotOnRemoteIsRetried"}
```

**SPEC-08 推送结果不明时先查远端。** 前置环境：推送命令超时或被中断，不知道远端收没收到。操作：系统先查询远端该分支的指向。预期结果：远端已经是本地提交时，这一步按成功处理并继续，不重复推送；远端不是本地提交时重新推送一次；远端查不到时这一步失败，原因写明「结果待核对」，版本保持未发布，不继续后面的动作。

#### 异常流程

#### SC-05 推送结果不明时先查远端且不重复推送

- 对应规格：本条；异常流程
- 前置数据与操作：推送 main 超时但远端已是本地提交 → 确认发布
- 预期：至少查询一次远端；不重推 main（记录 main、dev）；发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testUnknownPushResultIsCheckedAgainstRemote`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testUnknownPushResultIsCheckedAgainstRemote"}
```

#### SC-06 结果不明且远端没有时重新推送

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：推送 main 超时且远端没有该提交 → 确认发布
- 预期：重推 main 成功后再推 dev（记录 main、main、dev）；远端 main 等于本地提交；发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testUnknownPushResultNotOnRemoteIsRetried`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testUnknownPushResultNotOnRemoteIsRetried"}
```

#### SC-07 结果不明且远端查不到时失败待核对

- 对应规格：本条（跨规格用例，主分组见统计表）；异常流程
- 前置数据与操作：推送 main 超时且远端查询失败 → 确认发布；恢复后点「重试」
- 预期：版本未发布；不推 dev（记录 main）；原因含「待核对」；重试后记录 main、main、dev，发布完成
- 观测位置：远端模拟器的推送 / 查询账本（环境边界）、`runtime/builds/versions/<版本>/version.json` 的 `release`、发布页签 `[data-rel-ver]` 的步骤清单与失败提示、HTTP 请求账本
- 实际文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` → `testUnknownPushResultUnverifiableFails`

```code-ref-js
{"path":"scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs","method":"testUnknownPushResultUnverifiableFails"}
```

### 执行命令与预期结果

```
node --test scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs
node --test scripts/tests/ui/build/build-publish.test.mjs
node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs
npx eslint scripts/tests/lib/publish-remote.mjs scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs scripts/tests/ui/build/build-publish.test.mjs scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs --max-warnings 0
```

预期：实现前本单 11 例全红（`ERR_ASSERTION`），修订的既有 9 例红在推送 / npm 顺序 / npm 失败保留已发布的新断言上（SC-NPM-02 绿灯，夹具改动）；实现后全部转绿，且其余既有用例保持绿灯；lint 0 错误 0 警告。
