# 设计 — REQ-20261217-008 看板装配等待改为「真实时钟下启动看板，启动后再冻结时钟」，去掉拨动循环

> 由 Agent 在 /dev 开发前补充，人可随时批注。方案口径以 README「最终口径」为准（人工确认，2026-12-17 第三次调整），本文记录实现落法、三点核实的实跑证据与十个文件逐例的调整对照。

## 背景

59 个测试文件在开板前冻结 lite-timer 时钟，`atb serve` 启动后半段停在一个 200 毫秒轮询定时器上（不拨不走），共享装配只能用「排空事件 → 拨 200ms → 再排空」的拨动循环等命令退出。拨动分不清命令在加载模块还是在轮询，高负载下拍数在加载期被烧光，全量测试 44 例误报「装配失败」；等待放弃时在途 serve 外溢真实世界（误重启开发者看板）。详见 README。

## 方案

### 1. 共享等待原语（`scripts/tests/lib/serve-clock.mjs`）

新增一个私有原语 + 两个入口，全部只依赖 lite-timer 现有接口（`t_mock` / `t_unmock` / `now` / `t_advanceMs`）：

- `f_unfreezeWindow(work)`（文件私有）：探测时钟是否冻结（`t_advanceMs(0)` 未冻结时抛错，经 Promise 链归结成布尔——既有口径）；冻结时先 `liteTimer.now()` 记下用例起点，`t_unmock()` 解冻，执行 `work()`（await），无论成败在 `finally` 里 `t_mock({ now: 起点 })` 重新冻结；未冻结直接执行 `work()`。解冻必须发生在 `spawn` 之前——lite-timer 的 `t_unmock` 会丢弃挂在冻结时钟上的未触发定时器，serve 自己排的 200ms 轮询定时器若在解冻前挂上虚拟时钟会被丢弃、命令挂死；先解冻再 spawn，serve 的定时器全部落在原生透传上（真实句柄），重冻结时它们已随命令退出全部完成。
- `i_mockServeClock(t)`：保留不变（进入虚拟时钟 + 收尾还原）。
- `i_waitForServeClose(child)`：改写为 `f_unfreezeWindow(() => liteChildProcess.waitForClose(child))`。签名去掉 `stderr` 参数（新等法没有「放弃时的失败消息」，装配失败由调用方按退出码报）。
- `i_runServeOnRealClock(work)`：新增导出（i_ 级，同项目测试共享），`f_unfreezeWindow(work)` 的具名入口。给自 spawn、拿不到子进程句柄的用例用（serve-beta-mode、serve-command-module-mode、serve-probe-recovery）：把「spawn + 等待退出」整体放进解冻窗口，窗口结束时钟回到起点。

删除：`i_driveServeTicks`、`i_ASSEMBLY_REAL_BUDGET_MS`、`i_ASSEMBLY_TICK_CEIL`、文件私有 `f_settleEvents`（setImmediate 排空）、`i_waitForServeClose` 内的拨动分支 / 20 秒真实预算 / 放弃时的 `setTimeout` 竞速。

### 2. 页面装配（`scripts/tests/lib/lite-board.mjs`）

- `f_ensureServer` 重写：探测冻结 → 记起点 → 解冻 → 装配门面（lite-http / lite-server / lite-child_process / lite-fs / git / node / os 命令集 / liteProcess，顺序与既有相同）→ 调用方 `setup` 播种（独立项目根用）→ 真实时钟 spawn `atb serve` → `await liteChildProcess.waitForClose(child)` → 退出码非 0 抛装配失败（报错文案沿用）→ 取实际绑定端口推 `f_PORT` / `f_ORIGIN` → `finally` 里重冻结。
- `f_waitForServeClose` 整个删除（拨动分支随删，lite-board.mjs 127 行的裸 `setTimeout` 竞速随之消失）；浏览器打开（`f_liteBrowser.t_open`）从 `f_ensureServer` 挪回 `i_openBoard`，装配入口不再开页面。
- 新增导出 `i_ensureServer(t, provided)`（i_ 级）：`provided = { projectRoot = i_PROJECT_ROOT, env = {}, setup = null }`。「只启动一次」标记从布尔 `f_booted` 改为按项目根区分的 Map，页面用例与独立项目根的命令行用例互不干扰；`env` 并入 spawn 环境（独立项目根可传 `ATB_REGISTRY` 等扩展）；`setup` 在门面 t_mock 之后、spawn 之前执行（独立项目根在此写夹具）。返回 `{ port }` 供调用方观测。
- 页面用例零改动：`i_openBoard` 内部先调 `f_ensureServer(i_PROJECT_ROOT)` 再走既有逐例流转；59 个冻结时钟文件「先冻结、再开板」的写法不变，开板返回时时钟已回到各自起点。

