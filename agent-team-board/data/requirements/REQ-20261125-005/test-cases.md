# 测试用例 — REQ-20261125-005 开发中的条目改用独立 worktree：合回 dev 后才体现在看板目录；无法收口时停放现场，怀疑用例有误时退回本单重新分析

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格与验收条件见同目录 README.md，方案见 design.md，界面以 README「界面设计」和 `ui-demo.html` 为准。

## 用例统计

**一句话结论（2026-11-26，续跑 run-20261126-004723-a6ea）**：本单新增 42 个行为红灯用例，已全部写成可执行测试，逐例实测都是断言红灯（`ERR_ASSERTION`）；24 个受影响的既有用例已按人工答复修订完（16 例改成工作区口径后现在是红灯，8 例淘汰并由新用例承接）；本轮动过的 9 个测试文件 ESLint 都是 0 错误 0 警告。

### 数量一览

| 类别 | 数量 | 当前状态 |
| --- | --- | --- |
| 新增的红灯用例（本单新行为，登记在下文「具体用例」） | 42 | 42 红，全部是 `ERR_ASSERTION` |
| 修订的既有用例 · 甲类（改成工作区口径，断言不变） | 16 | 16 红：其中 8 例因本单未实现而红，另 8 例同时依赖尚未开发的 REQ-20261125-004 |
| 淘汰的既有用例 · 乙类（规格已取消） | 8 | 已删除，验证点由本单的新用例承接 |
| 护栏（不受影响，不登记） | 见「核查后不受影响的关联用例」 | 本轮跑过的 100 例全绿（修订文件里的 15 例 + 护栏清单 12 个文件的 85 例） |

新增用例没有占位、跳过或待办；护栏用例不登记。甲类、乙类的逐例清单见「用例影响与变更说明」。

### 规格分布

| 规格维度 | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 工作区的创建与复用 | SC-01 / SC-02 / SC-03 / SC-04 | 4 |
| SPEC-02 在工作区里开发 | SC-05 | 1 |
| SPEC-03 正常收口与 SPEC-05 合回失败 | SC-06 / SC-07 / SC-08 / SC-09 / SC-10 / SC-11 / SC-12 / SC-13 / SC-14 | 9 |
| SPEC-04 停放 | SC-15 / SC-16 / SC-17 / SC-18 | 4 |
| SPEC-06 交回分析 | SC-19 / SC-20 / SC-21 / SC-22 / SC-23 | 5 |
| SPEC-07 同步 dev | 由 SC-09（上报时自动同步）、SC-11（上报时同步冲突）、SC-17（再次认领时同步）承载 | 0 |
| SPEC-08 守卫钩子 | SC-25 / SC-26 / SC-27 / SC-28 / SC-29 | 5 |
| SPEC-09 详情页切换 | SC-30 / SC-31 / SC-32 / SC-33 / SC-34 / SC-35 / SC-36 / SC-39 | 8 |
| SPEC-10 卡片标注与基本信息 | SC-37 / SC-38 | 2 |
| SPEC-11 运行记录与待人工确认 | SC-40 / SC-41 / SC-42 | 3 |
| SPEC-05 合回失败的处理 | 由 SC-12 / SC-13 / SC-14（命令行）和 SC-42（界面）承载 | 0 |
| SPEC-12 驳回后重建 | SC-24 | 1 |
| SPEC-13 适用范围 | 由 SC-03（非 git）、SC-05、SC-16 承载；上线时的存量见「尚未覆盖的范围」 | 0 |

跨组用例按主验证的规格分组、统计只计一次。

### 涉及的测试文件

| 分区 | 文件 | 用例 | 清单入口 |
| --- | --- | --- | --- |
| bin | `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` | SC-01 至 SC-24 | `package.json` 的 bin 声明（`scripts/atb.mjs`）：经 `i_createMockAgent` 以虚拟 node 子进程执行 `node scripts/atb.mjs …` |
| bin | `scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` | SC-25 至 SC-29 | `hooks/hooks.json` 声明的命令文件 `scripts/state-guard.mjs`：按声明经虚拟 node 子进程调起它的副本 |
| ui | `scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` | SC-30 至 SC-39 | `i_openBoard` 启动 `node scripts/atb.mjs serve`（`uiTest.startup`），浏览器进入首页 `http://127.0.0.1:<端口>/?project=/mock/project` |
| ui | `scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` | SC-40 至 SC-42 | 同上，带 `view=runs` 进入任务页 |

**装配与入口声明**

- **命令行用例（bin，SC-01 至 SC-24）**：lite-fs 内存卷里的一个独立项目 + 虚拟 node 子进程 + 内存 Git（`lite-cmd-git.mjs` 的 `t_install()`，含 worktree）。被测项目用一份**不含 litenvi-node 的最小清单**——本单验证的是与依赖无关的 Git 工作区流程，不把「用例登记检查」等 litenvi 专属门槛混进来（那部分归 REQ-20261125-004）。helper 链：`i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）驱动真实 CLI，`i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`）观测 Git。
- **守卫用例（bin，SC-25 至 SC-29）**：守卫以自身位置解析「插件根」，又要经原生模块加载器加载，所以世界放在**真盘临时目录**里并列入文件门面的排除清单（套件结束整目录清理）：看板目录就是插件根，守卫副本从仓库的 `scripts/state-guard.mjs` 原样复制（连同它相对导入的文件）。工作区由真实 CLI 的 `claim` 创建——不让用例写死「守卫怎么识别工作区」。守卫按 `hooks/hooks.json` 的声明调起：stdin 喂宿主协议 JSON，退出码 2 即拦截。
- **界面用例（ui，SC-30 至 SC-42）**：`i_openBoard` / `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`）启动真实服务并导航首页；任务页用 `i_openDevelop` / `i_openPane`（`scripts/tests/lib/batch-util.mjs`）；条目用 `i_boardData` / `i_item` 播种；认领、上报、回执都经 `i_createMockAgent` 走真实 CLI，页面只读不造状态。需要观察自动刷新或要避免真实轮询抢先改变现场的用例挂起页面周期定时（`timerMock`），用 `i_tickIntervals()` 手动推进。
- **工作区路径一律从产品接口取**（`atb show --json` 的 `worktree.path`，批量流程取 `atb batch next` 的返回）。用例不写死工作区放在哪个上级目录，只断言「在看板目录之外、目录名是条目编号」。
- **环境边界**：文件、子进程、Git、HTTP 都经 litenvi-node 门面控制；故障只在命令或请求边界注入（`mgr.command('git').t_inject(...)`、`f.environment.http.injectFault(...)`），用例结束逐例撤销。不替换任何业务函数，不预置收口结果。
- **页面定位约定**：README「界面设计」末尾列出的 `data-wt-switch`、`data-wt-notice`、`data-doc-state`、`data-retry`、`data-wt-flag`、`data-wt-path`、`data-copy-wt`、`data-wt-run`；确认卡与面板沿用现有的 `data-confirm-card`、`data-confirm-panel`、`#confirmVerifyBtn`、`#confirmKeepBtn`、`#confirmContinueBtn`。

依赖：复用项目已声明的 litenvi-node 0.1.0，本单不新增依赖，不创建 `licenses.md`。

### 用例影响与变更说明

#### 人工答复（2026-11-26 00:44 看板确认，针对上一轮挂起的三个问题）

1. 既有用例怎么迁移 → **方案 C**：旧的「认领快照归因」流程整体下线；验证旧归因规则的 8 例按「规格已取消」淘汰并用新用例替代，其余 16 例把写文件的位置改成工作区、断言不变。
2. 修订范围与开发顺序 → **同意**：分析续跑时直接修订全部 24 个受影响的既有用例，并要求 REQ-20261125-004 排在本单之后开发。
3. 重新分析期间工作区的写权限 → **A**：`atb refine next` 领取带工作区的条目时，由系统为该条目发放认领锁，回执时释放；守卫规则不变。

#### 甲类：16 例已修订（写成工作区口径，断言不变）

这些用例做的都是同一件事：真实认领之后，把「本单的改动」写下来，再核对接下来的收口提交。修订只动了**写文件的位置**：认领后先从 `atb show --json` 读工作区路径（为此每个用例新增一条前置断言），改动写到工作区里。原有的断言一条没改。

