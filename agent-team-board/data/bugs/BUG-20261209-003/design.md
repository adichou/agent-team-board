# 设计 — BUG-20261209-003 看板与它启动的命令是否同模式没有用例保护：beta 看板经命令模块启动的命令走哪个入口、算哪种模式无人验证

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261206-002（引入 beta/默认双模式）。双模式让“入口路径决定模式”第一次有了业务含义，但该需求的用例只覆盖终端启动这一侧，看板自己启动命令的一侧没有跟上。

## 根因分析

这是用例缺口，不是实现缺陷。2026-12-09 读代码确认的现状（未实跑验证）：

- **命令模块**（`scripts/server.mjs`，`POST /api/cli/run`）：`argv = [ATB_CLI_ABS, ...tokens, ...args, '--dir', root]`，用 `liteChildProcess.spawn(process.execPath, argv, { cwd: root })` 启动。`ATB_CLI_ABS` 是 `new URL('./atb.mjs', import.meta.url)`，即服务脚本同目录的入口。
- **环境**：`spawn` 没有传 `env`，子进程完整继承服务进程的环境，包括 `serve` 传进来的 `ATB_MODE` 和 `ATB_PORT`。
- **模式判定**（`scripts/lib/launch-mode.mjs`）：只看入口脚本真实路径是否在 `node_modules` 内，以及有没有 `--via-wrapper` 标记；不读环境变量 `ATB_MODE`。所以命令模块启动的 `atb.mjs` 与服务同路径，判定结果必然相同。
- **自动派发**：调度器的 `atbCliPath` 取 `ATB_CLI_ABS`，同一个路径。

结论：现状下不会出现“看板是 beta、它启动的命令是默认模式”。缺的是把这几点固定下来的用例。

## 方案

2026-12-10 分析轮定案：本单是护栏单——只新增用例、不改业务代码。用例断言现有正确行为，登记时全绿，按「护栏用例不登记、登记用例必须红灯」的口径（REQ-20261124-002），回执声明本单没有红灯用例，待人工核对后再转开发核对。

### 观测通道（公开入口 + 环境边界账本）

- **命令模块下发**：看板公开接口 `POST /api/cli/run?project=<根>`，执行结果经 `GET /api/cli/run-status` 独立读取（退出码、stdout 是真实命令输出，不是下发回包的回显）。
- **启动参数与环境**：litenvi 虚拟子进程账本（`mgr.command('node').t_onRun`）记录服务端 spawn 的 argv 与 env——argv 首位即入口脚本路径，env 即显式传递的环境。「命令模块子进程完整继承服务环境（spawn 未传 env）」没有直接的账本可见形态，由公开行为间接观察：serve 子进程沿用继承的非缺省 `ATB_PORT` 复用运行中的看板实例（EXPECT-05）。
- **serve 模式与端口决策**：serve 子进程是真实执行的虚拟进程，它传给守护进程的 `ATB_MODE` / `ATB_PORT` / 守护进程入口经账本观察；该守护进程 spawn 命中即拦截（不真绑端口）。显式端口档由**宿主侧**起内存健康闸门（真实空闲端口）应答 serve 的探活，让 serve 走完正常启动路径；拦截回调本身只记账发信号、不创建闸门——拦截回调运行在下发子进程的执行上下文里，在其中创建的闸门会被登记进该子进程的运行态资源集，子进程要等闸门关闭才能结束、闸门又在等子进程落定，互相等待形成挂起（2026-12-10 实测定位）。缺省 7777 档不起闸门，serve 探活失败后自然退出，退出码不参与断言。
- **回执 CLI 路径**：`GET /api/dispatch/settings` 公开接口的 `atbCli` 字段（与派发提示词构造用的 `atbCliPath` 同一来源），断言其等于看板自身 `scripts/atb.mjs` 绝对路径且文件真实存在。

### 用例落点与装配