### 3. 十个文件的调整对照

README 第 3 条点名的 8 个 bin 文件，加上 `ui/board` 下两个用守护竞赛包裹开板的文件（它们的裸 `setTimeout` 竞赛属 SPEC-02 的清零范围，且新等法下共享装配不再可能因冻结挂死，守护竞赛失去保护对象）：

| 文件 | 原来靠拨动验证什么 | 改后靠什么验证 |
| --- | --- | --- |
| `serve-beta-mode-req-20261206-002` | REQ-20261211-001 护栏：serve 的启动等待挂在 lite-timer 上（推进即退出、不推进即挂） | 该护栏随等待机制变更退役；保留核心业务断言（beta 缺省 7777 / 默认 8888、不继承环境 ATB_PORT、轮询耗尽报「服务启动失败」）。两次/四次 serve 各自包进 `i_runServeOnRealClock` 窗口，等待在真实时钟下自然完成（约 1～5 秒） |
| `serve-command-module-mode-bug-20261209-003` | 同上（缺省端口下发的 serve 驱动退出） | 同上：下发 + 等待子进程落定包进解冻窗口；守护入口 / 模式 / 端口断言不变。`f_waitSettled` 的 setImmediate 排空改 `expect.poll`（等可观察条件，无裸定时器） |
| `serve-boot-frozen-clock-bug-20261211-009` | 冻结态先于 spawn 的装配顺序下 serve 不挂死（拨动等待把挂死转成断言红灯） | 同场景仍成立：共享 `i_waitForServeClose` 在冻结态自行解冻启动、返回后时钟已回到起点；20 秒守护竞赛删除（真实定时器被 lint 清零且共享等待不再可能因冻结挂死；若共享等待回归成挂死，由运行器按文件预算判负） |
| `serve-probe-recovery-bug-20261127-002` | 复探等待（10×250ms）可虚拟驱动 | 报错文案护栏保留（端口已有监听 + 健康检查未通过）；复探在解冻窗口内真实走约 2.5 秒，「可虚拟驱动」护栏随等待机制变更退役 |
| `cron-shutdown-paths-bug-20261204-006` | 冻结装配顺序下 serve 启动不挂死（借 i_waitForServeClose） | 调用签名改为 `i_waitForServeClose(cli)`，共享等待自行解冻；关停路径断言全部不变 |
| `deferred-mergeback-server-timer-req-20261211-009` | 自写 60 拍驱动等待 serve 退出 | 改用 `i_ensureServer` 共享装配（传入独立项目根 + `ATB_REGISTRY` + `setup` 播种回调），删除自写端口预留、门面装配与 60 拍循环；补做合回断言不变 |
| `serve-assembly-slow-load-bug-20261217-005`（bin） | 慢加载下真实预算兜底不放弃（BUG-005 修复面） | 慢加载注入保留，装配在解冻窗口内等待到 CLI 真实加载完成；断言改为「真实时钟等待不设预算、加载完成即成功」；防外溢围栏保留（已退出即零等待） |
| `serve-guard-slow-load-bug-20261217-005`（bin） | 同上（守护进程侧慢加载） | 同上 |
| `serve-boot-frozen-clock-bug-20261211-008`（ui/board） | 冻结时钟下开板不挂死（20 秒守护竞赛兜底） | 冻结开板场景不变，开板由共享装配解冻完成；守护竞赛删除（理由同 009 行） |
| `serve-assembly-slow-load-bug-20261217-005`（ui/board） | 慢加载下开板不放弃（页面面） | 慢加载注入保留，开板等待在解冻窗口内真实完成；守护竞赛删除，断言改为「开板完成且页面就绪」 |

### 4. BUG-20261217-005 生产改动回退（SPEC-05）

