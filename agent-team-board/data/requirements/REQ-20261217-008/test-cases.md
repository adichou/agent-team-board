# 测试用例 — REQ-20261217-008 看板装配等待改为「真实时钟下启动看板，启动后再冻结时钟」，去掉拨动循环

> 状态注记（2026-12-17 分析轮）：开发轮已完成且本单关联用例全部单跑全绿（实跑记录见「用例统计」末节）。本文件唯一的 code-ref-js 引用块（SPEC-01 那例）是**领取时已有的登记**，按 v2 口径不再要求红灯、不重复执行、也不对其文件重复跑 lint。本轮**没有新登记的红灯用例**：本单改动集中在测试共享装配与既有用例的等待方式，不改变任何业务行为；唯一的新行为面（冻结时钟开板后时钟仍在用例起点）已由 SPEC-01 那例覆盖（开发轮登记，现已转绿）。用例策略两类：① SPEC-01 的新增用例锁定新等法的行为面；② 16 例既有用例按新等法调整后保持原护栏意图（逐例登记见下文「用例影响与变更说明」）。新等法下装配等待不再设放弃预算，等不到退出即挂死由运行器按文件预算兜底，因此不存在「装配放弃」的新失败形态需要新增用例。**2026-12-17 分析轮二轮（合回前验证失败后交回）**：SPEC-01 用例曾断言「解冻窗口不残留孤儿虚拟定时器」（`liteTimer.t_pendingCount()`），该接口只在未发版的 litenvi-node 里、npm 版 1.2.0 没有，合回前验证报错「liteTimer.t_pendingCount is not a function」——已删去该断言（修订登记见「用例影响与变更说明」第 17 行），该验证面改为如实口径：只在本地链接新版 litenvi 的现场探针验证过（design.md 三点核实第 3 点），不作为本单用例守护。

## 用例统计

- **总数：1 例新增（开发轮登记，已转绿）+ 16 例既有用例受本单影响（12 例正文修订、4 例仅装配 helper 调整、用例正文零改动）。**
- 新增（1 例）：`scripts/tests/ui/board/serve-realtime-boot-req-20261217-008.test.mjs`（SPEC-01）：冻结时钟开板后时钟仍在起点、时钟仍冻结可推进。
- 既有用例按新等法调整（护栏意图不变，等待方式换成共享解冻等待），涉及 10 个文件：
  - `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`（3 例正文修订：SC-03、SC-BUG-20261204-005-01、SC-REQ-20261211-001-01〔改名〕）
  - `scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`（1 例正文修订：SC-BUG-20261209-003-02；其余用例的 `f_waitSettled` 排空在 helper 层改 `expect.poll`）
  - `scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs`（2 例正文修订）
  - `scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs`（1 例正文修订：健康检查持续失败例；EXPECT-01 不冻结时钟，正文未动）
  - `scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs`（3 例正文不变，仅装配 helper 调用签名）
  - `scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs`（1 例正文不变，装配下沉共享 `i_ensureServer`）
  - `scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs`（1 例正文修订〔改名〕）
  - `scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs`（1 例正文修订〔改名〕）
  - `scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs`（2 例正文修订）
  - `scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs`（1 例正文修订〔改名〕）

### 用例影响与变更说明（2026-12-17 分析轮正式登记）

