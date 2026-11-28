# 测试用例 — REQ-20261126-005 删除条目时没有同步删除对应的 worktree 目录

> TDD 流程：先在这里列出用例并跑红（本单新行为，红灯是预期状态），再实现代码跑绿。实现后的执行流水与结果归测试报告，这里记录用例与规格的映射、实际运行命令和当前红灯。

## 用例统计

本轮登记 **12 个待实现行为用例**（bin 分区 7 个、ui 分区 5 个），全部为真实入口的 Blackbox 断言红灯（`ERR_ASSERTION`），无占位、跳过或待办；另 1 例既有行为护栏随文件运行（SPEC-02，不计入新行为用例；开发阶段补登记 code-ref 供上报登记检查核对，用例本身未改动）。本轮新增 12 例，修改 0 例、删除 0 例。

| 规格维度 | 登记用例 | 数量 | 实际文件 |
| --- | --- | --- | --- |
| SPEC-01 删除成功时同步清理关联工作区（正常流程） | SC-01、SC-06、SC-07、SC-10 | 4 | `scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs`（SC-01/06/07）、`scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs`（SC-10） |
| SPEC-03 阻止删除并保留现场，处理后可重试（异常流程） | SC-02、SC-03、SC-04、SC-05、SC-11 | 5 | bin 文件（SC-02～05）、ui 文件（SC-11，关联 SPEC-04） |
| SPEC-04 看板删除入口的确认、阻止与进行中反馈（界面） | SC-12、SC-13、SC-14 | 3 | `scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs` |

SPEC-02（没有关联工作区与既有守卫的行为不变）没有红灯用例：它约束的是「行为保持不变」，由文件内的护栏用例「需求还有下属 Bug 时删除被拒且不动工作区」与既有用例看护（见下方影响表），不作为本单新行为登记。

### 测试入口与装配（atb/no-undeclared-entry-in-test）

- **bin 分区**（`scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs`）：helper 链 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）→ `agent.run/call/json` → litenvi-node `lite-child_process` + `lite-cmd-node` 真实执行 package.json bin 声明的 `scripts/atb.mjs`（`delete` / `refine next` / `refine release` / `status` / `show` 等子命令）。环境边界：`lite-fs` 内存卷（排除本仓库与 litenvi 包目录）、`t_installGit` 内存 Git、`t_installOs`；`t_mock`/`t_inject` 均在 `t.after` 中清理。工作区路径取自 `atb show --json` 的 `worktree` 字段（REQ-20261125-005 SPEC-01 既有行为），不写死目录约定。
- **ui 分区**（`scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs`）：helper 链 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`）→ 启动 uiTest.startup 约定的 `scripts/atb.mjs serve` → liteBrowser 经真实 loopback socket 导航首页 `http://127.0.0.1:{动态端口}/` → `i_lane` 进入「待接受」档位。工作区同样经 `i_createMockAgent` 走真实 `refine next` / `refine release` 创建与停放，页面只读不造状态；故障注入走 `environment.http.injectFault`（删除请求挂起闸门）与内存 Git。断言用 `node:assert`，页面事实先经 `expect.poll`（`f_eventually`，最多 3 秒）等到再断言，行为未实现时产生断言红灯而非等待超时。

### 用例影响与修订依据

