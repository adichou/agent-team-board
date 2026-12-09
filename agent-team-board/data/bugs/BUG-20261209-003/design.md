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

待分析阶段补充。排查时确认的要点：

- 本单只需要新增用例，预计不改业务代码。用例断言的是现有行为，登记时预计为绿，属于护栏用例。
- 用例落点：命令模块已有测试目录 `scripts/tests/ui/commands/`，可在其中新增一个专属测试文件；需要能观测服务端实际启动的进程参数和环境（命令模块现有测试里已有对启动的观测方式，分析阶段确认能否复用）。
- EXPECT-02 涉及真实起 `serve` 进程，注意与 SC-03（`serve-beta-mode-req-20261206-002`）同样的环境问题：用例里构造子进程环境时要明确处理 `ATB_PORT`，避免继承测试进程自己的值。
**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