| 用例 | 实际文件 / 方法 | 所属条目 | 规格变化 | 输入与预期的变化 | 修订动作与原因 | 本轮执行结果 |
| --- | --- | --- | --- | --- | --- | --- |
| SC-AGENT-05 手动收口：3 组归因提交与幂等补交 | `scripts/tests/bin/agent/report-closeout.test.mjs` · `test_SC_AGENT_05_手动收口_3_组归因提交与幂等补交` | BUG-20260915-007（已完成） | SPEC-01 / 02 / 03：认领后改动只在工作区，收口合回 dev | 实现、测试两个文件改写到工作区；预期不变（三组提交、认领前已脏的 `other-task.txt` 不卷入、重复上报不重复提交） | 修改：写文件位置改成工作区 | 红（工作区路径断言） |
| 长标题在 Agent 自动收口提交中完整保留 | `scripts/tests/ui/batch/batch-agent.test.mjs` · `test_长标题在_Agent_自动收口提交中完整保留` | REQ-20261031-004（已完成） | 同上 | 条目 README 的追加改到工作区；预期不变（提交主题完整保留长标题与单号） | 修改：写文件位置改成工作区 | 红（工作区路径断言） |
| 其他条目历史留痕出库随 Agent 自动收口提交 | `scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` · `test_其他条目历史留痕出库随_Agent_自动收口提交` | BUG-20260918-003（已完成） | 同上 | `git rm` 改在工作区里执行；预期不变（删除随收口提交、runtime 留痕保留） | 修改：写文件位置改成工作区 | 红（工作区路径断言） |
| SC-01 分析阶段测试文件开发后修改归修改 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testAnalysisFileModified` | BUG-20261124-001（已完成） | SPEC-01 / 13：工作区从 dev 最新提交创建，不带有看板目录里的未跟踪文件 | ① 分析用例文件先以「`test: AI 分析用例 <单号>`」提交进基线（模拟 BUG-20261125-001 的分析提交）——「分析阶段未跟踪」这一历史形态在工作区模式下不再出现；② 开发改动与装配用的 Git 命令都在工作区里执行；预期不变 | 修改：写文件位置改成工作区 | 红（工作区路径断言）。标题里的「未跟踪」随之去掉，回调方法名不变 |
| SC-02 分析阶段文件开发未改不计开发净变化 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testAnalysisFileUnchanged` | BUG-20261124-001（已完成） | 同上 | 装配同 SC-01；预期不变 | 修改：写文件位置改成工作区 | 红（工作区路径断言） |
| SC-03 关联范围总用例包含开发未改用例 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testTotalCasesShown` | BUG-20261124-001（已完成） | 同上 | 装配同 SC-01；预期不变 | 修改：写文件位置改成工作区 | 红（工作区路径断言） |
| SC-05 开发增删用例计入净变化且删除不计总数 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testAddedRemovedCases` | BUG-20261124-001（已完成） | 同上 | 装配同 SC-01；预期不变 | 修改：写文件位置改成工作区 | 红（工作区路径断言） |
| SC-06 开发改后还原不计净变化 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testRestoredCases` | BUG-20261124-001（已完成） | 同上 | 装配同 SC-01；预期不变 | 修改：写文件位置改成工作区 | 红（工作区路径断言） |

后 8 例属于尚未开发的 REQ-20261125-004，修订前就是红灯（那张单还没实现）。修订后它们先红在新增的工作区路径断言上；要等 REQ-20261125-004 和本单都落地才转绿。登记追加、测试文件追加、新建文件、`src/feature.mjs` 都改到工作区；`test-report.md` 的断言仍然读看板目录（合回后它出现在那里），其余断言没动。

| 用例 | 实际文件 / 方法 | 所属条目 | 规格变化 | 本轮执行结果 |
| --- | --- | --- | --- | --- |
| SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testUnregisteredCaseBlocksReportUntilRegistered` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-02 只登记一部分时仍被拦下且只列出未登记的用例 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testPartiallyRegisteredCasesStillBlock` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-03 开发期间新建的测试文件里有未登记用例也被拦下 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testNewTestFileCaseMustBeRegistered` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-04 没有新增用例时上报照常成功并说明登记检查通过 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testReportWithoutNewCasesPassesWithNotice` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-06 批量开发的上报与回执都检查用例登记 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testBatchReportAndReceiptCheckRegistration` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-12 试运行列出未登记用例且不产生上报副作用 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testDryRunListsUnregisteredCasesWithoutReporting` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-14 全部已登记时试运行通过且不上报 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testDryRunPassesWhenAllCasesRegistered` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |
| SC-15 未引入 litenvi-node 的项目试运行提示不检查 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testDryRunSkipsProjectsWithoutLitenvi` | REQ-20261125-004（已计划，尚未开发） | SPEC-01 / 02 / 03（同上） | 红（工作区路径断言；修订前因 REQ-20261125-004 未实现而是红灯） |

两处需要留意的断言：

- SC-AGENT-05 里有一条「认领时快照作为归因基线」（读手工收口账本里的 `treeSnapshot`）。新流程不再靠快照归因，但认领时留快照这件事预计保留（测试基线也是在同一处留存的）。如果实现决定不再落这份快照，这条断言的去留要人工决定。
- test-changes 的 5 例把前置从「分析文件未跟踪」改成了「分析文件已随分析提交入库」。这是新流程带来的必然变化，不影响它们要守护的行为（分析阶段的用例被开发改动后应算「修改」而不是「新增」）。

#### 乙类：8 例已淘汰（规格已取消）

方案 C 下旧的快照归因流程整体下线，这些用例验证的规则不会再被触发。淘汰由规格证明，验证点逐例交给本单的新用例：

| 用例 | 原文件 / 方法 | 所属条目 | 取消的是什么（规格依据） | 替代验证 |
| --- | --- | --- | --- | --- |
| 未触碰的预留前脏文件不进入自动提交 | `scripts/tests/ui/batch/batch-agent.test.mjs` · `test_未触碰的预留前脏文件不进入自动提交` | REQ-20261031-004 | 旧行为：领取前已脏、实施中未动的文件不卷入（快照差集归因）。SPEC-13「工作区模式下不再依赖认领快照推断归属」 | SC-05：看板目录里别的条目留下的未提交文件原样保留、不被提交 |
| 预留前脏文件再次修改后进入页面人工确认 | `scripts/tests/ui/batch/batch-agent.test.mjs` · `test_预留前脏文件再次修改后进入页面人工确认` | REQ-20261031-004 | 旧行为：预留前已脏且又改过的文件进「待人工」。同上 | SC-13：看板目录有会冲突的未提交改动时合回失败、不覆盖、转人工 |
| 只有待人工文件时自动收口如实跳过 | `scripts/tests/ui/batch/batch-agent.test.mjs` · `test_只有待人工文件时自动收口如实跳过` | REQ-20261031-004 | 旧行为：只剩待人工路径时跳过提交。同上 | SC-05（误写进看板目录的改动不会被合回）与 SC-13 |
| B1 已暂存删除的共享文件随自动收口提交 | `scripts/tests/ui/batch/batch-staged-delete.test.mjs（整文件删除）` · `test_B1_已暂存删除的共享文件随自动收口提交` | BUG-20260917-002 | 旧行为：看板目录里已暂存的删除随收口提交。收口不再在看板目录里做 | SC-05：工作区里删除基线文件 `src/legacy.js`，合回后它从 dev 和看板目录消失 |
| B2 索引锁失败后排除共享路径并补交 | `scripts/tests/ui/batch/batch-staged-delete.test.mjs（整文件删除）` · `test_B2_索引锁失败后排除共享路径并补交` | BUG-20260917-002 | 旧行为：收口撞索引锁后，人工「排除共享路径」再补交。看板目录里不再有需要排除的共享路径 | SC-14（Git 写入失败 → 合回失败 → 重试成功）与 SC-42（确认卡 → 确认并继续） |
| B3 提交失败后计入共享删除并补交 | `scripts/tests/ui/batch/batch-staged-delete.test.mjs（整文件删除）` · `test_B3_提交失败后计入共享删除并补交` | BUG-20260917-002 | 旧行为：提交失败后，人工「计入」共享删除再补交。同上 | 同上 |
| 页面扫描与 Agent 暂存重叠时不竞争索引锁 | `scripts/tests/ui/tasks/confirm-git-lock.test.mjs（整文件删除）` · `test_页面扫描与_Agent_暂存重叠时不竞争索引锁` | BUG-20260918-001 | 取消的是场景（旧收口失败后的确认面板扫描看板目录）。不变量保留：页面的只读 Git 扫描带 `--no-optional-locks` | SC-42：确认卡显示期间记录页面的 Git 状态扫描，断言关闭可选锁、不取得索引锁（有前提，见 design.md） |
| 开发待确认完整流程的留痕保存在 runtime | `scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` · `test_开发待确认完整流程的留痕保存在_runtime` | BUG-20260918-003 | 取消的是场景（旧收口写入失败的确认闭环）。不变量保留：确认留痕只在 runtime，不进条目目录和 Git | SC-42：核验、保持挂起、确认并继续之后检查 runtime 留痕，以及条目目录和 Git 里没有留痕文件 |

#### 修订过的既有测试文件怎么入库

这 7 个文件（5 个改写、2 个整文件删除）不是本单登记的红灯用例，分析回执的系统提交不会带上它们；它们现在是看板目录里的未提交改动，而开发本单的工作区从 dev 最新提交创建，看不到这些修订。入库时机见 README「待确认」第 10 项。

#### 核查后不受影响的关联用例（护栏，不登记）

这些用例也经过认领、上报或回执，但不依赖「看板目录里的改动被收口提交」，本单落地后应当保持绿：

- 修订文件里、修改后仍绿的 15 例：`scripts/tests/ui/batch/batch-agent.test.mjs` 其余 11 例；`scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` 其余 3 例；`scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` 的 SC-04（历史条目缺开发基线，不经过认领，装配保持原样）。
- 其余护栏文件（本轮都跑过，全绿，数字见「实际运行结果」）：认领提示与续认 `scripts/tests/bin/agent/claim-msg.test.mjs`；批量回执 `scripts/tests/bin/batch/batch-receipt.test.mjs`；回执用法 `scripts/tests/ui/batch/receipt-usage.test.mjs`；例外收尾 `scripts/tests/bin/agent/dev-closeout.test.mjs`；分析产出的系统提交 `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`；定时测试期间的认领等待 `scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs`；直接播种运行记录的确认类用例 `scripts/tests/ui/tasks/` 下的 `confirms`、`confirm-diff`、`confirm-project-isolation`、`confirm-scoped-tests-req-20261110-002`、`confirm-lock-forms-bug-20261013-001` 与 `scripts/tests/bin/tasks/confirm-multi-instance.test.mjs`；用例登记里不认领的 7 例 `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` 的 SC-05 / 07 / 08 / 09 / 10 / 11 / 13（它们本来红，原因是 REQ-20261125-004 未实现）。

### 尚未覆盖的范围

- **冲突的解决与续跑**：内存 Git 遇到合并冲突时不留冲突现场，只能验证「发现冲突、不改动文件」（SC-11），验证不了「子代理解决后重新上报成功」。
- **合回后清理分支**：内存 Git 不支持删除分支，「工作分支和书签分支已删除」断言不了。
- **快进失败的竞态**：dev 恰好在「整理提交」和「快进」之间又前进，无法在不绑定实现步骤的前提下稳定复现；由「dev 历史线性、单亲」的断言间接守护。
- **合回中途进程退出的重入**：规格里写了「重试只补做没完成的步骤」，没有稳定的复现手段。
- **Codex 派发执行器**：停放与合回和批量开发走同一套回执口径，但调度器专用的执行世界（`scripts/lib/scheduler.mjs`）本轮没有设计用例，开发时需要补。
- **上线前已认领、没有工作区的在途条目**（README SPEC-13）：只有护栏用例间接覆盖到「这类条目仍能上报」；「不猜测归属、提示人工处理」没有专门用例。
- **看板目录是较大仓库子目录时的工作区路径**：没有为它设计用例，开发时需要补。
- **带 litenvi 的重新分析核验**：在工作区里跑 ESLint 和红灯核验（SC-21 的世界不含 litenvi-node，这一步被跳过）。原因是内存卷里的测试文件无法被原生模块加载器执行，需要在命令边界承接，本轮没有构造。
- **守卫在真实宿主下的端到端**：用例按 `hooks/hooks.json` 调起守卫，没有在 ZCode / Codex 的真实钩子挂载下验证。
- **SC-27 的放行面**：要到 SPEC-08 实现之后才是真正的验证（在那之前守卫对工作区一律放行）。
- **续开发后关联用例全绿**：需要真实的实现和用例，分析阶段无法构造。
- **放弃停放现场的清理入口**：范围外。
- **切换瞬间的加载态**：「加载中…」和按钮禁用只存在于一次切换的过程中，没有单立用例；`ui-demo.html` 里有这个状态。
- **守卫判断不了归属时按受保护处理**（目录名不是条目编号、指针文件损坏）：规格里写了保守口径，但没有稳定的构造手段。
- **分析期间人工把条目移入计划**：沿用现有的「已提前移入计划」规则（REQ-20260909-010），本单不新增用例。

## 具体用例

下面每例写清：对应规格、准备什么、从哪里操作、应该看到什么（在哪观测）、在哪个文件和方法（`code-ref-js` 引用块就是登记）。没有特别说明时，命令都带 `--dir <项目根>`、在看板目录执行；「工作区路径」指 `atb show --json` 的 `worktree.path`。

### SPEC-01 工作区的创建与复用

#### 正常流程

##### SC-01 认领即创建独立工作区

- 对应规格：SPEC-01（创建时点、位置与命名、依赖链接、怎么知道工作区在哪）。
- 前置：git 项目，dev 上有一笔基线提交；条目 REQ-20261008-001 已计划；看板目录干净。
- 操作：
  1. 记下 dev 的提交号和 `git status --porcelain`
  2. `atb claim REQ-20261008-001 --by w1`
  3. `atb show REQ-20261008-001 --json`
- 预期：
  1. 认领退出 0，输出里有「工作区：」和路径；`worktree.path` 是非空字符串，`worktree.state` 是 `active`。
  2. 路径在看板目录之外（相对项目根以 `..` 开头），目录名是条目编号，目录确实存在。
  3. 在这个目录里 `git rev-parse --show-toplevel` 返回它自己（是本仓库的工作区）；`git rev-parse HEAD` 等于认领前的 dev 提交。
  4. 依赖链接建在工作区上一级（工作区存放根）：`<工作区上一级>/node_modules` 是个链接，真实路径与 `<项目根>/node_modules` 相同；工作区目录内没有 `node_modules`（BUG-20261212-011 修订：链接在工作区内会被 Git 当未跟踪文件收进分支、卡住合回）。
  5. 看板目录的 `git status --porcelain` 与认领前逐字相同。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testClaimCreatesSeparateWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testClaimCreatesSeparateWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-02 退回后再次认领复用同名工作区

- 对应规格：SPEC-01（复用）、SPEC-13（BUG-20261124-004 的场景）。
- 前置：接 SC-01 的世界；条目已认领。
- 操作：
  1. 在工作区里写一个 `notes.txt`，记下工作区的 HEAD
  2. 人工终端 `atb status REQ-20261008-001 planned`（退回已计划）
  3. 另一会话 `atb claim REQ-20261008-001 --by w2`
  4. `atb show --json`
- 预期：
  1. 两次的 `worktree.path` 完全相同
  2. `notes.txt` 还在
  3. 工作区的 `rev-parse HEAD` 没变（没有被重建）
  4. 条目是 in-progress，认领人是 w2
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testReclaimReusesSameWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testReclaimReusesSameWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-03 非 git 项目不创建工作区

- 对应规格：SPEC-01、SPEC-13（非 git 沿用现状）。
- 前置：项目不是 git 仓库（世界不执行 `git init`）；条目已计划。记下项目根上级目录的清单。
- 操作：
  1. `atb claim`
  2. `atb show --json`
  3. `atb report`
- 预期：
  1. 三条命令都退出 0
  2. `show` 的 JSON 里带 `worktree` 字段，值为 `null`
  3. 项目根的上级目录清单与之前逐项相同（没有新增任何条目）
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testNonGitProjectHasNoWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testNonGitProjectHasNoWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`非 git 项目的条目详情也应带 worktree 字段`——atb show --json 里还没有 worktree 字段。

#### 异常流程

##### SC-04 残留无效目录或 Git 命令失败时认领失败，空目录可以直接用

- 对应规格：SPEC-01 异常（目录无效、Git 命令失败、空目录可用）。
- 前置：两个已计划条目甲、乙。先认领甲，用甲的工作区路径得知工作区放在哪个上级目录，再把甲退回已计划（释放实施占用）；在那个上级目录下建 `<乙编号>/junk.txt`。
- 操作：
  1. `atb claim 乙` → `atb show 乙 --json`
  2. 删掉 `junk.txt`（剩一个空目录）；注入 Git 的 `worktree` 命令失败；再认领一次
  3. 撤销故障；第三次认领 → `atb show 乙 --json`
- 预期：
  1. 第一次认领退出非 0；输出含「工作区目录无效」和那个路径。
  2. 条目仍是已计划、没有认领人；锁目录里没有 `<乙>.lock`，也没有 `impl.lock`；`junk.txt` 原样在。
  3. 第二次（空目录、Git 命令失败）认领也退出非 0，带回 git 的错误信息；状态和锁与上一条相同。
  4. 第三次认领退出 0，`worktree.path` 就是这个目录。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testInvalidLeftoverDirFailsClaim`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testInvalidLeftoverDirFailsClaim"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

