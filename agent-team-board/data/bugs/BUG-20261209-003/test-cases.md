# 测试用例 — BUG-20261209-003 看板与它启动的命令是否同模式没有用例保护：beta 看板经命令模块启动的命令走哪个入口、算哪种模式无人验证

> TDD 流程说明：本单是**用例缺口护栏单**——问题现象是「没有用例保护」，预期行为全部是断言现有正确行为的护栏用例（登记时全绿，不是红灯）。按 REQ-20261124-002 口径：护栏用例不登记进看板（不写 code-ref-js 引用块），回执声明本单没有红灯用例，待人工核对。用例已在分析轮真实编写并跑绿（文件见下），开发阶段核对与维护即可；若开发中发现断言与实际行为不符，按流程交回分析，不得改断言迁就实现。

## 用例统计

- 总数：4（SC-BUG-20261209-003-01 ~ 04），全部为真实行为用例（CLI 黑盒 + 看板公开接口黑盒：mock 世界虚拟子进程驱动真实源码入口 / 安装形态入口，观测走子进程 spawn 账本与 `/api/cli/run-status`、`/api/health`、`/api/dispatch/settings` 公开接口），无占位用例。
- 分组与文件（全部在 `scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`）：

| 分组（预期行为） | 用例 | 结果预期（当前 / 以后） |
| --- | --- | --- |
| EXPECT-01 命令模块入口 | SC-BUG-20261209-003-01 | 当前绿（护栏：入口改成 PATH 解析或裸 `atb` 即变红）/ 保持绿 |
| EXPECT-02 命令模块 serve 模式与端口 | SC-BUG-20261209-003-02 | 当前绿（护栏：模式判定、7777 缺省档、显式端口档任一退化即变红）+ EXPECT-04 beta 侧断言 / 保持绿 |
| EXPECT-03 默认模式入口与模式 | SC-BUG-20261209-003-03 | 当前绿（护栏：安装产物入口、default 判定退化即变红）+ EXPECT-04 默认侧断言 / 保持绿 |
| EXPECT-05 启动通道与模式一致 | SC-BUG-20261209-003-04 | 当前绿（护栏：守护进程环境丢失 ATB_MODE/ATB_PORT、spawn 加 env 覆盖即变红）/ 保持绿 |

- EXPECT-04（回执 CLI 路径一致）：无独立用例，由 SC-BUG-20261209-003-02（beta 看板 → 源码入口路径）与 SC-BUG-20261209-003-03（默认看板 → 安装产物路径）的调度配置断言覆盖（跨组复用，统计只计一次，主分组分别为 EXPECT-02 / EXPECT-03）。
- 测试文件：`scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`（新增，全部 4 例）。
- 入口分区：`bin/`（beta 看板经宿主终端工具以 node 调起 package.json 声明入口文件 `scripts/atb.mjs` serve；默认看板经安装形态 `atb serve` 命令名调起；命令模块经看板公开 HTTP 接口下发）。
- helper 链：本文件 → `tests/lib/mock-agent.mjs`（`i_createMockAgent` → `lite-ai-agent` 宿主实例的 Bash 工具，钩子经真实夹具副本放行）+ `litenvi-node` 的 `lite-fs` / `lite-http` / `lite-server` / `lite-child_process` / `lite-process` / `lite-cmd-mgr`（`mgr.command('node').t_onRun` spawn 账本）。
- 环境边界控制：`liteFs.t_mock`（真实仓库、litenvi、安装形态源码根、钩子夹具根走真实盘，业务数据全落内存卷）；安装形态源码根为 `node_modules` 布局真实副本（`atb.mjs` / `server.mjs` 为副本——模式判定按入口真实路径认 `node_modules` 段，`lib` / `web` / `node_modules` 链接回真实仓库）；`liteChildProcess.t_mock` + node 账本记录 spawn 的 argv 与显式 env、可选拦截守护进程 spawn；显式端口档的真实空闲端口健康闸门由**宿主侧**创建（拦截回调运行在下发子进程的执行上下文里，在其中创建的闸门会登记进该子进程运行态、形成互相等待的挂起——见 design.md 方案节）；缺省 7777 档拦截后不起闸门、端口不真绑，serve 探活失败自然退出（退出码不参与断言）。
- 执行命令（litenvi 开启，仅本单涉及用例 + lint 静态扫描）：
  - `node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`
  - `npm run lint`