先读了既有删除用例的实际输入与断言再下结论：`requirements-edit.test.mjs` 的 SC-REQ-EDIT-08、`requirements-lifecycle.test.mjs` 的 SC-REQ-LIFE-04 删除的都是**没有工作区记录**的条目（看板内新建即删），本单只改「有工作区记录」时的行为，这些用例的输入、预期与副作用均不受影响，不修改。既有 CLI 删除行为（仅待接受、下属 Bug 守卫、留痕提交）在本文件中以护栏用例看护，不登记红灯。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 干净工作区随条目一并清理 | bin 文件 / `testDeleteCleansCleanWorktree` | 新增 SPEC-01 | 输入：待接受条目带干净工作区；预期增加目录/分支/记录清理与输出说明 | 新增：核心正常流程 | `node --test scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs` |
| SC-02 未提交改动阻止删除并可重试 | bin 文件 / `testUncommittedChangesBlockDelete` | 新增 SPEC-03 BLOCK-DIRTY | 输入：工作区有已跟踪改动 + 未跟踪文件；预期整场保留、可重试 | 新增：异常流程 | 同上 |
| SC-03 未合入独有提交阻止删除 | bin 文件 / `testUniqueCommitsBlockDelete` | 新增 SPEC-03 BLOCK-UNIQUE | 输入：停放的分析产出（书签分支有独有提交）；预期指出分支、保留现场 | 新增：异常流程 | 同上 |
| SC-04 Git 拒绝清理阻止删除 | bin 文件 / `testGitRefusalBlocksDelete` | 新增 SPEC-03 BLOCK-GIT | 输入：注入 `git worktree` 失败；预期带回 Git 错误、现场原样 | 新增：异常流程（环境边界注入） | 同上 |
| SC-05 目录无效阻止删除 | bin 文件 / `testInvalidWorktreeDirBlocksDelete` | 新增 SPEC-03 BLOCK-INVALID | 输入：目录失去 `.git` 指针；预期提示无效、清走后重试连带清残留 | 新增：异常流程 | 同上 |
| SC-06 清理待处理遗留随删 | bin 文件 / `testCleanupPendingLeftoverRemovedWithItem` | 新增 SPEC-01（遗留记录） | 输入：合回后记录停清理待处理、退回待接受；预期删残留引用与记录、合回提交不变 | 新增：正常流程变体 | 同上 |
| SC-07 Bug 条目同口径 | bin 文件 / `testBugDeleteCleansWorktree` | 新增 SPEC-01（Bug 同口径） | 输入：独立 Bug 带工作区；预期同 SC-01 | 新增：类型覆盖 | 同上 |
| SC-10 看板删除成功清理 | ui 文件 / `testCardDeleteCleansWorktree` | 新增 SPEC-01 + SPEC-04 成功提示 | 输入：卡片删除并确认；预期工作区事实清理 + toast 文案 | 新增：页面入口 | `node --test scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs` |
| SC-11 页面阻止对话框与重试 | ui 文件 / `testBlockedDeleteShowsReasonAndPath` | 新增 SPEC-03（关联 SPEC-04） | 输入：详情删除被阻止；预期 409 + 原因/路径/复制/重试 | 新增：页面异常反馈 | 同上 |
| SC-12 英文文案 | ui 文件 / `testEnglishTexts` | 新增 SPEC-04 双语 | 输入：切英文后确认框/阻止框/成功提示；预期全英文 | 新增：i18n（BUG-20260912-001） | 同上 |
| SC-13 删除进行中防重复 | ui 文件 / `testDeleteInFlightBlocksDuplicate` | 新增 SPEC-04 进行中 | 输入：挂起删除请求后重复点击；预期单一请求 + 忙态标注 | 新增：防重复（竞态分支） | 同上 |
| SC-14 确认框条件提示 | ui 文件 / `testConfirmHintOnlyWithWorktree` | 新增 SPEC-04 确认框 | 输入：有/无工作区两条目分别删除；预期提示行按有无工作区出现 | 新增：确认框契约 | 同上 |
| （不登记）护栏：下属 Bug 守卫先于清理 | bin 文件 / `testChildBugGuardKeepsWorktree` | SPEC-02 既有行为 | 守卫拒绝时工作区原样 | 保留为护栏，当前绿灯 | 随 bin 命令运行 |
| （不修改）SC-REQ-EDIT-08 删除取消与确认 | `scripts/tests/ui/requirements/requirements-edit.test.mjs` | SPEC-02 无工作区行为不变 | 输入无工作区条目，预期不变 | 保留：核查后确认不受影响 | 既有命令 |
| （不修改）SC-REQ-LIFE-04 独立 Bug 删除 | `scripts/tests/ui/requirements/requirements-lifecycle.test.mjs` | SPEC-02 无工作区行为不变 | 同上 | 保留：核查后确认不受影响 | 既有命令 |