下表逐项登记受本单装配等待方式变更影响的既有用例。**12 例正文修订（第 1～12 行，含 4 例改名）即本单的「被修订的既有用例」，不登记为红灯用例**；它们的引用块留在各归属条目的 test-cases.md（方法名除第 3 行外均未变，各归属条目的引用块仍然可解析）。修订说明已同步写进 8 个归属条目的用例文档：REQ-20261206-002 的文档覆盖其文件内三例（同时承载 BUG-20261204-005 与 REQ-20261211-001 的归属用例），BUG-20261217-005 的文档覆盖其三例，其余见 BUG-20261211-008 / BUG-20261211-009 / BUG-20261209-003 / BUG-20261127-002 / BUG-20261204-006 / REQ-20261211-009 各自文档；第 13～16 行的 4 例只有装配 helper 变化、用例正文零改动，不触发用例保护检查，逐项列出仅为留档核查依据。第 17 行登记本单**新增用例**在合回前验证失败后的修订（2026-12-17 分析轮二轮）：新增用例不受用例保护检查约束，登记为如实留档与验证口径交代。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 1. REQ-20261206-002 SC-03「beta 模式缺省端口 7777」（正文修订） | `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · `testBetaDefaultPortIs7777` | 本单 SPEC-03。REQ-20261211-001 引入的「启动等待挂在 lite-timer 上、可虚拟驱动」护栏随拨动循环退役；本条的端口档规格（beta 缺省 7777、命令启动 8888）不变 | 两次不带端口的 serve（源码启动 / 命令启动）原靠「排空 → 拨 200ms → 排空」驱动退出 | 每次启动的「spawn + 等待退出」整体包进 `i_runServeOnRealClock` 解冻窗口（解冻先于 spawn），等待在真实时钟下走完；守护端口 7777/8888 断言一字不变。修订原因：本单改装配等待方式（README 要求 3），不是该条需求行为变化 | `node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` |
| 2. BUG-20261204-005 SC-BUG-20261204-005-01「缺省端口不继承启动环境里的 ATB_PORT」（正文修订） | 同上文件 · `testDefaultPortIgnoresInheritedAtbPortEnv` | 本单 SPEC-03。EXPECT-06a/06b 防线规格（缺省端口只由启动方式决定）不变 | 四次 serve（两种启动方式 × 两种注入端口）原靠拨动驱动 | 同第 1 行：四次启动各自包进解冻窗口；「7777/8888 不随环境 ATB_PORT 变化」断言一字不变 | 同第 1 行命令 |
| 3. REQ-20261211-001 SC-REQ-20261211-001-01（改名） | 同上文件 · `testServeWaitPollExhaustionErrorUnchanged`（原名 `testServeWaitDrivableByVirtualClock`） | 原题「serve 启动等待可虚拟驱动且轮询耗尽报错不变」改为「serve 启动轮询耗尽报错不变」：「可虚拟驱动」护栏随拨动循环退役（本单 SPEC-03）；25 次探测耗尽报「服务启动失败」的线上行为面保留，并成为本单 SPEC-05 的验证载体 | 25×200ms 启动轮询原靠拨动驱动推进 | spawn 与等待整体包进解冻窗口，轮询在真实时钟下走约 5 秒后非 0 退出；「非 0 退出 + 『服务启动失败』文案 + 恰好一次守护 spawn」断言不变。改名原因：驱动断言退役后原题不再成立，按新等法如实命名 | 同第 1 行命令 |
| 4. BUG-20261211-009 EXPECT-01「冻结时钟下 bin 装配冷启动 serve 完成且 CLI 正常退出」（正文修订） | `scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs` · `testFrozenClockServeBootCompletes` | 本单 SPEC-03 / SPEC-06。缺陷面（冻结装配顺序下 serve 冷启动不得挂死）不变 | 原等待 = 共享拨动驱动 + 20 秒守护竞赛兜底 | 装配 helper 的关闭等待换共享 `i_waitForServeClose`（冻结态自行解冻、退出后重冻结）；20 秒竞赛删除（真实定时器竞赛形态被 lint 清零，共享等待机制上不再可能因冻结挂死）；新增「等待返回后虚拟时钟冻结回用例起点」断言；code 0 与健康 200 带 PID 断言不变 | `node --test scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs` |
| 5. BUG-20261211-009 EXPECT-02「冻结时钟下重复调用 serve 复用现有实例即时退出」（正文修订） | 同上文件 · `testFrozenClockServeReuseExits` | 同第 4 行 | 首次冷启动等待原靠拨动驱动；第二次复用调用首轮探活即命中、不排定时器 | 首次等待换共享解冻等待；第二次调用保持裸 `waitForClose`（复用路径不排定时器、冻结态即时返回）；「code 0、stdout 报复用现有实例、健康 200」断言不变 | 同第 4 行命令 |
| 6. BUG-20261209-003 SC-BUG-20261209-003-02「命令模块下发serve仍为beta模式」（正文修订） | `scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` · `testCommandServeStaysBeta` | 本单 SPEC-03。下发 serve 的模式判定（beta）与端口档（缺省 7777 / 显式端口）规格不变 | 两次下发 serve（缺省档、显式档）原靠拨动驱动 + 手动 `t_unmock` 还原真实时钟 | 「下发 → 触发 spawn → 等待子进程落定」整体包进 `i_runServeOnRealClock` 窗口（解冻必须先于下发触发的 spawn，serve 首轮 200ms 睡眠才落原生透传）；文件内 `f_waitSettled` 的裸 `setImmediate` 排空在 helper 层改 `expect.poll` 等可观察条件；守护入口 / ATB_MODE / ATB_PORT 全部断言不变 | `node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` |
| 7. BUG-20261127-002 EXPECT-02「健康检查持续失败时 serve 应明确提示端口已有监听」（正文修订） | `scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` · `testClearReportWhenHealthKeepsFailing` | 本单 SPEC-03。报错文案规格（含端口、说明端口已有监听与健康检查未通过）不变 | 复探等待（10×250ms）原靠拨动逐轮推进 | spawn 与等待整体包进解冻窗口，复探在真实时钟下走约 2.5 秒；「可虚拟驱动」护栏退役；文案断言一字不变。同文件 EXPECT-01（首次探活失败后复用例）不冻结时钟、不经解冻窗口，正文未动 | `node --test scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` |
| 8. BUG-20261211-008 EXPECT-01「冻结 lite-timer 时钟下首次开板完成且页面就绪」（正文修订） | `scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs` · `testFrozenClockFirstOpenCompletes` | 本单 SPEC-03 / SPEC-06。缺陷面（冻结时钟下开板不得挂死）不变 | 原等待 = `f_openBoardGuarded` 20 秒守护竞赛包住 `i_openBoard` | 竞赛删除、直接 `await i_openBoard`（共享装配 `f_ensureServer` 在真实时钟窗口内启动 serve）；新增「开板完成后虚拟时钟冻结在用例起点」断言；页面就绪断言（#reqView 可见、轮询标题离开「连接中…」）不变 | `node --test scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs` |
| 9. BUG-20261211-008 EXPECT-02「冻结时钟下重复开板仍完成且页面就绪」（正文修订） | 同上文件 · `testFrozenClockReopenCompletes` | 同第 8 行 | 同第 8 行 | 同第 8 行（竞赛删除）；两次开板完成且页面就绪断言不变 | 同第 8 行命令 |
| 10. BUG-20261217-005 SC-02（改名） | `scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs` · `testSlowCliLoadStillAssembles` | 原题「SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃」改为「SC-02 CLI 模块慢加载时装配等待等到真实加载完成而非固定拍数放弃」：BUG-005 的「真实时间预算兜底」生产改动被本单回退（SPEC-05），等待语义变为解冻窗口内等到真实加载完成（SPEC-03） | CLI 入口慢加载注入（atb.mjs 空转 4000 次事件循环轮转）保留 | 断言改为「共享解冻等待等到退出、code 0、时钟冻结回用例起点、健康 200」；20 秒预算与放弃竞速随生产回退删除；防外溢围栏保留（已退出即零等待通过）。改名原因：「按真实时间兜底」描述的是已回退的生产预算，标题如实反映新等法 | `node --test scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs` |
| 11. BUG-20261217-005 SC-01（改名） | `scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs` · `testSlowGuardLoadStillBoots` | 原题「SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃」改为「SC-01 守护模块慢加载时 serve 等到就绪而非按预算放弃」（语义变化同第 10 行） | server.mjs 慢加载注入保留 | 同第 10 行（断言 code 0、时钟回起点、健康 200 带 PID、全程不抛装配失败） | `node --test scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs` |
| 12. BUG-20261217-005 SC-03（改名） | `scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs` · `testSlowCliLoadOpenBoardCompletes` | 原题「SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪」改为「SC-03 CLI 慢加载时开板等待等到真实加载完成且页面就绪」（语义变化同第 10 行） | CLI 慢加载注入保留；「拨动时代装配放弃会让在途 serve 外溢真实世界」的已知边界随新等法消失（页面装配拿不到 CLI 句柄、原本无法加防外溢围栏） | 20 秒竞赛删除、直接 `await i_openBoard`；新增「开板后时钟冻结在用例起点」断言；页面就绪断言不变 | `node --test scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs` |
| 13. BUG-20261204-006 SC-BUG6-QA05（正文不变） | `scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` · `testSigintShutdownKillsCronChild` | 本单 SPEC-03。SIGINT 关停语义（运行中的定时测试子进程被 SIGKILL 结束）不变 | 无——用例标题与正文零改动 | 仅文件装配 helper `f_openBoard` 的共享等待调用改签名 `i_waitForServeClose(cli)`（去掉失败消息参数）；用例正文未动、不在用例保护清单，逐项列出仅为留档核查 | `node --test scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` |
| 14. BUG-20261204-006 SC-BUG6-QA06（正文不变） | 同上文件 · `testShutdownDuringRerunEndsRerunProcess` | 同第 13 行 | 无 | 同第 13 行 | 同第 13 行命令 |
| 15. BUG-20261204-006 SC-BUG6-QA07（正文不变） | 同上文件 · `testShutdownWithoutActiveCronRun` | 同第 13 行 | 无 | 同第 13 行 | 同第 13 行命令 |
| 16. REQ-20261211-009（正文不变） | `scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` · `testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests` | 本单 SPEC-04。服务端定时器补做延后合回（全程零 /api/board 请求）的规格不变 | 无——用例标题与正文零改动 | 文件装配 helper `f_startBoard` 改用共享 `i_ensureServer`（传入独立项目根 + `ATB_REGISTRY` + `setup` 播种回调），删除自写端口预留、五门面装配与 60 拍驱动循环；「健康就绪、延后标记被补做清除、工作区清理与 dev 前进」断言一字未动；给 `server.mjs` 注入 lite-timer 的 register 钩子原样保留（归 REQ-20261212-004 移除范围） | `node --test scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` |
| 17. REQ-20261217-008 SC-01「冻结时钟开板后时钟仍在用例设定的起点」（本单新增用例，2026-12-17 分析轮二轮修订） | `scripts/tests/ui/board/serve-realtime-boot-req-20261217-008.test.mjs` · `testFrozenClockOpenBoardKeepsEpoch` | 本单 SPEC-01。验证面不变：开板完成后时钟仍在用例设定的起点、仍冻结可由测试推进、页面就绪作装配基线 | 原预期 2 断言 `liteTimer.t_pendingCount()` 为 0（解冻窗口不残留孤儿虚拟定时器）——该接口只在未发版的 litenvi-node 里，npm 版 1.2.0 没有，运行即报「liteTimer.t_pendingCount is not a function」 | 删去预期 2 断言及其行注释，后续预期编号顺延（原预期 3、4 改为预期 2、3），用例名与方法名不变，其余用例语义不动。修订原因：依赖了未发版接口，违反本单不依赖 litenvi 新接口的口径（README「依赖」节），合回前验证在 npm 版 litenvi-node 1.2.0 下报错；「解冻窗口不残留孤儿定时器」不再作为本单用例守护的验证面，只在本地链接新版 litenvi 的现场探针验证过（design.md 三点核实第 3 点） | `node --test scripts/tests/ui/board/serve-realtime-boot-req-20261217-008.test.mjs` |

**文件级核查结论（反查依据）**：本单删除的共享入口 `i_driveServeTicks`、`i_ASSEMBLY_REAL_BUDGET_MS`、`i_ASSEMBLY_TICK_CEIL`、`f_waitForServeClose` 已全仓检索（scripts/ 下），无残留调用方；生产环境变量 `ATB_SERVE_BOOT_REAL_BUDGET_MS` 同样无残留。新入口的全部调用方：`i_waitForServeClose` / `i_runServeOnRealClock` / `i_ensureServer` 仅被上表 8 个 bin 文件与 `scripts/tests/lib/lite-board.mjs`、`scripts/tests/lib/serve-clock.mjs` 引用；两个 `ui/board` 文件经 `i_openBoard` 走共享装配、不直接导入。清单外另有 5 个测试文件的 `setImmediate` 让路排空（confirm-multi-instance、dev-loop-fulltest-rerun-req-20261214-007、refine-autocommit-bug-20261125-001、ui/tasks 下 cron-rerun-paths 与 cron-rerun-timeout 各文件）与「等待 serve」无关，人工决定并入 REQ-20261212-004 处理，本单不改（design.md「lint 基线与分工」）。

**本轮实跑记录（2026-12-17 分析轮，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261217-008`）**：上表 11 个用例文件（10 个调整文件 + 新增用例文件）逐个 `node --test` 单跑全部通过，共 27 例 0 失败——serve-beta-mode 9/9、serve-command-module-mode 4/4、serve-boot-frozen-clock-009 2/2、serve-probe-recovery 2/2、cron-shutdown-paths 3/3、bin serve-assembly-slow-load 1/1、serve-guard-slow-load 1/1、deferred-mergeback 1/1、ui serve-boot-frozen-clock-008 2/2、ui serve-assembly-slow-load 1/1、serve-realtime-boot 1/1。全仓 `npm run lint` 基线实测 48 错 0 警：43 条在生产 `scripts/lib/*.mjs` 与 `scripts/server.mjs`（裸定时器迁移，REQ-20261212-004 范围）、5 条在清单外 5 个测试文件的裸 `setImmediate`（人工决定并入 REQ-20261212-004）；**本单改动涉及的文件（serve-clock.mjs、lite-board.mjs、10 个调整用例文件、新增用例文件）0 错 0 警**，本单未新增任何报错。全仓 lint 清零依赖 REQ-20261212-004 合入（该单迁移已在 `fix-timer` 分支完成并合入本单工作区，主仓 dev 合入以看板为准）。

