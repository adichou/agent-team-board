# 测试用例 — BUG-20261202-017

## 用例统计

- 总数：2，都是真实行为用例（经真实看板服务与生产定时任务变异阶段驱动），没有占位用例。两例都在同一文件 scripts/tests/ui/tasks/cron-mutation-case-scope-bug-20261202-017.test.mjs，测试回调具名。
- 各预期行为分布：EXPECT-01 × 1（SC-B017-01）、EXPECT-02 × 1（SC-B017-02）。EXPECT-03 是回归保持性预期，由既有用例承担，不重复登记。
- 当前结果（2026-12-03 再次分析，在条目停放工作区实测）：两例全绿；lint 0 错误 0 警告。本单因此不再登记红灯用例——行为已被实现满足，不是为了通过而放宽断言，详见下方「用例影响与变更说明」。

| 预期行为 | 用例编号 | 数量 | 实际文件/方法 | 2026-12-03 实测 |
| --- | --- | --- | --- | --- |
| EXPECT-01 注释/装配级变更不得拖存量用例进核验 | SC-B017-01 | 1 | cron-mutation-case-scope-bug-20261202-017.test.mjs / testCommentOnlyLegacyFileNotFlagged | 通过（dev 上同批条目的实现已满足） |
| EXPECT-02 跑绿提单的用例名与引入来源指向真正核验的用例 | SC-B017-02 | 1 | cron-mutation-case-scope-bug-20261202-017.test.mjs / testMutationBugSourceIsCaseOwner | 通过（依赖停放工作区里的归属修复，待开发合回） |

### 用例影响与变更说明

**本单两例的修订（2026-12-03，交回分析后）**。预期行为 EXPECT-01、EXPECT-02 没有变，改的是用例的等待时机和断言取值：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-B017-01 只改注释的存量用例文件不得判稳定跑绿提单 | cron-mutation-case-scope-bug-20261202-017.test.mjs / testCommentOnlyLegacyFileNotFlagged | EXPECT-01 | 前置断言 mutation.status 的取值由 `done` 改为 `skipped`；「不得判稳定跑绿」由一条否定断言拆成 non-case、runs=0、cases 空、bugId 空、无新 Bug 目录、run.bugIds 空六条 | 修改。原因一：原辅助函数 `f_run` 只等账本出现一条记录，读到的是 status=running 的中途账本，mutation 块还没写，两例都在第一条前置断言上以 `undefined` 失败——这是测试装配缺陷，不是缺陷证据。原因二：按 EXPECT-01 与仓库既有口径（REQ-20261127-001 的 SC-MUT-02、BUG-20261202-009 的 EXPECT-01），没有核验对象时变异阶段记 `skipped`，原断言 `done` 与本单自己的规格冲突 | `node --test scripts/tests/ui/tasks/cron-mutation-case-scope-bug-20261202-017.test.mjs` |
| SC-B017-02 稳定跑绿提单的引入来源是带来用例的条目 | cron-mutation-case-scope-bug-20261202-017.test.mjs / testMutationBugSourceIsCaseOwner | EXPECT-02 | 新增两条守住既有口径的前置断言：mutation.status=done、run.status=failed；原三条断言（stable-green、cases[0]=新增用例、引入来源=REQ-20261101-004）不变 | 修改。原因一同上（等待终态）。原因二：补上「真无效用例仍判失败」，防止修归属时把该报的也放掉 | 同上 |

**既有用例：无修订、无删除**。核查范围与结论：

- scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs（SC-01..04，REQ-20261110-001 登记、REQ-20261126-006 改写）：本单确认这些用例有效，预期不变。本轮未重跑，其在 dev 上的通过状态以各自条目的测试报告为准。
- scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs（SC-MUT-01..06 及同文件 SC-FP-01/02、SC-TP-01、SC-SH-01，共 10 例）：与本单预期互补——它们守住「真无效用例必须被发现」，本单守住「无关存量用例不得被误伤」「提单来源要写对」。停放工作区的归属修复改动了这些用例共同经过的提单归因代码，因此本轮实跑回归：10 例全部通过（`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`，约 284 秒，其中 SC-FP-02 一例约 221 秒）。

不登记进本单用例的范围（如实说明）：

- EXPECT-03 是回归保持性预期，不是本单新行为，由上述既有用例承担。
- 「同一天多个条目改过同一条用例时引入来源都写上」这一句（REQ-20261127-001 口径原文）本单没有专门用例，记为未覆盖。
- 护栏类断言（如「内存仓库应真实推进 dev 引用」）保留在用例体内作前置校验，不单独登记。

执行命令（均限定范围、可直接执行，在条目工作区根目录执行）：