### SPEC-02 在工作区里开发

#### 正常流程

##### SC-05 在工作区开发时看板目录不出现本单改动；误写进看板目录的不会被合回

- 对应规格：SPEC-02、SPEC-02 异常（误写的提醒）、SPEC-13（收口不再依赖快照归因）。
- 前置：基线里有 `src/legacy.js`；条目已认领；看板目录里另有一个别的条目留下的未提交文件 `src/others.js`。
- 操作：
  1. 记下看板目录的 `git status --porcelain`
  2. 在工作区里写 `src/fix.js`、`scripts/tests/fix.test.mjs`，改条目 README，删掉 `src/legacy.js`
  3. 读两边的状态
  4. 再在看板目录的条目目录里误写一份 `stray-notes.md`
  5. `atb report`
- 预期：
  1. 上报前：看板目录的状态与之前逐字相同；工作区的 `git status --porcelain` 列出这四个路径。
  2. 上报退出 0，输出提醒看板目录里有本单条目目录的未提交改动。
  3. 合回后：dev 上本单的提交包含工作区里写的那三个文件；`stray-notes.md` 没有进任何提交，仍是看板目录里的未提交改动；`src/others.js` 原样未提交。
  4. 工作区里删掉的 `src/legacy.js` 随合回从 dev 上消失，看板目录里也不再有它（承接被淘汰的 B1）。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testBoardFolderStaysCleanDuringDev`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testBoardFolderStaysCleanDuringDev"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：「输出提醒」的措辞是【推导】：用例只要求「看板目录」与「未提交」同时出现在上报输出里。

### SPEC-03 正常收口与 SPEC-05 合回失败

#### 正常流程

##### SC-06 手工收口：合回为标准分组提交并删除工作区

- 对应规格：SPEC-03（整理提交、只快进、收尾、commit log 可查）。
- 前置：条目已认领；记下认领前 dev 的提交号。
- 操作：
  1. 在工作区写 `src/fix.js`、`scripts/tests/fix.test.mjs`，条目 README 追加一行
  2. `atb report REQ-20261008-001 --summary "完成" --by w1`
  3. `atb commit log REQ-20261008-001 --json`
- 预期：
  1. 上报退出 0，输出列出 doc / test / feat 三组提交（主题带条目标题和单号）。
  2. dev 上恰好新增 3 个提交，主题依次是 `doc: <条目标题> <单号>`、`test: …`、`feat: …`；三个提交合起来恰好包含条目 README、`src/fix.js`、`scripts/tests/fix.test.mjs`、`test-report.md` 四个路径；dev 上的 `src/fix.js` 是在工作区里写的内容。
  3. 每个提交只有一个父提交；认领前的 dev 提交是 HEAD 的祖先（只快进，没有合并提交）。
  4. 工作区目录已不存在；`atb show --json` 的 `worktree` 是 `null`。
  5. 条目仍是 in-progress 且已写 `agentCompletedAt`（待测试）；`atb commit log` 能查到这三笔提交。
  6. 看板目录的 `git status --porcelain` 里没有这四个路径。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testManualCloseoutMergesGroupsAndRemovesWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testManualCloseoutMergesGroupsAndRemovesWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-07 批量收口同口径，运行记录留痕

- 对应规格：SPEC-03、SPEC-11（运行记录的状态）。
- 前置：条目已计划。
- 操作：
  1. `atb batch create --json` → `atb batch next --by b1 --json` → `atb claim --by b1`
  2. 在工作区写 `src/feat.js`
  3. `atb report --run <RUN> --summary "完成" --by b1`
  4. `atb run receipt <RUN> --result reported --report-ref test-report.md --json`
  5. `atb batch check --json`；读运行账本 `runtime/dispatch/runs/<RUN>/run.json`
- 预期：
  1. `batch next` 的返回里有 `worktree.path`。
  2. 回执 `autoCommit.status` 是 `committed`，提交数是 2（doc 组含测试报告，feat 组含 `src/feat.js`）；dev 上这两笔提交的主题带单号，且都是单亲。
  3. 工作区目录已删除；运行账本的 `worktree.state` 是 `merged`，`worktree.path` 是这条运行的工作区路径。
  4. `batch check` 的 `nextAction` 不是 `needs_attention`（批次没有被挂起）。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testBatchCloseoutMergesAndRecordsWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testBatchCloseoutMergesAndRecordsWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：运行账本里的字段名 `worktree` 与取值 `merged` 是【推导】的默认值（README「待确认」第 5 项）。

##### SC-08 根目录发布文档的差异带回看板目录，保持未提交

- 对应规格：SPEC-03 第 6 步。
- 前置：基线提交里仓库根有 `README.md`；条目已认领。
- 操作：
  1. 在工作区改根 `README.md`，并写 `src/fix.js`
  2. `atb report`
- 预期：
  1. dev 上有提交包含 `src/fix.js`
  2. 没有任何提交包含根 `README.md`
  3. 看板目录的 `README.md` 是在工作区里写的版本
  4. 看板目录 `git status --porcelain` 里有 `M README.md`（未提交改动）
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testRootReleaseDocsReturnUncommitted`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testRootReleaseDocsReturnUncommitted"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-09 dev 有新提交时，合回前自动同步