- `scripts/atb.mjs`：启动轮询恢复为只按 25 次探测判定（`for (let i = 0; i < 25; i++)`），按 BUG-20261217-005 提交（8336e2fec）反向还原——真实预算分支、`ATB_SERVE_BOOT_REAL_BUDGET_MS` 环境变量、`Date.now()` 计量与守护进程已死观测（`daemonGone`，同为该提交引入）一并删除；报错文案不变。冻结时钟下的既有用例由解冻窗口覆盖，真实时钟下 25×200ms 与线上行为一致。
- `eslint.config.mjs`：BUG-20261217-005 在此文件只加了一行页面用例的 `document` 全局声明（`ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs`）。该行不是定时器放行、而是保留用例的页面回调实际需要，撤掉会报 `no-undef`——因此不撤，随保留的用例继续生效。README 所说「对应的放行」按此落定。

### 5. 放弃路径（SPEC-06）

新等法没有放弃分支：等待即 `waitForClose`，退出码非 0 即装配失败，「等待放弃时在途 serve 外溢」的路径从机制上消失。BUG-005 用例的防外溢围栏（`f_fenceOutstandingCli`）保留为兜底：已退出即零等待通过，异常在途时解冻时钟等它退出再还原门面。

## 三点核实（实跑证据，2026-12-17）

探针 `/tmp/probe-req008/probe.mjs` 复刻新等待完整时序（内存世界 + 冻结在 `2026-11-25T10:00:30Z` → 解冻 → 真实 spawn `atb serve` → `waitForClose` → 重冻结 → 冻结态观察 2.5 秒 → 冻结态再次 serve），实测输出：

1. **服务启动是否留下常驻真实定时器**：`server.mjs`、`cron-tasks.mjs` 无模块加载期创建的定时器（定时器都在函数内：请求处理的空闲补做 0ms unref、确认进度节流、关停强退兜底、cron 到期检查自排链）。实跑：serve 真实耗时 404ms 退出（code 0）；重冻结后等 2.5 秒真实时间，健康接口仍 200、`liteTimer.now()` 停在起点不动——cron 自排链（真实定时器）在冻结窗口外继续自转，不触碰虚拟时钟、不破坏冻结稳定性。**成立。**
2. **服务启动期时间戳是否参与与「现在」的比较**：`health.startedAt` 为真实启动时刻（`2026-12-17T10:21:39Z`）；冻结态（虚拟 2026-11-25）再次 `atb serve` 走「复用现有实例」退出 code 0——「版本过旧」判断比的是磁盘代码 mtime（lite-fs 与真实盘都用全局 `Date`，恒真实时钟）对 startedAt，两侧同轴且磁盘更旧，不会因「时钟跳回过去」误判重启；`SERVER_STARTED_AT` 的另一处消费（启动时清理废弃清理任务）只在启动期真实时钟窗口执行一次。**成立。**
3. **解冻再冻结之间是否丢弃用例已创建的定时器**：解冻前挂起虚拟定时器数为 0（页面用例只 `t_mock` 不预排；deferred-mergeback 冻结后只做同步播种），重冻结后挂起数也为 0（serve 自己的定时器全走原生、已随退出完成），重冻结后 `t_advanceMs(1000)` 推进语义正常。**成立。** 边界：解冻窗口内只能有「服务启动」这一件事——如果未来有用例在冻结后、开板前排了需要触发的虚拟定时器，解冻会把它丢弃，这个约束已写进 serve-clock 注释。
   **验证口径更正（2026-12-17 分析轮二轮）**：本点的「挂起数」观察用的是 lite-timer 的 `t_pendingCount` 查询，该接口只在未发版的 litenvi-node 里、npm 版 1.2.0 没有——「解冻窗口不残留孤儿定时器」这一结论只在本地链接新版 litenvi 的现场探针验证过，**不作为本单用例守护**：本单新增用例的对应断言已删去（test-cases.md「用例影响与变更说明」第 17 行），本单用例守护的是「开板后时钟仍在用例起点、仍冻结可由测试推进、页面就绪」。

## 风险与边界

- **解冻窗口必须先于 spawn（实测教训）**：`serve-command-module-mode` 的下发场景初版只把「等待 done」放进窗口、下发仍在冻结态，serve 子进程首轮 200ms 睡眠挂上冻结时钟后被 `t_unmock` 丢弃、命令挂死——HTTP 下发触发的 spawn 也必须在窗口内（「下发 → spawn → 等待退出」整体成窗口）。直 spawn 场景（spawn 后同同步块进入等待，如 serve-boot-frozen-clock 的 f_serveWorld）时序上解冻（微任务级）早于 atb.mjs 磁盘加载完成（毫秒级），安全；这是共享等待对调用方时序的硬约束，已写进 serve-clock 文件头。