- 新文件 `scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`（bin 分区：beta 看板经源码入口 `node scripts/atb.mjs serve`——package.json 声明入口文件——以宿主终端工具启动；默认模式看板经安装形态 `atb serve` 命令启动；各用例均有宿主发起或声明入口的进程驱动）。原排查要点里的「命令模块测试目录 scripts/tests/ui/commands/」不采用：该目录是浏览器用例分区，本单不驱浏览器，按入口分区口径落 bin。
- 世界装配沿用 REQ-20261206-002 用例（`serve-beta-mode-req-20261206-002.test.mjs`）：宿主钩子夹具、安装形态源码根（`node_modules` 布局，`atb.mjs` / `server.mjs` 为真实副本——模式判定按 realpath 认 `node_modules` 段，符号链接回仓库会误判 beta；`lib` / `web` / `node_modules` 链接回真实仓库）、lite 门面 mock（fs / http / server / child_process / process）。
- 环境要点照搬既有口径：beta 看板不带端口启动时，调用前从测试进程环境剔除 `ATB_PORT` / `ATB_MODE`（mock 世界环境与测试进程单轨同源，覆盖只能改值不能删键——BUG-20261204-005 EXPECT-06 同款剔除），缺省端口才能按 beta 档取 7777。
- 不改动既有测试文件。既有用例经逐项核查无受影响项（核查范围与理由见 test-cases.md 影响说明表）。

### 已知边界（如实记录，不虚构覆盖）

- **mock 世界 spawn 未传 env 时子进程环境走世界单轨**（litenvi `i_commandContext().env = f_world.env`，不继承发起进程的环境视图）：生产上命令模块子进程完整继承看板服务的 `ATB_MODE` / `ATB_PORT` 并「沿用继承的 `ATB_PORT` 复用运行实例」，这一继承复用链路在 mock 世界不可直接观察。以两个独立账本事实结合真实 spawn 语义覆盖：守护进程环境含两变量（账本）+ 命令模块子进程 spawn 未传 env 覆盖（账本，任何「传受限 env」的改动即变红）。
- **本机 7777 / 8888 真实端口常被在跑看板占用**（lite-server mock 的 listen 是真实绑定）：看板一律以真实空闲端口显式启动；缺省 7777 档以「拦截 spawn 观测传给守护进程的环境」直接观察（`ATB_PORT=7777`、`ATB_MODE=beta`），不真绑端口。终端侧缺省端口行为已由 REQ-20261206-002 SC-03 覆盖。
- 自动派发的完整提示词需真实派发运行（已计划条目 + 执行 CLI）才能产生，本单按 EXPECT-04 口径只验证调度配置来源；提示词构造本身由调度器既有用例覆盖。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。本单不新增开源库，仅复用项目既有 `litenvi-node` 依赖（package.json 既有 0.1.0，锁文件既有版本），不创建 licenses.md。

## 风险与边界

- 账本观测依赖 litenvi 虚拟命令世界的 `t_onRun` 通道，属环境边界控制（记录 argv / env、可选拦截守护进程 spawn），不替换、不打桩任何自研业务步骤；业务断言全部落在用例本体。
- 拦截守护进程 spawn 后以健康闸门应答 serve 探活，是为让 serve 走完正常启动路径的最小环境建模；闸门只答 `/api/health`，端口绑定行为不参与断言。
- 用例之间共享同一 mock 世界（文件内顺序执行）：7777 在 EXPECT-02 用例中被 beta 看板占用后保持到文件结束，EXPECT-05 的「继承值非缺省即可判别」依赖这一既定世界状态，已在 test-cases.md 如实注明。

## 开发实施记录（2026-12-10，开发轮）

本单按方案节执行：只新增护栏用例、不改任何业务代码。分析轮编写并停放入库的测试文件（`scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`，514 行，4 例）开发轮逐例核对与 test-cases.md 的 SC-BUG-20261209-003-01 ~ 04 一一对应，未改动任何断言。

验证结果（开发轮实跑，工作区 HEAD 941d1f66，已合并 dev）：

- 本单用例：`node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` → 4 pass / 0 fail（约 6.7 秒），全绿，与「护栏用例登记时即绿」的预期一致。
- 相邻既有用例回归：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` → 8 pass / 0 fail，终端启动侧行为未受影响。
- lint：`npm run lint`（全仓 `eslint . --max-warnings 0`）退出码 0。分析轮记录的 35 个既有错误位于 `scripts/tests/ui/`，已由 REQ-20261208-006（界面测试时钟统一到 page.clock）在 dev 修复并随认领时合并进入本工作区，本轮无需再单独核对新增文件。
- 改动范围：分支相对 dev 仅 4 个文件——本条目的 README / design / test-cases 文档 + 上述新增测试文件；无源码、无既有测试改动。

登记与红灯口径：护栏用例断言的是现有正确行为，登记时即为绿灯，没有红灯用例；按 REQ-20261124-002 口径不在 test-cases.md 写 code-ref-js 引用块（见该文档开头说明），上报时如实声明本单没有红灯用例，待人工核对。既有已确认用例（含 test-cases.md 的影响核查范围所列文件）未修改、未删除。