- 对应规格：SPEC-07（上报时同步）、SPEC-03（线性历史）。
- 前置：条目已认领（工作区起点是 dev 提交 D0）。
- 操作：
  1. 在看板目录提交一笔别人的改动 `src/other.js`（dev 前进到 D1）
  2. 在工作区写 `src/fix.js`
  3. `atb report`
- 预期：
  1. 合回成功
  2. 本单第一个提交的父提交是 D1
  3. dev 上同时有 `src/other.js` 和 `src/fix.js`
  4. 新增提交都是单亲
  5. 工作区已删除
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testMergeBackRebasesOntoLatestDev`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testMergeBackRebasesOntoLatestDev"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-10 合回后再次上报不重复提交

- 对应规格：SPEC-03（合回后再次上报）。
- 前置：按 SC-06 的流程完成一次手工收口（工作区写 `src/fix.js` 后上报）。
- 操作：
  1. 记下提交清单
  2. 再 `atb report --summary "复验" --by w1`
- 预期：
  1. 第二次上报退出 0
  2. 新增恰好一个提交，主题以 `doc:` 开头，只包含 `test-report.md`
  3. `src/fix.js` 仍然只出现在一个提交里
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testReportAfterMergeDoesNotRecommit`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testReportAfterMergeDoesNotRecommit"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

#### 异常流程

##### SC-11 同步 dev 有冲突时上报不生效，并指明冲突文件

- 对应规格：SPEC-07 异常（上报时冲突）。
- 前置：条目已认领；基线里 `src/shared.js` 的内容是 A。
- 操作：
  1. 在看板目录把 `src/shared.js` 改成 B 并提交（dev 前进）
  2. 在工作区把同一个文件改成 C
  3. `atb report`
- 预期：
  1. 上报退出非 0；输出含「同步 dev 冲突」和 `src/shared.js`。
  2. 上报不生效：条目状态文件与上报前逐字相同（没有写入待测试标记），认领锁 `<单号>.lock` 还在。
  3. 工作区目录还在，`src/shared.js` 仍是 C；dev 的 HEAD 仍是那笔别人的提交；看板目录的 `src/shared.js` 仍是 B。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testSyncConflictBlocksReport`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testSyncConflictBlocksReport"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-12 看板目录不在 dev 时合回失败，转人工

- 对应规格：SPEC-03 异常（看板目录不在 dev）、SPEC-05。
- 前置：条目已认领，工作区里写了 `src/fix.js`；记下 dev 的提交号。
- 操作：
  1. 在看板目录 `git switch -c feature-x`
  2. `atb report`
  3. `atb show --json`
  4. `atb confirm list --json`
- 预期：
  1. 上报退出 0（上报本身完成）；输出说明这次是合回、没有成功，并提到当前分支 `feature-x`。
  2. dev 的提交号没变；看板目录仍在 `feature-x`。
  3. 工作区目录还在；`worktree.state` 是 `merge-failed`，`reason` 提到 dev 或当前分支。
  4. `atb confirm list` 里有这个条目（已进入待人工确认）。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testMergeBackFailsWhenBoardNotOnDev`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testMergeBackFailsWhenBoardNotOnDev"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：「合回」「失败」的措辞是【推导】：用例要求输出里同时出现「合回」和「失败 / 未能 / 无法」，以及当前分支名。

##### SC-13 看板目录有会冲突的未提交改动时合回失败，不覆盖

- 对应规格：SPEC-03 异常（未提交改动冲突、根目录发布文档冲突）、SPEC-05。
- 前置：条目已认领；基线里有 `src/shared.txt` 和根 `README.md`。
- 操作：
  1. 在工作区把 `src/shared.txt` 和根 `README.md` 改成 W
  2. 在看板目录把同两个文件改成 H（不提交）
  3. `atb report`
  4. `atb show --json`
- 预期：
  1. 上报退出 0；输出说明合回没有成功，并列出这两个冲突文件
  2. 看板目录里两个文件的内容仍是 H（人工的改动没有被覆盖）
  3. dev 不变
  4. 工作区还在，`worktree.state` 是 `merge-failed`
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testMergeBackDoesNotClobberUncommittedChanges`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testMergeBackDoesNotClobberUncommittedChanges"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-14 Git 写入失败后合回失败，用原运行重试成功

- 对应规格：SPEC-03 异常（Git 写入失败）、SPEC-05（重试合回的入口）。
- 前置：批量运行已领取并认领，工作区里写了 `src/fix.js`，`atb report --run` 已执行。
- 操作：
  1. 注入 Git 的 `merge` 命令失败
  2. `atb run receipt <RUN> --result reported --report-ref test-report.md --json`
  3. 撤销故障
  4. `atb run autocommit <RUN> --json`
  5. `atb confirm list --json`
- 预期：
  1. 回执里 `autoCommit.status` 是 `failed`，并带 `suspended`；dev 不变；工作区还在，`worktree.state` 是 `merge-failed`。
  2. 撤销故障后 `run autocommit` 报告合回成功：dev 出现本单的提交；工作区已删除；`atb confirm list` 里不再有这个条目。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testMergeRetryAfterGitFailure`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testMergeRetryAfterGitFailure"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：按 README SPEC-05【推导】：`run autocommit` 是重试合回的入口，成功后关闭这条待人工确认（README「待确认」第 9 项）。

### SPEC-04 停放与 SPEC-07 同步 dev

#### 正常流程

##### SC-15 受阻回执后停放，改动提交到书签分支

- 对应规格：SPEC-04（停放做什么、批次可以继续）。
- 前置：批量运行已领取并认领。
- 操作：
  1. 在工作区写 `src/wip.js` 和 `src/new.txt`（都不提交）
  2. `atb run receipt <RUN> --result blocked --reason "等待接口口径" --safe-to-continue --json`
  3. `atb show --json`
  4. `atb batch check --json`
- 预期：
  1. 回执结果 `blocked`；工作区目录还在；`worktree.state` 是 `parked`，`reason` 含「等待接口口径」。
  2. 工作区的 `git status --porcelain` 为空（改动全部已提交）；`worktree.bookmark` 是分支名，`git rev-parse --verify refs/heads/<bookmark>` 成功，`git show <bookmark>:src/wip.js` 是写的内容。
  3. dev 上没有 `src/wip.js`。
  4. `batch check` 的 `nextAction` 不是 `needs_attention`（受阻不妨碍继续派下一单）。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testBlockedReceiptParksWorktreeWithBookmark`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testBlockedReceiptParksWorktreeWithBookmark"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-16 下一单从 dev 最新创建，不带停放条目的改动

- 对应规格：SPEC-04（批量可以继续派下一单）、SPEC-13。
- 前置：两个已计划条目甲、乙；按 SC-15 把甲停放（工作区里有 `src/wip.js`、`src/new.txt`）。
- 操作：
  1. `atb batch next --by b2 --json`（应领到乙）
  2. `atb claim 乙 --by b2` → `atb show 乙 --json`
  3. 在乙的工作区写 `src/b.js`
  4. `atb report 乙 --run <RUN-乙>` → `atb run receipt <RUN-乙> --result reported --report-ref test-report.md`
  5. `atb show 甲 --json`
- 预期：
  1. 乙的工作区里不存在 `src/wip.js` 和 `src/new.txt`
  2. 乙合回后 dev 上有 `src/b.js`，没有 `src/wip.js`
  3. 甲的工作区目录还在，状态仍是 `parked`
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testNextRunStartsFromDevWithoutParkedChanges`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testNextRunStartsFromDevWithoutParkedChanges"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-17 手工声明待人工决策后停放，复工再认领复用工作区并同步 dev

- 对应规格：SPEC-04（手工流程的停放与恢复）、SPEC-07（再次认领时同步 dev）。
- 前置：两个已计划条目甲、乙。实施互斥要求同一时间只有一个实施任务，所以让乙先完整收口、让 dev 前进一笔 `src/b.js`，再去动甲。
- 操作：
  1. `atb claim 乙 --by w3` → 在乙的工作区写 `src/b.js` → `atb report 乙 --by w3`（合回后 dev 多一笔）
  2. `atb claim 甲 --by w1` → 在甲的工作区写 `src/wip.js`
  3. `atb hold declare 甲 --question "接口采用哪种鉴权？" --reason "鉴权方式待定" --by w1` → `atb show 甲 --json`
  4. 人工终端 `atb hold answer 甲 --q q1 --text "用 Bearer" --by human`、`atb hold resume 甲 --by human`
  5. 另一会话 `atb claim 甲 --by w2` → `atb show 甲 --json`
