# 测试用例 — BUG-20261204-006 定时测试终止或服务重启后遗留测试子进程，重跑无超时

## 用例统计

新增 3 个红灯用例，按预期行为分组：EXPECT-01 × 1（SC-BUG6-01）、EXPECT-02 × 1（SC-BUG6-03）、EXPECT-03 × 1（SC-BUG6-06，同时内嵌 EXPECT-04 关心的落账口径回归断言）；EXPECT-04 为回归保持性质，不设专用红灯用例（本节下方说明）。三个用例都是本轮（run-20261204-191003-9fe8）新登记——领取时条目尚无用例文档；上一轮停放现场留下的两个测试文件（SC-BUG6-03 / SC-BUG6-06 所在文件）此前未登记过引用块，本轮一并登记并实跑确认红灯。

文件分区与入口（atb/no-undeclared-entry-in-test 口径）：

- `scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs`（bin 分区）：真实调用 package.json `bin` 声明的 `atb` 命令（`spawn('atb', ['serve'])`，命令经 scripts/tests/lib/installed-atb.mjs 的 `i_installedAtbEnv` 安装到 PATH）。helper 链：`i_installedAtbEnv` → 本文件内 `f_freePort` / `f_request` / `f_openRunningCron` / `f_processExists`。环境边界经 litenvi-node：lite-fs（内存卷）、lite-http / lite-server（进程内回环）、lite-child_process（命令替身与调用账本）、lite-process（进程存活观测）；npm 是用户命令替身（只记录 pid 与退出信号，不返回业务结果），不替换归属、终止、落账等自研业务步骤。
- `scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs`（bin 分区）：入口同上（spawn `atb serve`），helper 链同上（另一份自包含副本，不跨测试文件导入）。
- `scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs`（ui 分区）：真实执行启动约定 `scripts/atb.mjs serve`（经 lite-board 装配 spawn `atb serve`）并经浏览器导航到首页 `http://127.0.0.1:{port}/?project=/mock/project`（i_openBoard 内 `page.goto` + `#reqView` 就绪等待）。helper 链：`i_openBoard`（scripts/tests/lib/lite-board.mjs）→ `i_installedAtbEnv`；首跳页面即看板首页。环境边界：npm 用户命令替身交付受控首轮 TAP；重跑的 `node --test` 不打桩，交给内置虚拟测试运行器真实执行挂住用例（挂住文件放真实临时目录并经 `sourceDirectories` 排除出内存卷）；时钟经 node:module register 钩子向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定，虚拟时钟以「每次重跑实际启动时刻」为基准推进，覆盖「未到时限 / 到时限 / 第二轮超时」三个时点，无裸睡眠；`ATB_CRON_TICK_MS=170` 只压缩到期轮询节奏（170 不整除重跑时限，到期收口与轮询 tick 错开同刻，见上方「用例修订」）。

运行命令（每个文件一条，修复前预期全部红灯，红灯点位见各用例说明）：

```bash
node --test scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs
node --test scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs
node --test scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs
```

lint 命令：`npx eslint <上述三个文件> --max-warnings 0`（本轮实跑 0 错误 0 警告）。三个用例 2026-12-04 在修复前的代码上实跑确认：均为 node:assert 断言失败（`code: 'ERR_ASSERTION'`、退出码 1），非加载失败、取消或超时。续跑复核（run-20261204-214026-5831）：停放工作区已有开发实现，上述三条命令逐条实跑全部通过（SC-BUG6-01 / SC-BUG6-03 / SC-BUG6-06 各 1 例绿，SC-BUG6-06 连续三跑稳定），工作区 `npm run lint` 0 错误 0 警告。