**二轮实跑记录（2026-12-17 分析轮二轮，合回前验证失败修订后）**：环境确认为 npm 版 litenvi-node **1.2.0**（`node -p "require('./node_modules/litenvi-node/package.json').version"`，非本地链接；该版本 lite-timer 无 `t_pendingCount`，`t_mock` / `t_unmock` / `now` / `t_advanceMs` 及其余本单用到的 `t_` 接口均在——已对 litenvi-node 1.2.0 源码逐一核对，修订前全仓检索 `t_pendingCount` 仅新增用例 1 处使用，别处无未发版接口使用）。修订后的 11 个关联文件逐个 `node --test` 单跑**全部通过，共 27 例 0 失败**（分布同上轮：serve-beta-mode 9/9、serve-command-module-mode 4/4、serve-boot-frozen-clock-009 2/2、serve-probe-recovery 2/2、cron-shutdown-paths 3/3、bin serve-assembly-slow-load 1/1、serve-guard-slow-load 1/1、deferred-mergeback 1/1、ui serve-boot-frozen-clock-008 2/2、ui serve-assembly-slow-load 1/1、serve-realtime-boot 1/1）。`npm run lint` 本轮实测**全仓 0 错 0 警（退出码 0）**，本单改动文件自然 0 错 0 警——与上轮记录的 48 条基线差异来自 `fix-timer` 分支（REQ-20261212-004 开发分支）的裸定时器迁移提交（2dd1c0128）于 2026-12-17 20:24 随 merge 7b776d67f 合入本工作区，生产源码与清单外测试文件的迁移完成后基线清零；主仓 dev 合入以看板为准，本单不因基线变化增删任何文件。