- 预期：
  1. 声明后 `worktree.state` 是 `parked`，`reason` 含声明的原因；书签分支里有 `src/wip.js`。
  2. 复工后条目是 planned。
  3. 再认领后 `worktree.path` 与之前相同，状态 `active`；工作区里有 `src/b.js`（已同步 dev），`src/wip.js` 仍在。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testManualHoldParksAndResumeReusesWithSync`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testManualHoldParksAndResumeReusesWithSync"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：相对上一轮的设计调整了顺序：原设计先认领甲再收口乙，但甲在途时实施互斥不让认领乙。

#### 异常流程

##### SC-18 书签提交失败时工作区和改动都保留

- 对应规格：SPEC-04 异常（书签提交失败）。
- 前置：批量运行已领取并认领，工作区里写了 `src/wip.js`。
- 操作：
  1. 注入 Git 的 `commit` 命令失败
  2. `atb run receipt <RUN> --result blocked --reason "等待决策" --safe-to-continue --json`
- 预期：
  1. 回执退出 0、结果 `blocked`，回执或命令输出说明书签没有建立
  2. 工作区目录还在
  3. `src/wip.js` 的内容原样在磁盘上，仍是工作区里的未提交文件（`?? src/wip.js`）
  4. dev 不变
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testBookmarkFailureKeepsWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testBookmarkFailureKeepsWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：「书签」这个措辞是【推导】：用例要求回执输出里出现「书签」。

### SPEC-06 交回分析

#### 正常流程

##### SC-19 批量开发交回分析：退回已接受并保留工作区

- 对应规格：SPEC-06（交回后系统的动作、重新入队）。
- 前置：批量运行已领取并认领；在工作区写了 `src/wip.js`、改了条目 README；另有一个已计划条目排在后面。
- 操作：
  1. `atb run receipt <RUN> --result returned --reason "SC-01 断言与规格不符，疑似用例有误" --json`
  2. `atb show --json`；读运行账本 `run.json`
  3. `atb batch next --by b2 --json`
  4. `atb refine create --json` → `atb refine next --by r1 --json`
- 预期：
  1. 回执 `result` 是 `returned`，`reason` 原样。
  2. 状态 `accepted`，认领人为空；历史最后一条是 in-progress → accepted，备注含原因。
  3. `worktree.path` 没变，`state` 是 `parked`，`reason` 以「交回分析：」开头；交回的改动没有进 dev。
  4. 运行账本的 `phase` 是 `returned`，`reason` 是回执原因。
  5. `batch next` 能领到后面那个条目（实施占用已释放）。
  6. `refine next` 领到这个条目，返回的 `itemDir` 在工作区路径之下，并带 `worktree.path`。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testBatchReturnAnalysisGoesBackToAccepted`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testBatchReturnAnalysisGoesBackToAccepted"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-20 手工开发交回分析

- 对应规格：SPEC-06。
- 前置：条目已认领，工作区里写了 `src/wip.js`。
- 操作：
  1. `atb return-analysis REQ-20261008-001 --reason "SC-02 断言与规格不符" --by w1`
  2. `atb show --json`
- 预期：
  1. 退出 0；状态 `accepted`、认领人为空
  2. 工作区还在，`state` 是 `parked`，`reason` 以「交回分析：」开头
  3. 书签分支里有 `src/wip.js`
  4. 锁目录里没有这个条目的认领锁
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testManualReturnAnalysis`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testManualReturnAnalysis"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-21 重新分析在工作区里进行，看板目录的文档保持原样

- 对应规格：SPEC-06（分析在工作区进行、不向 dev 提交、完成后转计划）、SPEC-08（分析期间的锁随回执释放）。
- 前置：按 SC-20 交回分析；条目目录里有 README、design、test-cases 三份文档；记下看板目录里 `test-cases.md` 的原文和 dev 的提交号；「完善完成后自动转入计划」已开启。
- 操作：
  1. `atb refine next --by r1 --json`
  2. 在返回的 `itemDir` 里改 README、改 test-cases.md
  3. `atb refine done <分析运行号> --summary "结论：用例写错，已修订"`
  4. `atb show --json`
- 预期：
  1. `refine next` 返回的 `itemDir` 在工作区路径之下。
  2. 领取后系统为该条目发放了认领锁（`runtime/.locks/<单号>.lock` 存在）；条目仍是已接受、没有认领人。
  3. `refine done` 退出 0；看板目录的 `test-cases.md` 与交回分析前逐字相同；工作区里的 `test-cases.md` 是新内容。
  4. dev 没有新增提交。
  5. 状态 `planned`（自动转入计划）；`worktree.path` 没变；锁目录里没有这个条目的认领锁（回执后释放）。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testReanalysisRunsInWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testReanalysisRunsInWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：命令行世界用的是不含 litenvi-node 的清单，`refine done` 的 lint 与红灯核验在这里被跳过；「核验在工作区里跑」没有覆盖，见「尚未覆盖的范围」。

##### SC-22 续开发复用工作区，合回后看板目录才出现分析修订

- 对应规格：SPEC-06（续开发复用、合回后才体现）。
- 前置：按 SC-21 的流程完成重新分析，分析在工作区里补了一个用例文件、修订了 `test-cases.md`（状态已计划）。
- 操作：
  1. `atb claim --by d2` → `atb show --json`
  2. `atb report --summary "按修订后的用例修正实现" --by d2`
- 预期：
  1. `worktree.path` 与分析时相同，状态 `active`；工作区里有分析写的测试文件
  2. 上报后 dev 上有分析写的测试文件，`test-cases.md` 是修订后的内容
  3. 工作区已删除
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testDevAfterReanalysisReusesWorktree`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testDevAfterReanalysisReusesWorktree"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

#### 异常流程

##### SC-23 交回分析被拒绝、重新分析中途退出时，现场不被破坏

- 对应规格：SPEC-06 异常（被拒绝、重新分析没走完）。
- 前置：一个已计划条目甲。每个场景前后都读状态、历史、锁目录和工作区信息。
- 操作：
  1. (a) 对已计划、未认领的甲执行 `atb return-analysis 甲 --reason "x"`
  2. (b) 认领甲后执行不带 `--reason` 的 `atb return-analysis 甲`
  3. (c) 正式交回分析，被 `atb refine next` 领取后执行 `atb refine release <分析运行号> --reason "换人重做"`，再 `atb refine next --by r2`
- 预期：
  1. (a)(b) 都退出非 0；(a) 的输出说明条目不是开发中，(b) 的输出提示必须带 `--reason`；两次执行后状态、认领人、历史、工作区、锁与执行前完全相同。
  2. (c) 之后条目仍是已接受；工作区还在且仍是已停放；锁目录里没有这个条目的认领锁；再次 `refine next` 能重新领到它。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testReturnAnalysisRejected`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testReturnAnalysisRejected"}
```

- 当前红灯（2026-11-26 实测断言消息）：`应说明条目不是开发中`——return-analysis 子命令还不存在，输出是「未知命令」，不会说明具体原因。
- 说明：(a) 的拒绝原因是这一例自己的红灯；(b)(c) 依赖 SPEC-01 的工作区，现在还走不到。

### SPEC-08 守卫钩子

#### 正常流程

##### SC-27 持有该条目的认领锁时，工作区里的源码写入放行

- 对应规格：SPEC-08（放行条件）。
- 前置：世界放在真盘临时目录里（守卫副本要经原生模块加载器加载）：看板目录就是插件根，守卫副本按 hooks.json 的声明调起；用真实 CLI 认领条目，产品自己创建工作区，认领锁在。
- 操作：
  1. 以 Write 工具写 `<工作区>/scripts/web/app.js`
- 预期：
  1. 没有被拦截（守卫退出码 0）；放行后文件是写入的新内容
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · `testWorktreeWriteWithItemLockAllowed`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs", "method": "testWorktreeWriteWithItemLockAllowed"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后它会先转绿——守卫现在对工作区里的写入一律放行，那是「空放行」；要到 SPEC-08 实现之后，它才是真正的放行验证。
- 说明：这一例的「放行」在 SPEC-08 实现之前是空放行，详见上一行。

#### 异常流程

##### SC-25 工作区里没有该条目的认领锁时，写源码被拦截

- 对应规格：SPEC-08（拦截条件：没有锁、锁已过期）。
- 前置：同 SC-27 的世界；认领后清掉锁目录里的全部锁（模拟认领已释放），并先确认锁目录是空的。
- 操作：
  1. 对照：同样的 Write 落在看板目录的源码上（应被拦截，说明守卫认得这类改写）
  2. 以 Write 工具写 `<工作区>/scripts/web/app.js`；再以 Edit 工具改同一个文件
  3. 放回一个 48 小时前的过期认领锁，再以 Write 写一次
- 预期：
  1. 两次都被拦截；文件内容与操作前逐字相同；拦截原因提到需要认领锁。
  2. 过期的认领锁不算数，仍然拦截，文件不变。
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · `testWorktreeWriteWithoutItemLockDenied`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs", "method": "testWorktreeWriteWithoutItemLockDenied"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：探针实测（2026-11-26）：工作区存在时，守卫对工作区里的源码写入现在一律放行——工作区在插件根之外，根本不在保护范围内。所以 SPEC-01 落地后这一例会继续红，直到 SPEC-08 实现。

##### SC-26 工作区的分支不是 dev/main，也不豁免

- 对应规格：SPEC-08（分支豁免不适用）。
- 前置：同 SC-25（没有该条目的锁）；在工作区里 `git switch -c codex/tdd-mock`（REQ-20261008-001 的分支豁免认这个名字）。
- 操作：
  1. 以 Write 工具写 `<工作区>/scripts/web/app.js`（宿主当前目录就是工作区）
- 预期：
  1. 被拦截，文件不变
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · `testWorktreeBranchExemptionDoesNotApply`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs", "method": "testWorktreeBranchExemptionDoesNotApply"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：探针实测（2026-11-26）：工作区存在时，守卫对工作区里的源码写入现在一律放行——工作区在插件根之外，根本不在保护范围内。所以 SPEC-01 落地后这一例会继续红，直到 SPEC-08 实现。