- 本单用例：`node --test scripts/tests/ui/tasks/cron-mutation-case-scope-bug-20261202-017.test.mjs`
- 关联回归：`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`
- lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-case-scope-bug-20261202-017.test.mjs`（2026-12-03 实测 0 错误 0 警告）

入口与装配说明（UI 分区）：i_openBoard 经 `scripts/atb.mjs serve` 启动真实生产服务并导航到项目首页；helper 链为 lite-board 的 i_openBoard / i_boardData / i_item；定时任务经 POST /api/cron-tasks 创建并随真实 cron 到期循环触发；内存 Git（litenvi lite-cmd-git）的 reflog 更新时间与 cron 模块的时钟同源（lite-timer 的 Date 遮蔽注入 scripts/lib/cron-tasks.mjs）；外部 `npm test` 与 `node --test` 只在命令边界提供原始 TAP。没有替换候选选择、判绿、提单逻辑本身。

## 具体用例

### EXPECT-01 注释/装配级变更不得拖存量用例进核验

#### 正常流程

##### SC-B017-01 只改注释的存量用例文件不得判稳定跑绿提单

- 对应预期行为：EXPECT-01。
- 前置数据：存量用例文件在窗口开始前提交到 dev（两个用例，基线上全绿）；窗口内提交只改首行注释后经特性分支快进合入；全量 npm 与变异 node --test 在命令边界都返回通过 TAP（存量用例在基线通过是正确事实）。
- 真实入口操作：POST /api/cron-tasks 创建东八区任务 → 推进虚拟时钟至到期 → 生产 cron 循环执行全量与变异阶段（真实 f_runMutationPhase 全程）→ 等运行进入终态。
- 明确预期：run.status 为 ok；变异基线是窗口前最后的 dev 提交；mutation.status 为 skipped；该文件条目 status=non-case、runs=0、cases 为空、bugId 为空；data/bugs 不新增 Bug 目录；run.bugIds 为空。
- 独立观测：读 runs.json 的 mutation 块与 status 字段、listDir(data/bugs)——不依赖被测逻辑自己的返回。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-case-scope-bug-20261202-017.test.mjs，测试回调 testCommentOnlyLegacyFileNotFlagged。
- 实测记录：
  - 2026-12-02 首次分析（修复前）：红灯，该文件被判 stable-green（true !== false），来自被核验的缺陷本身。
  - 2026-12-03 开发交回时的现象：红灯，但失败点是 mutation 块为空——用例读到了 running 中途账本，属装配缺陷。
  - 2026-12-03 修订后：通过。dev 上同批条目已实现用例级比对，注释级变更的文件记 non-case、阶段记 skipped。

### EXPECT-02 跑绿提单的用例名与引入来源指向真正核验的用例

#### 正常流程（窗口新增用例确属无效时的提单口径）

##### SC-B017-02 稳定跑绿提单的引入来源是带来用例的条目

- 对应预期行为：EXPECT-02。
- 前置数据：存量文件窗口前提交；窗口提交把新增用例插到文件最前、主题带 REQ-20261101-004；变异 TAP 使新增用例排首行且三轮全绿（该用例在基线上即通过，确属无效用例）。
- 真实入口操作：同 SC-B017-01（真实 cron 到期触发全量与变异，等运行进入终态）。
- 明确预期：mutation.status 为 done；run.status 为 failed（真无效用例仍判失败）；该文件如实记 stable-green 且 cases[0] 是新增用例「SC-ORDER-03 新增用例的位置由更新时间决定」；自动登记一个 Bug，README 含该用例名与「引入来源：REQ-20261101-004」（带来用例的条目），不得按文件名命中旧条目 REQ-20261101-003。
- 独立观测：读自动登记 Bug 的 README（用例名行与引入来源行）、data/bugs 目录清单与 mutation.results。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-case-scope-bug-20261202-017.test.mjs，测试回调 testMutationBugSourceIsCaseOwner。
- 实测记录：
  - 2026-12-02 首次分析（修复前）：红灯，引入来源按文件名命中 REQ-20261101-003；其余前置断言（stable-green、cases[0]=新增用例、Bug 已建）均通过，红灯来自被核验的缺陷本身。
  - 2026-12-03 开发交回时的现象：红灯，失败点是 mutation 块为空（同 SC-B017-01 的装配缺陷）。
  - 2026-12-03 修订后：通过。通过的前提是停放工作区里 scripts/lib/cron-tasks.mjs 第 5 步的归属优先级修复（窗口提交主题单号优先于文件名单号）；该实现尚未合回 dev，由开发核对后合回。

**2026-12-03 复工重建轮（run-20261203-090943-f775）**：上轮开发认领时快照先于 dev 同步（合并被误入库的 tmp-debug 调试文件挡下未完成），上报被用例保护按快照旧版内容误拦。本轮复工重建工作区基线：合并 dev（cron-tasks.mjs 冲突按 dev 版解决——归属优先级已由 dev 上 010/014/025 实现覆盖并演进为按用例逐条判定 caseVerdicts，无新增业务改动），删除误入库的 tmp-debug 调试文件；本单用例 cron-mutation-case-scope 2/2 实测绿。无新增登记引用。