**不新增而由既有用例覆盖的规格**：25 次探测耗尽报「服务启动失败」（serve-beta-mode 的 SC-REQ-20261211-001-01 保留）；慢加载不导致装配失败（BUG-20261217-005 的 SC-01/SC-02/SC-03 保留）；冻结时钟下冷启动与复用不挂死（BUG-20261211-008/009 用例保留）；关停路径与延后合回补做（BUG-20261204-006、REQ-20261211-009 用例保留）。

## 具体用例

### SPEC-01 `f_ensureServer` 改为「解冻 → 真实时钟启动 → 重新冻结」

##### SC-01 冻结时钟开板后时钟仍在用例设定的起点

先 `liteTimer.t_mock({ now })` 冻结在指定纪元，再 `i_openBoard` 开板（走 `f_ensureServer` 共享装配）。预期：开板完成后 `liteTimer.now()` 仍等于纪元（服务在真实时钟下启动，启动后把时钟冻结回用例起点——现状拨动循环在开板期间逐拍推进 200ms，开板后时钟已被拨走，此断言红灯）；时钟仍处于冻结态（`t_advanceMs(1000)` 推进后时刻恰为起点 +1000）；页面就绪（`#reqView` 可见、轮询标题离开「连接中…」）作为装配成功基线。登记时红灯（拨动循环把时钟拨走）；REQ-20261217-008 开发轮完成后转绿；2026-12-17 分析轮修订（删去依赖未发版 litenvi 接口的挂起数断言，见「用例影响与变更说明」第 17 行）后在 npm 版 litenvi-node 1.2.0 下复跑通过。