##### SC-28 只有别的条目的认领锁时，仍然拦截

- 对应规格：SPEC-08（别的条目的锁不算）。
- 前置：同 SC-25（没有本条目的锁）；锁目录里只放一个别的条目的新鲜认领锁。
- 操作：
  1. 以 Write 工具写 `<工作区>/scripts/web/app.js`（宿主当前目录是看板目录）
- 预期：
  1. 被拦截，文件不变；拦截原因提到需要认领锁
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · `testOtherItemLockDoesNotAllowWorktreeWrite`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs", "method": "testOtherItemLockDoesNotAllowWorktreeWrite"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：探针实测（2026-11-26）：工作区存在时，守卫对工作区里的源码写入现在一律放行——工作区在插件根之外，根本不在保护范围内。所以 SPEC-01 落地后这一例会继续红，直到 SPEC-08 实现。 守卫现在的放行条件是「锁目录里有任意一个未过期的 .lock」，宿主目录在看板目录时这种情形会被放行——这一例就是防着把「任意锁」带进新口径。

##### SC-29 用 Bash 改写工作区里的源码，同样拦截

- 对应规格：SPEC-08（Write、Edit、Bash、apply_patch 同一口径）。
- 前置：同 SC-25（没有该条目的锁）；宿主当前目录就是工作区。
- 操作：
  1. 对照：同样的 Bash 命令与补丁落在看板目录的源码上（应被拦截）
  2. 以 Bash 工具执行 `echo x > scripts/web/app.js`
  3. 再以 apply_patch 工具提交一段改写该文件的补丁
- 预期：
  1. 两次都被拦截；文件不变
- 文件 / 方法：`scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · `testBashRewriteInWorktreeDenied`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs", "method": "testBashRewriteInWorktreeDenied"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：探针实测（2026-11-26）：工作区存在时，守卫对工作区里的源码写入现在一律放行——工作区在插件根之外，根本不在保护范围内。所以 SPEC-01 落地后这一例会继续红，直到 SPEC-08 实现。

### SPEC-09 详情页切换

#### 正常流程

##### SC-30 有工作区时才出现切换按钮，可以切换并切回

- 对应规格：SPEC-09。
- 前置：条目甲已计划，条目目录里有 README（看板目录里的描述是「需求 1 的原始描述。」）和 design.md。
- 操作：
  1. 打开甲的详情（认领前）
  2. 经真实 CLI `atb claim 甲`；在工作区的条目目录里把 README 换成不同的内容
  3. 重新载入页面，在「开发中」档打开甲，点「说明」页签
  4. 点切换按钮；再点一次
- 预期：
  1. 认领前详情里没有切换按钮（`#drawer [data-wt-switch]` 数量是 0）。
  2. 认领后按钮出现，文字是「切换到工作区」；此时「说明」显示的是看板目录的内容。
  3. 点击后 `[data-wt-notice="active"]` 可见，文字是「当前显示工作区里的在途内容，尚未合回 dev」，并显示工作区路径；「说明」变成工作区里的内容；按钮文字变成「切回看板目录」。
  4. 再点一次：提示消失，「说明」恢复成看板目录的内容，按钮恢复成「切换到工作区」。
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testSwitchToWorktreeAndBack`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testSwitchToWorktreeAndBack"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-31 运行数据和操作按钮不随切换变化

- 对应规格：SPEC-09（不随切换变化的部分）。
- 前置：条目甲在途（认领后在工作区里换了 README），另有一个没有认领的条目乙。
- 操作：
  1. 重新载入页面，在「开发中」档打开甲的「基本信息」，记下状态文字、认领者、操作按钮清单（`#drawer [data-act]`）和卡片数
  2. 切到工作区；再读一遍
- 预期：
  1. 基线：状态文字是「开发中」，认领者是本次认领的会话，操作按钮是「确认完成」「退回已计划」，开发中档位只有甲这一张卡片
  2. 切换之后：状态文字相同、认领者相同、操作按钮清单相同、卡片数相同
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testRuntimeDataAndActionsUnchangedBySwitch`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testRuntimeDataAndActionsUnchangedBySwitch"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-32 自动刷新保持所选数据源，换条目后默认显示看板目录

- 对应规格：SPEC-09（保持选择）。
- 前置：挂起页面的周期定时，由用例手动推进轮询；条目甲在途（工作区里的 README 与看板目录不同），条目乙没有工作区。
- 操作：
  1. 在「开发中」档打开甲，点「说明」，切到工作区
  2. 手动触发一次自动刷新
  3. 关闭详情，在「已计划」档打开乙，点「说明」
  4. 关闭详情，回到甲，点「说明」
- 预期：
  1. 自动刷新后甲仍显示工作区的内容，提示条还在。
  2. 乙显示看板目录的内容，没有提示条，也没有切换按钮。
  3. 回到甲时默认显示看板目录的内容，没有提示条。
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testAutoRefreshKeepsSourceNewItemDefaultsBoard`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testAutoRefreshKeepsSourceNewItemDefaultsBoard"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-39 英文界面显示对应的英文文案

- 对应规格：SPEC-09 / SPEC-10（中英文同步）。
- 前置：条目甲在途（认领后在工作区里换了 README）。
- 操作：
  1. 重新载入页面，在「开发中」档打开甲
  2. 点顶栏 `#btnLang` 切到英文 → 读卡片标注和切换按钮
  3. 切到工作区，读提示条
  4. 再点 `#btnLang` 切回中文
- 预期：
  1. 英文下标注是 Separate workspace，按钮是 Switch to workspace，提示是 Showing in-progress content from the workspace; not merged into dev yet，切回按钮是 Back to board folder
  2. 切回中文后恢复中文原文
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testEnglishUiTexts`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testEnglishUiTexts"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

#### 异常流程

##### SC-33 查看期间工作区被合回删除，自动切回并提示

- 对应规格：SPEC-09 异常（合回删除）。
- 前置：挂起页面的周期定时；条目甲在途，已切到工作区。
- 操作：
  1. 模拟另一个会话收口：`atb report 甲 --summary "完成"`（工作区没有需要合回的改动，合回后工作区被删除）
  2. 手动触发一次自动刷新
- 预期：
  1. `[data-wt-notice="merged-removed"]` 可见，文字是「工作区已合回并删除，已切回看板目录」
  2. 切换按钮消失
  3. 「说明」显示看板目录的内容
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testWorktreeMergedWhileViewingSwitchesBack`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testWorktreeMergedWhileViewingSwitchesBack"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-34 工作区里缺少文档时如实提示，重试后恢复

- 对应规格：SPEC-09 异常（文档缺失）。
- 前置：挂起页面的周期定时；条目甲在途；工作区的条目目录里删掉 design.md（看板目录里有）。
- 操作：
  1. 在「开发中」档打开甲，切到工作区，点「设计」页签
  2. 在工作区的条目目录里补一份内容不同的 design.md
  3. 点「重试」
- 预期：
  1. `[data-doc-state="missing"]` 可见，文字是「工作区中未找到」，里面有重试按钮 `[data-retry]`；文档区没有看板目录那份 design.md 的内容。
  2. 补上文件并点重试后，显示工作区里那份 design.md 的内容。
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testMissingWorktreeDocShowsNotFound`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testMissingWorktreeDocShowsNotFound"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-35 工作区目录无效时提示并显示路径，仍可切回

- 对应规格：SPEC-09 异常（目录无效）。
- 前置：挂起页面的周期定时；条目甲在途；把工作区目录里的 `.git` 指针文件删掉，再留一个别的文件（目录还在，但不再是有效的工作区）。
- 操作：
  1. 在「开发中」档打开甲，点「说明」，点切换按钮
  2. 点「切回看板目录」
- 预期：
  1. 点击后 `[data-wt-notice="invalid"]` 可见，含「工作区目录无效」和工作区路径；文档区不显示看板目录的内容；按钮文字是「切回看板目录」。
  2. 点击后提示消失，「说明」恢复看板目录的内容。
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testInvalidWorktreeDirNoticed`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testInvalidWorktreeDirNoticed"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

##### SC-36 工作区文档读取失败时提示，重试后恢复

- 对应规格：SPEC-09 异常（读取失败）。
- 前置：挂起页面的周期定时；条目甲在途，已切到工作区；工作区的条目目录里有一份内容不同的 design.md。
- 操作：
  1. 注入故障：把读取 design.md 的请求（`/api/item/<编号>/doc/design.md`）在响应阶段替换成 500
  2. 点「设计」页签
  3. 撤销故障
  4. 点「重试」
- 预期：
  1. `[data-doc-state="failed"]` 可见，文字是「读取失败」，里面有重试按钮；没有拿看板目录的内容顶替。
  2. 撤销故障并点重试后，显示工作区里 design.md 的内容。
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testWorktreeDocReadFailureShowsRetry`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testWorktreeDocReadFailureShowsRetry"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：故障按路径匹配，不绑定「数据源」查询参数的名字。

### SPEC-10 卡片标注与基本信息

#### 正常流程

##### SC-38 基本信息显示工作区路径，可以复制

- 对应规格：SPEC-10（基本信息里的工作区路径）、SPEC-10（在途标注）。
- 前置：条目甲在途。
- 操作：
  1. 重新载入页面，在「开发中」档打开甲的「基本信息」
  2. 读 `[data-wt-path]` 的文字
  3. 点 `[data-copy-wt]`
  4. 读甲那张卡片的标注
- 预期：
  1. 路径文字等于 `worktree.path`
  2. 剪贴板里是完整路径
  3. 卡片标注是「独立工作区」
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testInfoShowsCopyableWorktreePath`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testInfoShowsCopyableWorktreePath"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：「在途条目标注独立工作区」原计划放在 SC-37；一张看板里同时只能有一个在途条目，且合回失败的条目会挡住新的认领，所以在这一例里验证。