用例影响（既有用例核查）：本单三处修复都是「只加不改」——给定时测试子进程补独立进程组与整组终止、给重跑补超时；不改任何既有落账口径，核查后没有需要修订的既有用例。已核查与本单执行面相邻的既有用例：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs`、`cron-run-failure-req-20261030-001.test.mjs`、`cron-run-now-req-20261130-004.test.mjs`、`cron-coverage-duration-req-20261203-003.test.mjs`（定时测试正常路径回归，对应 EXPECT-04）、`scripts/tests/ui/tasks/verify-async.test.mjs` 与 `scripts/tests/bin/tasks/service-lifecycle.test.mjs`（确认测试关停清理与服务关停回归，对应 EXPECT-02 不误伤既有面）。它们的断言不受本单影响，随开发阶段 `npm test` 全量回归，本单不重复登记护栏用例。

用例修订（run-20261204-214026-5831，开发交回分析续跑）：开发实测 SC-BUG6-06 在「未到时限不得提前结束」处失败（挂住进程提前被结束）。归属判定：读工作区实现 `f_runNodeTest`（scripts/lib/cron-tasks.mjs），时限定时器与重跑子进程 spawn 同步注册——计时起点是「该次重跑实际启动时刻」，符合 README EXPECT-03「单个文件的重跑超过时限」的口径（时限属于单次重跑本身），实现不需要改；是**用例的时钟基准假设有误**——用例以「初始推进 61 秒结束后的当前虚拟时钟（10:01:31）」为隐式基准，而重跑在触发分钟 10:01:00 的到期结算内就已启动，比该基准早约 31 秒，导致「时限−1 秒」的推进越过了实际到期点。修订动作：只改时钟推进与测试装配、不改任何断言——推进基准改为每次重跑 spawn 回调里读取的虚拟时钟（`rerunStarts`，即实现定时器的真实起点）；轮询节奏 `ATB_CRON_TICK_MS` 从 100 改 170（170 不整除 10 分钟时限，重跑到期收口不再与轮询 tick 同刻——sinon 同刻时后注册的定时器先派发，同刻会让超时落账后的空闲任务在同一推进窗口被 cron 另起新运行，混入「最多两轮」的进程计数）。引用块 path 与 method 未变，仍为领取时登记的两个文件三个具名用例；修订后三条用例在停放工作区实测全绿（实现已在），见下方运行命令记录。

能力缺口（GAP）说明：litenvi-node 0.1.0 的进程门面不模拟进程组语义（信号投递按 pid 精确匹配、负号 pid 不支持），「孙进程及以下被整组结束」无法在内存世界黑盒断言。三个用例改断言可观测的等价事实（spawn 调用账本里的 `detached` 独立进程组选项、直接子进程被 SIGKILL 结束、超时收口落账）；孙进程级最终效果属真实 OS 行为，按 README 验收条件由人工在真机按复现步骤各核验一次（EXPECT-01 / EXPECT-02）。缺口细节与 litenvi-node 需求草案素材记录在 design.md「方案」节，是否向 litenvi-node 提需求由人工决定。

## EXPECT-01 人工终止时整组结束

人工终止运行中的定时测试后，本轮拉起的所有进程（直接子进程、`node --test` 及其再拉起的下层测试进程，即整棵进程树）全部结束，进程列表不留残余；账本按现有口径记 `aborted`、摘要「已人工终止：…」，不把任何用例计为通过（回归保持）。

验收条件：

1. 全量测试或重跑运行中点「终止」，2 秒内进程列表查不到本轮定时测试拉起的任何 `node --test` / `npm test` 进程（孙进程级效果属真实操作系统行为，开发完成后需按复现步骤场景二人工在真机核验一次）。
2. 账本该轮记录 `status = aborted`、含「已人工终止」摘要；测试通过 / 失败计数不被改写。
3. 终止后服务仍正常，可再次手动触发新的运行。

##### SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口

经真实 `atb serve` 启动看板，公开接口创建定时任务并手动触发一次运行，npm 替身挂起模拟未跑完的全量测试。先断言基线（服务与子进程存活、账本 running），再断言本轮 `npm test` 的 spawn 调用带独立进程组选项（`detached`，经进程门面公开调用账本 `t_calls` 观测——没有独立进程组，终止只能杀掉一层，这是现场遗留孤儿的机制根源）；然后调用人工终止接口，断言直接子进程被 SIGKILL 结束、账本记 `aborted` 且摘要「已人工终止」、用例计数不被改写，最后断言终止清账后可再次手动触发。红灯点位：当前 spawn 选项没有 `detached`（实际 `undefined`），断言 `detached === true` 失败——进程组机制缺失即 EXPECT-01 未实现的可观测事实。

```code-ref-js
{"path":"scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs","method":"testAbortEndsCronProcessTree"}
```

## EXPECT-02 服务关停时整组结束

看板服务收到关停信号（SIGINT / SIGTERM——重启、停止、Electron 壳退出都走这条路）时，运行中的定时测试子进程被一并结束，不留孤儿；服务自身正常退出、端口释放（既有行为回归保持）。

更正登记时的一处说法：登记文里写「下次启动的账本仍按现有口径标记为 interrupted」——经核实定时测试账本并没有这样的启动恢复逻辑（核验 / 确认测试任务有，定时测试没有）；服务被杀时也来不及落账。本单的预期只到「进程被整组结束」为止；关停后账本遗留的 `running` 记录现状是阻塞后续触发、需人工点「终止」清账，是否要在重启时自动标记 interrupted 属待确认扩展，记入 design.md「风险与边界」，不写入本单预期。

验收条件：

1. 定时测试运行中向服务进程发 SIGTERM，服务退出后进程列表查不到遗留的定时测试测试进程（孙进程级效果同上，真机核验）。
2. 服务退出、原端口可重新绑定（既有行为不变）。

##### SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束

经真实 `atb serve` 启动看板，公开接口创建定时任务并手动触发一次运行，npm 替身挂起。基线断言服务进程与定时测试子进程都存活、账本 running；随后向健康接口返回的服务 PID 发 SIGTERM（真实重启 / 停止 / Electron 壳退出走的信号路径）。预期服务自身退出、原端口可重新绑定（既有行为回归），且运行中的定时测试子进程随服务关停一并结束。红灯点位：关停后定时测试子进程仍存活（`f_processExists` 为 true），断言「应已结束」失败——关停清单不含定时测试子进程即 EXPECT-02 未实现的可观测事实。

```code-ref-js
{"path":"scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs","method":"testShutdownEndsCronChild"}
```

## EXPECT-03 失败重跑有超时

单个文件的重跑超过时限后被视为「未取得结果」：挂住的重跑子进程被结束，该轮沿用现有口径处理（相关用例按仍失败处理、摘要记「第 N 轮重跑未取得结果」）；两轮重跑都有时限，整轮最终正常落账结束，不再永久停在 `running`。时限建议 10 分钟，与仓库既有「整个测试文件一次运行」的超时上限同值（`scripts/lib/case-coverage.mjs` 的 600_000ms），取值见 design.md「方案」。

验收条件：

1. 未到时限不得提前结束重跑、不得提前判超时（正常偏慢的重跑不受影响，衔接 EXPECT-04）。
2. 超时后：挂住的重跑进程被结束；该用例不计为通过、保留首轮错误信息；摘要含「重跑未取得结果」口径；最多两轮后整轮落账结束（`failed`），摘要与自动提 Bug 沿用既有口径。
3. 落账结束后不留残留进程。

##### SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程

真实页面 + 生产前后端：首轮 npm 替身交付一条无法归属的失败 TAP（进入重跑），重跑目标文件里的用例真实执行且挂住不退出（保活定时器 + 永不 resolve，文件放真实临时目录）。虚拟时钟推进到触发分钟后，以每次重跑实际启动时刻（spawn 回调里读取的虚拟时钟，即实现里时限定时器的真实起点）为基准依次推进到 基准+时限−1 秒、再过 2 秒、第二轮基准+时限（第二轮不再多推余量，避免落账后空闲任务被 cron 同窗另起新运行干扰计数），依次断言：重跑子进程以独立进程组启动（`detached`，EXPECT-01 机制面在重跑阶段的落点）；未到时限不提前结束重跑、不开始下一轮；到时限后挂住的重跑进程被结束；第二轮同样超时收口且最多两轮；整轮落账 `failed` 而非永久 running；落账口径保持既有事实（首轮退出码与 TAP 计数不改写、`rerun.rounds = 2`、不把挂住的用例计为通过、保留首轮错误、摘要含两轮「重跑未取得结果」且不写成「已人工终止」）；自动提 Bug 沿用既有口径（恰一条 Bug、记录首轮错误、账本关联单号）；全局面板摘要可见「重跑未取得结果」说明。红灯点位（登记时）：当前重跑没有任何时限——先在「spawn detached」断言处红（机制缺失），修复进程组机制后继续在「超过时限挂住的重跑进程应被结束」处红（超时缺失），两处都转绿才算覆盖本条预期。

修订记录（run-20261204-214026-5831，开发交回分析续跑）：实现计时起点核实为「该次重跑实际启动时刻」（`f_runNodeTest` 里时限定时器与 spawn 同步注册），符合 EXPECT-03 口径，实现不改；用例基准假设有误（以初始推进结束后的当前时钟 10:01:31 为隐式基准，比重跑实际启动晚约 31 秒，「时限−1 秒」推进越过实际到期点）——修订推进基准为重跑 spawn 时刻、轮询节奏改 170ms 错开同刻，全部断言一字未动，实测在停放工作区转绿。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs","method":"testRerunTimeoutEndsHungProcess"}
```

## EXPECT-04 正常路径不受影响

不涉及挂住进程的既有行为与改动前一致：全量测试通过、无重跑的运行；重跑在时限内完成的运行。摘要、通过 / 失败计数、重跑轮次记录（`rerun` 字段）、自动提 Bug 行为均不变。

验收条件：

1. 全量通过的运行：账本 `ok`、摘要与计数与改动前一致，不出现「重跑未取得结果」。
2. 重跑在时限内完成（无论转通过还是仍失败）：按现有口径落账，「未取得结果」说明不出现。

豁免专用用例：EXPECT-04 是「行为不变」的回归保持预期，当前代码本来就满足，不存在能红的新断言（红灯门槛只登记未实现的新行为）；其回归覆盖由三部分承担——SC-BUG6-06 内嵌的落账口径断言（首轮计数、退出码、自动提 Bug 不因超时机制改变）、SC-BUG6-01 内嵌的终止口径回归断言（aborted 摘要、计数不改写、终止后可再触发），以及「用例影响」一节核查过的既有定时测试用例（cron-run-trigger / cron-run-failure / cron-run-now / cron-coverage-duration）随开发阶段全量 `npm test` 回归。