- **lint 基线与分工**：当前分支（fix-timer）`npm run lint` 基线 67 条错误，其中约 64 条在 `scripts/lib/*.mjs`、`scripts/server.mjs` 与清单外测试文件（裸定时器迁移），属 REQ-20261212-004 范围，本单不碰。本单验收口径：本单改动涉及的文件（2 个 lib + 10 个用例文件 + 新增用例）0 错误 0 警告，且不新增任何报错；全仓 0 错误需 REQ-004 合入后达成。清单外另有 5 个测试文件的 `setImmediate` 让路排空（confirm-multi-instance、dev-loop-fulltest-rerun、refine-autocommit、cron-rerun-paths、cron-rerun-timeout）与「等待 serve」无关，**并入 REQ-20261212-004 处理（人工决定 2026-12-17）**，本单不改。
- **守护竞赛的判负时变慢**：删除 20 秒守护竞赛后，若共享等待将来回归成挂死，判负从 20 秒变成运行器文件预算强杀（全量运行有预算机制），单跑会挂死到人工停止——护栏仍失败、只是呈现变慢，已在调整对照里逐例记录。
- **真实等待的耗时**：解冻窗口内的等待是真实时间（冷启动约 0.5～2 秒；轮询耗尽路径约 5 秒；复探失败约 2.5 秒），比拨动循环慢，但消除了误报与外溢，且这些用例单跑、不全量。
- **时钟一致性边界**：解冻到重冻结之间只有服务启动，没有用例业务；页面用例在开板前只 `t_mock` 不预排虚拟定时器（三点核实第 3 点）。用例收尾的 `t_unmock` 幂等不受影响。
- **不碰的边界**：不改 `scripts/lib/*.mjs`、`scripts/server.mjs` 的定时器导入，不删任何测试文件头部的 register 注入钩子（REQ-20261212-004）；`deferred-mergeback` 头部给 `server.mjs` / `cron-tasks.mjs` 注入 lite-timer 的 register 钩子原样保留。

**开源选型（REQ-20260909-015）**：本单不引入新依赖，只复用 litenvi-node 既有门面接口，无需 licenses.md。

## 上报拦截记录（2026-12-17，待人工裁决）

两次上报（初次认领与重新认领后）均被看板「用例保护检查」拦下，原文：

> 用例保护检查未通过：发现 12 个已确认测试用例被修改或删除，已拦下上报。
> 已修改的用例：
> - 用例「SC-03 beta 模式缺省端口 7777」 scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
> - 用例「SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT」 scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
> - 用例「冻结时钟下 bin 装配冷启动 serve 完成且 CLI 正常退出」 scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs
> - 用例「冻结时钟下重复调用 serve 复用现有实例即时退出」 scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs
> - 用例「SC-BUG-20261209-003-02 命令模块下发serve仍为beta模式」 scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs
> - 用例「健康检查持续失败时 serve 应明确提示端口已有监听」 scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs
> - 用例「冻结 lite-timer 时钟下首次开板完成且页面就绪」 scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs
> - 用例「冻结时钟下重复开板仍完成且页面就绪」 scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs
> 已删除的用例（含整文件删除、用例改名）：
> - 用例「SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃」 scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs
> - 用例「SC-REQ-20261211-001-01 serve 启动等待可虚拟驱动且轮询耗尽报错不变」 scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
> - 用例「SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃」 scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs
> - 用例「SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪」 scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs
> 已确认的用例指认领那一刻测试文件里已有的每个用例（标题加正文），以认领时留存的版本为准；新增用例和用例之外的辅助代码调整不受此检查限制。
> 两条处理路径：1. 将上述用例恢复到认领时的版本，再重新上报；2. 用例确需变动时，交回 AI 分析阶段修订后再继续开发。

事实补充：第一次上报后已走路径 2（return-analysis 交回分析 → 人工移入计划 → 重新认领），重新认领后的用例快照已是修订后版本，拦截清单与第一次逐字相同——机制的确认版本基准不随重新认领刷新（推测锚定在用例最初被确认登记的历史版本）。已 `hold declare` 待人工裁决解锁口径（在归属条目 test-cases.md 重新登记修订后正文，或为该机制建条目修订记录豁免通道）。开发、复测与验证全部完成且全绿，未再改动这些用例。