##### SC-37 卡片按工作区状态标注「已停放」「合回失败」，没有工作区的条目不标注

- 对应规格：SPEC-10（三种标注与点击行为）。
- 前置：三个已计划条目：乙最早创建（批量领取会先领到它）、丙、丁。
- 操作：
  1. 乙：批量领取并认领，工作区里写 `src/b.js`，交受阻回执（原因「等待口径确认」）→ 停放
  2. 丙：手工认领，工作区里写 `src/c.js`，把看板目录切到 `feature-x` 后上报（合回失败），再把看板目录切回 dev
  3. 丁：不动
  4. 重新载入页面，在「开发中」档读乙的标注；切到「待测试」档读丙的标注；切到「已计划」档看丁的卡片
  5. 回到「开发中」档，点乙的标注
- 预期：
  1. 乙的标注含「已停放」和「等待口径确认」；悬停提示（`title`）里有工作区路径。
  2. 丙的标注含「合回失败」。
  3. 丁没有标注（没有占位）。
  4. 点乙的标注后打开乙的详情，并直接显示工作区的内容（提示条可见）。
- 文件 / 方法：`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testCardAnnotationsByWorktreeState`

```code-ref-js
{"path": "scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs", "method": "testCardAnnotationsByWorktreeState"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：相对上一轮的设计去掉了第四张「在途」卡片：同一时间只能有一个在途条目，而合回失败的条目会挡住新的认领，两者没法同时出现在一张看板上。在途标注改由 SC-38 验证。

### SPEC-11 运行记录与待人工确认

#### 正常流程

##### SC-40 运行记录显示工作区路径与状态

- 对应规格：SPEC-11。
- 前置：任务页已打开；批量开发里两个条目：甲、乙。
- 操作：
  1. 甲：批量领取并认领，工作区写 `src/feat.js`，上报并交回执（合回）
  2. 乙：批量领取并认领，工作区写 `src/wip.js`，交受阻回执（停放）
  3. 打开任务页的「运行记录」页签，读两行记录
- 预期：
  1. 甲那行的工作区一格（`[data-wt-run="<运行编号>"]`）显示「已合回并删除」，悬停提示 `title` 是它的工作区路径
  2. 乙那行显示「已停放」
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testRunRecordsShowWorktreePathAndState`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs", "method": "testRunRecordsShowWorktreePathAndState"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：运行记录里工作区一格的定位标记 `data-wt-run` 与「悬停提示用 title 给出完整路径」是【推导】，已补进 README 的界面设计标记清单。

##### SC-41 「交回分析」的回执显示原因

- 对应规格：SPEC-11。
- 前置：任务页已打开；批量开发里一个条目。
- 操作：
  1. 批量领取并认领
  2. `atb run receipt <RUN> --result returned --reason "SC-01 断言与规格不符" --json`
  3. 打开任务页的「运行记录」页签，读这行记录
- 预期：
  1. 回执被接受，结果就是交回分析
  2. 这行记录的结果标注是「交回分析」；原因一栏是「SC-01 断言与规格不符」
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testReturnedReceiptShowsReason`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs", "method": "testReturnedReceiptShowsReason"}
```

- 当前红灯（2026-11-26 实测断言消息）：`交回分析的回执应被接受：✗ result 必须是 reported | blocked | failed，得到：returned`——回执还不接受 returned 这个结果值。

##### SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回

- 对应规格：SPEC-05、SPEC-11；并承接两个被淘汰的既有用例的验证点（确认留痕保存在 runtime、页面的只读 Git 扫描不争用索引锁）。
- 前置：任务页已打开；批量开发里一个条目。
- 操作：
  1. 批量领取并认领，工作区写 `src/fix.js`，上报
  2. 回执前把看板目录切到 `feature-x`，再交回执（合回失败）
  3. 读确认卡
  4. 模拟人工处理：把看板目录切回 dev；打开确认面板（期间记录页面发起的 Git 状态扫描）
  5. 在确认面板上核验、保持挂起、确认并继续
  6. 打开「运行记录」页签
- 预期：
  1. 回执里合回失败并挂起，dev 不变。
  2. 确认卡可见，原因里提到 dev。
  3. 页面的只读 Git 扫描关闭可选锁（`optionalLocks` 为假），不取得索引锁（`lockAcquired` 为假），且至少发生过一次扫描。
  4. 确认闭环的留痕保存在 runtime（声明、核验、保持、确认事件与轮次都在 `runtime/confirms/confirmations/<单号>.md`）；条目目录和 Git 都不出现留痕文件。
  5. 确认并继续后确认卡消失；dev 出现本单的提交；工作区已删除；运行记录显示「已合回并删除」。
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testMergeFailureConfirmAndContinueCompletesMerge`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs", "method": "testMergeFailureConfirmAndContinueCompletesMerge"}
```

- 当前红灯（2026-11-26 实测断言消息）：`atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）`——atb batch next 的返回里还没有 worktree，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。
- 说明：「至少发生过一次扫描」依赖一个前提：合回失败的确认记录沿用现有的开发确认链路（清单和详情都会扫描 Git 状态）。若实现改成不扫描的新类型，这条断言的去留要人工重新决定（见 design.md「风险与边界」）。

### SPEC-12 驳回后重建

#### 正常流程

##### SC-24 确认完成后被驳回，从 dev 最新提交重新创建工作区

- 对应规格：SPEC-12。
- 前置：条目收口完成（工作区写 `src/fix.js` 后上报，工作区已删除）。
- 操作：
  1. 人工终端 `atb status <单号> done`
  2. 在看板目录提交一笔别人的改动 `src/other.js`
  3. 人工终端 `atb status <单号> in-progress`（驳回完成）
  4. `atb claim <单号> --by w2` → `atb show --json`
- 预期：
  1. `worktree.path` 非空、状态 `active`
  2. 在工作区里 `git rev-parse HEAD` 是含 `src/other.js` 的那笔提交
  3. 工作区里有 `src/fix.js`（上一轮已合回）和 `src/other.js`
  4. 状态 in-progress，认领人是 w2