```code-ref-js
{
  "path": "scripts/tests/ui/board/serve-realtime-boot-req-20261217-008.test.mjs",
  "method": "testFrozenClockOpenBoardKeepsEpoch"
}
```

### SPEC-02 删除拨动循环（`scripts/tests` 下本单范围文件无裸系统定时器）

验证方式：`npm run lint` 对本单改动的文件 0 错误 0 警告（`serve-clock.mjs`、`lite-board.mjs` 与 10 个调整文件不再有裸 `setImmediate` / `setTimeout`；2026-12-17 实测通过，基线明细见「用例统计」）。全仓 lint 的其余报错（生产 lib/server 43 条与清单外 5 个测试文件 5 条）属 REQ-20261212-004 的迁移范围，不在本单验收内（详见 design.md「lint 基线与分工」）。

豁免专用用例：本规格是「删除实现」类验收，事实由静态检查直接判定（裸定时器 lint 规则逐文件报错清零），没有独立可断言的业务行为，专用用例无意义。

### SPEC-03 十个「等待 serve」用例文件按新等法调整

调整后各文件原护栏意图不变（等待可完成、断言落点不变），验证载体即「用例影响与变更说明」表第 1～12 行的 12 个被修订既有用例（第 13～16 行的 4 例只动装配 helper），逐例「原来靠拨动验证什么、改后靠什么验证」的详细对照另见 design.md 第 3 节。2026-12-17 全部单跑通过（见实跑记录）。