### 当前红灯（分析阶段实测，2026-11-27）

- bin 文件：`# pass 1 / # fail 7`——SC-01～SC-07 全部 `failureType: testCodeFailure`、`code: ERR_ASSERTION`；护栏用例通过。首处红灯例如 SC-01：`工作区目录应随条目一并删除：true !== false`（现状删除成功但不清理工作区）、SC-02：`工作区有未提交改动时删除应被阻止` 处失败（现状不阻止）。
- ui 文件：`# pass 0 / # fail 5`——SC-10～SC-14 全部 `ERR_ASSERTION`。首处红灯例如 SC-10 的成功提示缺「已清理关联工作区」、SC-14 的确认框无 `[data-confirm-worktree]` 行。
- lint：`npx eslint scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs --max-warnings 0` 退出码 0。

### 未覆盖范围

- 四种阻止原因中，页面级对话框断言只覆盖 BLOCK-DIRTY（SC-11）；BLOCK-UNIQUE / BLOCK-GIT / BLOCK-INVALID 的网页端反馈走同一渲染路径，原因判定已由 CLI 用例（SC-03～05）验证，未在页面上逐种重复断言。
- 删除留痕提交被 Git 拒绝（`i_commitItemDeletion` failed 分支）沿用既有反馈口径，本单不改其行为，未新增用例。
- 本单无定时、取消与超时新契约（清理为同步 Git 操作）；服务端并发删除竞态未单独造例，页面侧重复提交已由 SC-13 看护。

## 具体用例

### SPEC-01 删除成功时同步清理关联工作区

#### 正常流程

##### SC-01 干净工作区随条目一并清理（CLI）

前置：内存卷项目声明 litenvi 依赖；已接受需求经真实 `refine next` 领取（创建工作区）→ `refine release` 释放（工作区干净，书签指向 dev 顶点）→ 人工驳回回待接受。基线核对：条目待接受、工作区目录/工作分支/书签分支/记录都在。

操作：从终端执行 `atb delete <ID>`。预期：退出 0；工作区目录、工作分支 `atb/<ID>`、书签分支 `atb/parked/<ID>`、`runtime/workspaces/<ID>.json` 全部消失；条目目录与状态文件删除（原有行为）；输出含「已清理」工作区字样与工作区路径；dev 恰好只新增一条 `doc: 删除待接受条目 <ID>` 提交。独立观测：文件系统存在性、`rev-parse --verify --quiet` 引用退出码、`git log` 提交序列，均不读删除命令自己的返回值下结论。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testDeleteCleansCleanWorktree"}
```

##### SC-06 清理待处理的遗留记录随条目删除一并清掉（CLI）

前置：已计划条目认领后在工作区写实现，上报时注入 `update-ref` 失败使分支引用删除被拒——代码已合回 dev、工作区目录已删、记录停在清理待处理、工作分支残留；人工依次退回待接受。

操作：`atb delete <ID>`。预期：退出 0；残留工作分支与记录清掉；条目目录与状态文件删除；dev 上合回提交原样保留、恰好只新增删除留痕这一条。独立观测：引用存在性、记录文件、`git log` 全量哈希序列前后对照。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testCleanupPendingLeftoverRemovedWithItem"}
```

##### SC-07 Bug 条目删除时一并清理关联工作区（CLI）

前置：独立 Bug 走与 SC-01 相同的领取—停放—驳回流程。