- 文件 / 方法：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · `testRejectedAfterDoneRebuildsFromDev`

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testRejectedAfterDoneRebuildsFromDev"}
```

- 当前红灯（2026-11-26 实测断言消息）：`认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）`——atb show --json 里还没有 worktree 字段，取不到工作区路径，后面的步骤无法进行。
  这是由前置条件造成的（SPEC-01 还没有实现）。SPEC-01 落地之后，这一例会继续红在它自己验证的行为上，直到对应规格实现。

### 实际运行结果与执行命令（2026-11-26，refine done 之前）

环境：Node v22.12.0，litenvi-node 0.1.0。以下命令都在项目根执行。

| 范围 | 命令 | 结果 |
| --- | --- | --- |
| 新增 42 例 | 逐个文件 `node --test <文件>` | 24 + 5 + 10 + 3 = 42 例，全部 `not ok`，失败码都是 `ERR_ASSERTION`，标准错误输出为空；四个文件分别用时约 0.3 秒、0.2 秒、2.0 秒、1.3 秒 |
| 修订的甲类 16 例与同文件护栏 | 逐个文件 `node --test <文件>` | 甲类 16 例全部 `not ok`（`ERR_ASSERTION`）；同文件的护栏 15 例 `ok`；`case-registration` 里另外 7 例（REQ-20261125-004 未实现）仍红 |
| 护栏清单（12 个文件） | 逐个文件 `node --test <文件>` | 85 例全部 `ok`：claim-msg 3、batch-receipt 5、receipt-usage 1、dev-closeout 1、refine-autocommit-bug-20261125-001 12、cron-run-trigger-req-20261030-001 7、confirms 31、confirm-diff 1、confirm-project-isolation 1、confirm-scoped-tests-req-20261110-002 4、confirm-lock-forms-bug-20261013-001 6、confirm-multi-instance 13 |
| lint（9 个文件） | `npx eslint <4 个新文件 + 5 个修订文件> --max-warnings 0` | 退出 0，0 错误 0 警告 |
| 全仓 lint | `npm run lint` | 退出 0（2026-11-26 当时的工作区，含别的条目的在途文件） |
| 完善回执的测试门槛（预演） | 直接调用仓库的 `i_verifyRefineTests`，与 `refine done` 同一条实现 | 通过：42 个引用块都能定位到具名用例，4 个引用文件 lint 0 错误 0 警告，每例按名称执行都是 `not ok` 且失败码为 `ERR_ASSERTION`，总用时约 5 秒 |
| 界面演示 | 无头浏览器打开 `ui-demo.html`，10 步点击 | 全部通过，无脚本错误 |

逐例单独执行（也是完善回执核验的方式）：

```bash
node --test --test-name-pattern "^SC-01 认领即创建独立工作区$" scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs
npx eslint scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs --max-warnings 0
```

开发交接要点：

- 本单实现后，新增 42 例和修订的甲类 16 例应当转绿；REQ-20261125-004 的 8 例要等那张单也落地才转绿。
- 被淘汰的 8 例不要恢复；它们的验证点已经写进 SC-05、SC-13、SC-14、SC-42。
- 命令行用例的世界不含 litenvi-node；带 litenvi 的行为（用例登记检查、分析核验）不在这 42 例里。
- 全量 `npm test` 在本单落地之前会一直有这些失败，属于预期内：甲类 16 例，加上 REQ-20261125-004 自己的另外 7 例，合计 23 例。本轮没有跑全量 `npm test`。

## 开发阶段执行结果（2026-11-26，run 开发 REQ-20261125-005）

**一句话结论**：实现全部落地；新增 42 例中 34 例绿，8 例红——这 8 例的断言在内存 Git 能力或既有调度语义下不可满足（明细见下），属用例缺陷，已按流程走 hold 交人工决策，开发未改动任何用例。修订的甲类 16 例中 8 例绿（report-closeout 1、batch-agent 1、confirm-runtime-traces 1、test-changes 5），case-registration 的 8 例按既定预期继续红（要等 REQ-20261125-004 落地）。全仓 lint 退出 0；确认链路、批量链路等护栏样本（confirms 31、confirm-multi-instance 13、batch-agent 12、batch-receipt 5、refine-autocommit 12、receipt-usage 1、i18n-wiring 4 等）全部保持绿。

| 文件 | 绿 / 红 | 红的用例与原因 |
| --- | --- | --- |
| worktree-lifecycle | 19 / 24 | SC-04、SC-06、SC-07、SC-09、SC-23（见下） |
| worktree-guard | 5 / 0 | — |
| worktree-drawer | 8 / 10 | SC-32、SC-33（见下） |
| worktree-records | 2 / 3 | SC-40（见下）；SC-41、SC-42 绿 |

### 不可满足断言明细（用例缺陷，待分析修订）

1. **SC-04**（残留无效目录）：测试第 233 行自己删除了 `junk.txt`，第 242 行的 `untouched()` 又断言该文件原样存在——自相矛盾，与实现无关。
2. **SC-06 / SC-07 / SC-09**（收口与同步）：断言用 `git rev-list --count <区间>` 与 `git rev-list --parents -n 1 <hash>`——内存 Git（litenvi-node lite-cmd-git）不支持这两种形态（区间与 `--parents`/`-n` 解析均 fatal，实测退出 128、stdout 空）。真实 Git 语义下实现产出的提交形态正确（单亲、区间计数 3）。既有用例只用过 `rev-list --count <引用>`（build-merge-snapshot），这两种形态是本单用例首次引入。
3. **SC-23**（交回分析异常）：锁断言在第二次 `refine next` 之后执行——按 SPEC-08（与 SC-21 的断言一致），重新领取会重新发放该条目认领锁，断言「锁已释放」恒假。应把锁断言移到 re-next 之前。
4. **SC-32**（自动刷新）：第 179 行调用 `i_openDeveloping`，文件内只定义了 `f_openDeveloping`——引用不存在的函数名。
5. **SC-33**（合回删除切回）：用例先在工作区写入不同内容（前置需要），上报后该改动**应当**合回进 dev（实现行为正确、规格即如此），看板目录随快进呈现合回后的内容；断言却要求显示合并前的旧文本「需求 1 的原始描述。」——该文本已不存在。用例注释「工作区里没有需要合回的改动」与自身夹具矛盾。
6. **SC-40**（运行记录）：第二次 `batch create` 撞既有「同一时间只有一轮执行」调度语义——甲的回执完成后队列里仍有乙（实时候选），前一轮保持 running，`i_createBatch` 按既有口径拒绝重复启动（REQ-20260913-003）。分析轮的红灯在第一次 create 后即停止，从未走到第二次 create，故未暴露。用例应沿用同一轮次（`batch next`）或先收尾前一轮。

### 待人工决策

以上 8 例的修订属用例变更（非放宽断言——各自验证点的实现行为已按规格正确落地并有其余用例承接）。请人工决定：交回分析修订用例（`atb return-analysis` 或人工直接修订后 resume），或授权开发按上述明细修订。本单条目保持「待人工决策」，上报与收口在决策后进行。

## 复工验证（2026-11-26）

按看板答复修订 SC-04、SC-06、SC-07、SC-09、SC-23、SC-32、SC-33、SC-40。提交历史检查改用内存 Git 支持的命令，仍分别核验提交数量与单亲历史。SC-33 验证合回后保留当前文档页签，并显示合回后的正文。页面在提交状态刷新重建抽屉后重新读取当前文档。

- 工作区生命周期、写入保护、详情抽屉、运行记录共 42 例通过。旧收口、批量、用例变更与确认留痕回归一并执行，合计 65 例通过。
- 用例登记的 15 例仍失败，需等 REQ-20261125-004 实现登记门禁。
- 全仓 lint 在干净起点和本单工作区均报相同 36 项错误。其中时钟注入诊断对应 BUG-20261126-002。未变更 lint 规则。
- 当前起点含有定时任务的领取入口，但尚未提交其依赖模块 `scripts/lib/cron-tasks.mjs`。为验证本单，在工作区暂时移除了该入口；合回前须和 REQ-20261030-001 的改动对齐。看板目录还在 `worktree-support`，并包含其他条目的未提交改动。

## 第二次复工验证

按看板答复恢复定时测试期间的领取保护，接入已有定时任务实现，清理未使用的导出和内部代码，并改用项目的虚拟时钟验证提交超时边界。定时任务页面的重新加载用例等待恢复后的任务模块，仍独立验证配置落盘与启停状态恢复。

全仓 `npm run lint` 通过。工作区、定时任务、完善提交超时及收口相关用例合计 100 例全部通过。用例登记门禁仍由 REQ-20261125-004 实现。

### SC-43 工作区视图预览和运行同一份测试

看板目录与独立工作区放置同路径、同名的用例。看板目录版本失败，工作区版本通过。切到工作区后，源码预览应显示工作区版本，单例运行和「运行全部」均通过；切回看板目录后，源码预览应显示看板版本，「运行全部」应报告失败。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","method":"testCaseRunsFollowWorktreeSource"}
```

复现时，新用例在源码预览处读到了看板目录版本。修复后，工作区详情和测试用例页签的关联测试共 20 例通过。

### SC-44 复制 Git 内容冲突给 Agent

正常状态下不显示冲突复制按钮。同步 dev 遇到内容冲突后，上报应中止，详情应显示「复制给 Agent」。剪贴板应包含条目编号、工作区路径、合并方向、冲突文件、Git 输出和处理指引。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","method":"testCopyWorktreeMergeConflict"}
```

### SC-45 从特性分支认领并合回

从含有独有提交的特性分支认领，确认工作区保留来源分支和起点，工作区应可见该特性分支的文件。上报后的改动应出现在原来源分支，dev 保持原样。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testMergeBackToClaimBranch"}
```

### SC-46 分析不回退到看板目录

交回分析并领取后，让原条目的工作区失效，再修改看板目录的文档。上报分析结论应提示恢复原工作区，条目保持已接受。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testReanalysisRejectsInvalidWorkspace"}
```

### SC-47 首次 AI 分析与开发共用工作区

启用 litenvi 的 Git 项目首次领取分析时，应返回独立工作区的路径并授予条目写入锁。分析产物留在该目录，回执后释放锁，来源分支和看板目录保留原状。开发认领必须复用原目录并能读到分析写入的用例。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testFirstTestAnalysisCreatesWorkspace"}
```

关联回归：BUG-20261125-001 的 SC-01 至 SC-12 继续验证已按旧流程领取的运行，保留自动提交、锁、归属与超时断言。REQ-20261031-001 的 SC-LITENVI-SCOPE-06 改用领取返回的条目目录写入演示，保留缺演示时拒绝、补齐后通过的断言。

### 合回后的自动清理与重试

- 正常：停放后备份提交留在备份分支，收口将改动整理为正式提交。用真实 Git 确认备份提交不在 dev 历史里，且工作区目录、工作分支与备份分支均已自动删除。
- 异常：用真实 Git 的临时引用锁阻止删除备份分支。确认条目显示「已合回，清理待处理」。释放锁后运行 `atb worktree-cleanup <条目编号>`，应清理遗留分支，来源分支提交不变。
- 内存 Git 暂不支持核对分支检出位置和原子删除引用。SC-06、SC-07、SC-33、SC-40、SC-42 因此验证保守挂起和页面提示。SC-10、SC-24 在夹具中模拟手动处理遗留引用后，再验证重复上报和重新认领。真实 Git 的两条验收分别覆盖正常清理和失败重试。

### SC-48 工作区文档与讨论提示词

有有效工作区时打开详情默认读取工作区，测试用例文档仅存在于工作区时仍能打开。「讨论」复制工作区路径、实际 `test-cases.md` 的路径和写回指引。SC-30 至 SC-36 和 SC-43 的相关用例同步采用新默认，保留手动切换、刷新、错误反馈、源码预览与执行目录断言。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","method":"testDiscussionPromptPointsToWorktree"}
```

### SC-49 来源分支前进后重试合回

从特性分支批量认领，首次合回注入 Git 写入故障。来源分支随后新增独立提交，用原运行重试时保留来源分支新增提交和本单实现，dev 不变。Codex 和 ZCode 的批量开发共用这条回执路径。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testRetrySyncsAdvancedSourceBranch"}
```

本轮用工作区生命周期、测试结果、任务回执与国际化相关套件验证，共 62 例通过，`npm run lint` 通过。来源分支前进场景使用仓库的 Git 测试环境验证，未在实际看板仓库执行合回。

### 真实 Git 验收（2026-11-26）

在三个临时仓库里运行实际 ATB CLI 与本机 Git。每项从特性分支认领并检查 dev 未被改动，验收未操作实际看板仓库的分支。

| 场景 | 通过条件与结果 |
| --- | --- |
| 来源分支前进，改动不重叠 | 首次合回被看板目录的未提交改动拦下。清除阻碍并在来源分支新增独立提交后，用原运行重试，保留新增提交和条目改动，工作区清理成功。 |
| 来源分支前进，发生内容冲突 | 在来源分支与条目工作分支提交对同一行的不同改动。重试时真实 Git 留下进行中的合并，ATB 记录冲突文件并保留工作区，来源分支指针及文件没有被重试改写。 |
| 已合回，清理待处理 | 只让 Git 拒绝删除工作区。ATB 已完成提交并标记清理待处理。工作区新增未交付文件时，重试清理拒绝删除并保留文件。移除该测试文件后再次重试，清理成功，来源分支提交指针前后相同。 |

### SC-50 插件安装在源码仓库之外时，守卫仍保护条目工作区

把守卫复制到项目外的安装目录，通过补丁和 Shell 写入条目 worktree。在源码仓库持有本条目的认领锁时允许写入，释放该锁后，两种入口均应拦截。补丁使用宿主的 `patch` 字段，以覆盖原先只读取 `command` 时的遗漏。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs","method":"testInstalledGuardFindsWorktreeLock"}
```