豁免专用用例：本规格的验证载体是被修订的既有用例，引用块留在各归属条目的用例文档；按 v2 口径「被修订的既有用例」不登记为红灯用例、不在本条目重复登记 code-ref-js 引用（重复登记会被当作新登记而要求红灯，与已全绿的现状矛盾）。

### SPEC-04 `deferred-mergeback-server-timer-req-20261211-009` 改用共享装配

由该文件既有用例（服务端定时器补做延后合回，全程零 `/api/board` 请求）单跑通过验证：世界装配与启动等待换 `i_ensureServer` 共享入口后，补做行为、内存 Git 合回断言、npm 替身闸门不变（见「用例影响与变更说明」第 16 行；2026-12-17 单跑通过）。

豁免专用用例：本规格的验证载体是该文件既有用例（归属条目 REQ-20261211-009，正文未动、引用块留在归属条目文档）；本单只把装配下沉到共享入口，没有新的可断言业务行为。

### SPEC-05 撤掉 BUG-20261217-005 的启动轮询真实预算

由既有用例覆盖：serve-beta-mode 的「serve 启动轮询耗尽报错不变」（SC-REQ-20261211-001-01）断言 `atb serve` 在守护持续不可达时以非 0 退出并报「服务启动失败」（25 次探测判定；2026-12-17 单跑通过）。`ATB_SERVE_BOOT_REAL_BUDGET_MS` 随预算代码一并消失：2026-12-17 全仓 `grep` 检索 scripts/ 下无残留；`eslint.config.mjs` 里 BUG-20261217-005 增加的一行经核对是保留用例的页面 `document` 全局声明（非定时器放行），随用例保留、不撤（与 README 要求 5 的开发核对更正一致，见 design.md 第 4 节）。

豁免专用用例：「环境变量与预算代码不再存在」由 `grep` 检索直接判定，轮询耗尽行为由既有用例承接（第 3 行），没有独立可断言的新业务行为。

### SPEC-06 装配等待等到命令退出才返回（无放弃路径）

新等法下装配等待不再设预算、没有「放弃」分支：等待即 `waitForClose`，退出码非 0 即装配失败，「等待放弃时在途 serve 外溢」的路径从机制上消失。由 SC-01 与 BUG-20261211-008/009、BUG-20261217-005 既有用例覆盖（2026-12-17 全部单跑通过）；BUG-20261217-005 用例的防外溢围栏保留（已退出即零等待通过），覆盖「门面还原前在途 serve 已收场」。

豁免专用用例：「无放弃路径」是共享装配的结构事实（等待原语只有 `f_unfreezeWindow` 包裹的纯 `waitForClose`，无预算、无竞速），由 SC-01 与第 4、5、8、10、11、12 行既有用例的等待路径承接，无独立可断言的新行为。