- 实际执行结果（2026-12-10，分析轮，未实施任何业务改动）：
  - SC-BUG-20261209-003-01 ~ 04 **全绿**（4 pass / 0 fail，文件级 6.75 秒）——作为验收行为回归护栏，非装配问题；
  - `npm run lint`（全仓 `eslint . --max-warnings 0`）→ 35 个错误全部位于 `scripts/tests/ui/` 既有文件（页面时钟 / 真实定时器规则），经与主仓 dev 检出对照确认为**既有问题**、与本单无关；本单新增文件单独 eslint 为 **0 错误 0 警告**；
  - 相邻既有用例回归：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` → 8 pass / 0 fail（本单只新增文件，未触碰既有测试）。
- 既有用例影响（已逐项核查，均无需修订）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| （无受影响用例） | 核查范围：`scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`（SC-01~SC-07 + BUG-20261204-005 例）、`scripts/tests/ui/commands/commands.test.mjs`（SC-CMD-01~14）、`scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs`、`scripts/tests/ui/requirements/requirements-holds.test.mjs`、`scripts/tests/bin/tasks/service-lifecycle.test.mjs` | 本单不改变任何行为：命令模块下发入口、serve 模式/端口判定、调度配置回执路径均为现状 | 无 | 保留原样，不修订；本单新增文件为这些用例的互补护栏（终端启动侧 ↔ 看板启动命令侧） | `node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`（已跑，8 pass） |

## 具体用例

### EXPECT-01 beta 看板经命令模块启动的命令使用服务自己的入口

#### 正常流程

##### SC-BUG-20261209-003-01 命令模块下发命令使用服务同目录入口

- 对应预期行为：EXPECT-01（对应 README「服务端实际启动的进程是 `node <服务同目录的 scripts/atb.mjs> list --dir <项目根>`」与可观察判定）。
- 前置数据：内存卷中的 agent-team-board 项目 `/mock/atb-bug-20261209-003-beta-01`（数据/运行时骨架 + `package.json` name 为 agent-team-board）与独立注册表；宿主终端工具以 node 运行源码入口 serve（显式端口）起 beta 看板，健康接口确认 mode=beta。
- 真实入口操作：看板公开接口 `POST /api/cli/run?project=<根>` 下发 `{ command: 'list', args: ['--json'] }`；`GET /api/cli/run-status` 读执行记录。
- 明确预期：下发回包展示同构命令行 `['atb','list','--json','--dir',<根>]`；spawn 账本记录的子进程入口为服务同目录 `scripts/atb.mjs` 绝对路径（等于仓库入口文件，非 PATH 解析的裸 `atb`），参数为 tokens + 服务端注入 `--dir`；执行记录退出码 0，stdout 可解析为真实 `list --json` 输出（空看板 `{count:0,items:[]}`）。
- 独立观测：spawn 账本（子进程 argv）与执行记录（退出码 / stdout）相互独立于下发回包；`list --json` 输出按看板实际数据核对。
- 实际文件/方法：`scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` / `testCommandModuleUsesOwnEntry`。
- 判定意义：若实现改成从 `PATH` 找 `atb` 或改拼 shell 字符串，入口路径断言即变红——这正是「beta 看板启动的命令变成默认模式」的入口侧根源。

### EXPECT-02 beta 看板经命令模块启动 serve，仍是 beta 模式

#### 正常流程

##### SC-BUG-20261209-003-02 命令模块下发 serve 仍为 beta 模式

- 对应预期行为：EXPECT-02（模式判定 beta、缺省端口档 7777、显式端口档）与 EXPECT-04 beta 侧（调度配置回执 CLI 路径）。
- 前置数据：内存卷中的 agent-team-board 项目 `/mock/atb-bug-20261209-003-beta-02` 与独立注册表；源码入口 serve（显式端口）起 beta 看板，守护进程 spawn 账本确认其环境 `ATB_MODE=beta`、`ATB_PORT=<显式端口>`（模式基线）。
- 真实入口操作：命令模块先后下发两次 serve——一次不带端口、一次显式 `--port <真实空闲端口>`；随后 `GET /api/dispatch/settings?project=<根>` 读调度配置。
- 明确预期：不带端口档传给新守护进程的环境为 `ATB_MODE=beta`、`ATB_PORT=7777`（beta 缺省档，serve 启动输出地址亦为 7777 档形态）；显式端口档为 `ATB_MODE=beta`、`ATB_PORT=<显式值>`；两次守护进程入口都是服务同目录 `scripts/server.mjs`，serve 子进程入口都是服务同目录 `scripts/atb.mjs`；显式端口档 serve 探活通过（内存健康闸门应答）并成功退出（退出码 0、输出含「已后台启动」）；调度配置 `atbCli` 等于源码入口绝对路径且文件真实存在。
- 独立观测：守护进程 spawn 账本（argv / env）与 serve 子进程的执行记录（退出码 / stdout）相互独立；调度配置为看板公开接口回包。
- 实际文件/方法：同文件 / `testCommandServeStaysBeta`。
- 判定意义：缺省档若退化为 default（8888）或 `ATB_MODE` 丢失，账本断言变红；显式档覆盖 serve 的「显式 `--port` > 环境 > 缺省」既有优先级。
- 边界说明（如实记录）：本例的看板以真实空闲端口显式启动——lite-server mock 的 listen 是真实绑定，开发机 7777/8888 常被在跑看板占用；缺省 7777 档以「拦截 spawn 观测传给守护进程的环境」直接观察，不在本机真绑 7777。缺省档下 serve 探活失败自然退出，退出码不参与断言；显式端口档由真实空闲端口健康闸门让 serve 走完正常启动路径（退出码参与断言）。

### EXPECT-03 默认模式看板经命令模块启动的命令使用安装产物里的入口

#### 正常流程

##### SC-BUG-20261209-003-03 命令模块下发 serve 用安装产物入口判定 default

- 对应预期行为：EXPECT-03（安装产物入口、default 判定）与 EXPECT-04 默认侧（调度配置回执 CLI 路径）。
- 前置数据：安装形态源码根按 npm 产物布局备好（`node_modules/agent-team-board/` 下 `bin/atb` + `scripts/atb.mjs` / `scripts/server.mjs` 真实副本，`lib` / `web` / `node_modules` 链接回真实仓库）并 `npm install -g` 进内存前缀；内存卷中的普通看板项目（plain-app）与独立注册表；经安装形态 `atb serve`（显式端口）起默认模式看板，健康接口确认 mode=default。
- 真实入口操作：命令模块显式 `--port <真实空闲端口>` 下发 serve；`GET /api/dispatch/settings?project=<根>` 读调度配置。
- 明确预期：serve 子进程入口为 `node_modules` 产物内 `scripts/atb.mjs`（路径含 node_modules 段）；新守护进程入口为同目录 `scripts/server.mjs`，环境 `ATB_MODE=default`、`ATB_PORT=<显式值>`；serve 探活通过并成功退出（输出含「已后台启动」）；调度配置 `atbCli` 等于安装产物入口绝对路径且文件真实存在。
- 独立观测：守护进程 spawn 账本与执行记录独立；调度配置为看板公开接口回包。
- 实际文件/方法：同文件 / `testCommandServeUsesInstalledEntryDefaultMode`。
- 判定意义：若入口取法漂回源码检出目录（或包装器标记丢失导致判定漂移），入口与 default 断言变红。

### EXPECT-04 下发给 Agent 的回执 CLI 路径与服务入口一致

> 无独立用例：由 SC-BUG-20261209-003-02（beta 侧）与 SC-BUG-20261209-003-03（默认侧）的调度配置断言覆盖，统计只计一次（主分组 EXPECT-02 / EXPECT-03）。范围边界：本单验证调度配置（`/api/dispatch/settings` 的 `atbCli`，与派发提示词 `atbCliPath` 同一来源）在两种模式下都指向看板自身入口；完整派发提示词需真实派发运行（已计划条目 + 执行 CLI），由调度器既有用例覆盖，不在本单范围。

### EXPECT-05 命令模块启动的命令继承看板服务的模式环境

#### 正常流程

##### SC-BUG-20261209-003-04 命令模块子进程启动通道与模式判定和看板环境一致

- 对应预期行为：EXPECT-05（子进程拿到看板模式环境；入口路径判定与环境变量一致，无「beta/default 错位」形态）。
- 前置数据：内存卷中的 agent-team-board 项目 `/mock/atb-bug-20261209-003-beta-04` 与独立注册表；源码入口 serve（显式端口）起 beta 看板，守护进程 spawn 账本确认其环境 `ATB_MODE=beta`、`ATB_PORT=<显式端口>`。
- 真实入口操作：命令模块先后下发 list（真实执行）与显式 `--port <真实空闲端口>` 的 serve；健康接口两读（前置确认 + 收尾复核）。
- 明确预期：看板守护进程环境携带 serve 传入的 `ATB_MODE=beta`、`ATB_PORT=<显式端口>`；命令模块子进程的 spawn **不带 env 覆盖**（账本记录 env 为空——生产语义即完整继承发起进程环境，看板的 `ATB_MODE` / `ATB_PORT` 由此通道到达子进程，任何「传受限 env」的改动都会使该断言变红）；显式端口档 serve 传给新守护进程的 `ATB_MODE=beta` 与看板健康接口的模式一致、`ATB_PORT=<显式值>`，且不出现 `default` 形态；收尾复核看板模式保持 beta。
- 独立观测：守护进程 spawn 账本（两处）+ 命令模块子进程 spawn 账本 + 看板健康接口，三处相互独立。
- 实际文件/方法：同文件 / `testCommandChildMatchesBoardModeEnv`。
- 边界说明（如实记录）：mock 世界 spawn 未传 env 时子进程环境走世界单轨（不继承发起进程的环境视图，litenvi 语义），故「看板环境的 ATB_PORT 被下发子进程沿用后复用运行实例」在生产成立、在 mock 世界不可直接观察；本单以两个独立账本事实（守护进程环境含两变量 + 子进程 spawn 未传 env 覆盖）结合真实 spawn 继承语义覆盖该行为。真实端口 7777 在开发机常被占用，相关缺省档观测统一走拦截账本（见 EXPECT-02 边界说明）。

## 未覆盖范围

- 命令模块下发 serve 在「环境无 `ATB_PORT`」下的缺省 7777 真实绑定：终端启动侧已由 REQ-20261206-002 SC-03 拦截观测覆盖；命令模块侧受两点限制（serve 起的看板守护进程环境恒带 `ATB_PORT`、开发机 7777/8888 常被在跑看板占用不能真绑），本单以拦截账本直接观察缺省档结论（传给守护进程的 `ATB_PORT=7777`）。
- 自动派发的完整派发提示词内容：需真实派发运行，由调度器既有用例覆盖；本单覆盖其回执 CLI 路径的调度配置来源（EXPECT-04）。
- 命令模块的白名单 / 危险命令确认 / 并发互斥等安全语义：由命令模块既有用例覆盖（见影响核查范围），本单不重复。