操作：`atb delete <BUG-ID>`。预期：同 SC-01——退出 0；工作区目录、两条分支、记录、条目目录与状态文件全清；输出说明已清理工作区；dev 只新增一条删除留痕。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testBugDeleteCleansWorktree"}
```

##### SC-10 看板卡片删除后条目与关联工作区一并删除（页面）

前置：与 SC-01 相同的待接受带工作区条目，页面在「待接受」档位。

操作：点卡片垃圾桶「删除」→ 确认框点「删除」。预期：卡片消失；工作区目录、记录、工作分支、书签分支、条目目录、状态文件全部不存在（独立文件系统与 Git 观测）；dev 新增删除留痕提交；toast 含「已删除 <ID>」与「已清理关联工作区」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs","method":"testCardDeleteCleansWorktree"}
```

### SPEC-03 阻止删除并保留现场，处理后可重试

#### 异常流程

##### SC-02 工作区有未提交改动时阻止删除，人工丢弃改动后可重试（CLI）

前置：同 SC-01，但释放运行时注入停放提交被拒，工作区里留有一处已跟踪文档修改和一个未跟踪草稿文件；基线快照：条目文档、状态文件、工作区全部文件树、记录字段、dev 顶点。

操作：`atb delete <ID>`（第一次）→ 人工还原文档、删掉草稿 → 再次 `atb delete <ID>`。预期：第一次非零退出，输出说明未提交改动、给出工作区路径与「已保留、可重试」指引；条目文档、状态、工作区文件树、记录（路径/分支/状态字段）、dev 全部不变，无删除留痕提交。处理后重试退出 0，条目与工作区一并清理（含工作分支）。独立观测：文件树逐字节 deepEqual、状态文件原文对照、`rev-parse HEAD` 不变、`git log` 无删除提交。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testUncommittedChangesBlockDelete"}
```

##### SC-03 工作区有未合入目标分支的独有提交时阻止删除（CLI）

前置：同 SC-01 流程，但领取后在工作区写用例、补文档并交无红灯回执（改动被停放提交到工作分支与书签分支），驳回回待接受；书签分支指向不在 dev 上的提交。

操作：`atb delete <ID>`（第一次）→ 人工 `git reset --hard dev` + 删除书签分支 → 再次删除。预期：第一次非零退出，输出说明独有提交、指出书签分支名、给出路径与重试指引；工作区干净但文件原样（分析产出在）、条目/状态/记录/两条分支指向/dev 全部不变、无留痕提交。处理后重试成功并全清。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testUniqueCommitsBlockDelete"}
```

##### SC-04 Git 拒绝清理工作区时阻止删除，故障排除后可重试（CLI）

前置：同 SC-01 的干净带工作区条目；通过 `mgr.command('git').t_inject` 让 `worktree` 子命令整体失败（环境边界注入，结束撤销）。

操作：注入生效时 `atb delete <ID>` → 撤销注入后再次删除。预期：第一次非零退出，输出带回 Git 错误信息原文（`worktree remove denied`）与工作区路径、重试指引；条目、状态、工作区文件树、记录、工作分支、dev 全部不变。重试退出 0 并全清。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testGitRefusalBlocksDelete"}
```

##### SC-05 工作区目录无效时阻止删除，人工清走目录后可重试（CLI）

前置：同 SC-01；手工删掉工作区的 `.git` 指针文件并留一个别的文件（目录还在但不再是工作区）。

操作：`atb delete <ID>`（第一次）→ 人工删除整个目录 → 再次删除。预期：第一次非零退出，提示「工作区目录无效」并给出路径；条目、状态、残留文件与记录不变。目录清走后重试成功：遗留的工作分支、书签分支与记录一并清掉，条目删除。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testInvalidWorktreeDirBlocksDelete"}
```

##### SC-11 工作区有未提交改动时删除被阻止：对话框、复制路径与原入口重试（页面，关联 SPEC-04）

前置：同 SC-01，工作区里留一个未提交草稿；打开详情抽屉。

操作：点详情「删除」并确认 → 读「无法删除」对话框 → 点「复制工作区路径」→ 点「关闭」→ 人工删掉草稿 → 再点详情「删除」并确认。预期：出现 `data-delete-blocked` 对话框，标题「无法删除 <ID>」，原因区（`data-block-reason`）提到未提交改动，路径区（`data-block-path`）等于工作区完整路径，指引说明已保留、可重新删除；服务端对 `DELETE /api/item/<ID>` 回应 409 且 JSON 带 `blocked.reason: 'uncommitted-changes'` 与 `blocked.path`（请求账本独立观测）；条目状态、条目目录、草稿、记录都还在，卡片与详情保持，「删除中」标注消失、入口恢复；复制后剪贴板内容为完整路径（剪贴板账本观测）；关闭后原入口仍可用；重试成功后卡片消失、详情关闭、工作区目录与记录删除。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs","method":"testBlockedDeleteShowsReasonAndPath"}
```

### SPEC-04 看板删除入口的确认、阻止与进行中反馈

#### 正常流程

##### SC-14 确认框只在带工作区时提示会一并清理并给出路径（页面）

前置：两条待接受条目，甲没有工作区、乙有。

操作：甲点卡片「删除」读确认框后点「取消」；乙点卡片「删除」读确认框。预期：甲的确认框没有 `[data-confirm-worktree]` 行；乙的确认框有该行，说明会一并清理工作区并给出乙的工作区路径。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs","method":"testConfirmHintOnlyWithWorktree"}
```

#### 异常流程

##### SC-12 英文界面显示对应的英文文案（页面）

前置：同 SC-11 的带草稿条目；点顶栏切到英文界面。

操作：打开详情点「删除」读确认框 → 确认删除 → 读阻止对话框 → 关闭 → 丢弃草稿 → 再次删除。预期：确认框的工作区说明（`data-confirm-worktree`）为英文（含 `separate workspace` 字样）且带路径；阻止对话框标题 `Cannot delete <ID>`、原因含 `uncommitted changes`、路径照常、指引含 `are all kept`、按钮 `Copy workspace path` / `Close`；重试成功的 toast 含 `separate workspace removed`；工作区目录删除。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs","method":"testEnglishTexts"}
```

##### SC-13 删除进行中不重复提交（页面）

前置：同 SC-01 的待接受带工作区条目；`environment.http.injectFault` 把删除请求挂起（闸门 Promise）。

操作：点卡片「删除」并确认（请求在途）→ 观察卡片与入口 → 放行闸门。预期：请求在途时卡片出现 `[data-delete-busy="<ID>"]`「删除中」标注、删除入口禁用、工作区目录还在（未提前清理）；放行后删除完成；全程对 `DELETE /api/item/<ID>` 恰好一次请求（请求账本观测）；放行后工作区目录与记录删除。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs","method":"testDeleteInFlightBlocksDuplicate"}
```

### SPEC-02 护栏（既有行为，不计入新行为用例）

#### 护栏 需求还有下属 Bug 时删除被拒且不动工作区

既有删除守卫先于工作区清理：带下属 Bug 的需求（另有干净工作区）执行 `atb delete`，预期非零退出、说明下属 Bug；条目目录、状态、工作区目录、工作分支与记录原样，dev 不变。该行为是 REQ-20261008-001 引入、REQ-20260908-003 既有约束的延续，本单要求它不被新逻辑破坏，当前绿灯，不属新行为红灯用例。

文件：`scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs` · 方法：`testChildBugGuardKeepsWorktree`

开发阶段补登记引用块（不改用例本身）：条目认领时未留存开发开始测试基线，上报的用例登记检查无法把这条护栏与分析期有意不登记的用例区分开，按仓库「补登记后重新上报」口径把文件与方法登记如下，用例数量统计不变（护栏不计入 12 个新行为用例）。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs","method":"testChildBugGuardKeepsWorktree"}
```
