# 设计 — BUG-20261226-002 全量测试重跑转通过：SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
- 引入来源：未定位（排查过程：…）
- 引入来源：BUG-20261204-006（`f_killCronChild` 自该单引入时即用裸 `process.kill`；编号已 `atb list` 核验）。开发阶段核验：2026-12-26，dev-worker-2。

## 根因分析

结束定时测试子进程的 `f_killCronChild`（`scripts/lib/cron-tasks.mjs`）用真机的 `process.kill(-pid, 'SIGKILL')` 向进程组投递。子进程是经进程门面拉起的，信号却旁路到运行本进程的真机进程面：

- 装配了内存世界的用例里，子进程 PID 是虚拟编号（4201 起递增），真机上没有对应进程时抛「没有此进程」，代码回落执行 `child.kill('SIGKILL')`，用例通过。
- 真机上恰好有同号、且当前用户有权投递的进程组时，信号发给了那个真实进程组且不抛错，回落不执行：虚拟子进程一直挂着（SC-BUG6-01 超时失败的原因），被结束的还是用户机器上的真实进程。

人工终止、服务关停、重跑超时三个通道共用这一个函数，所以修一处即全部覆盖。

## 方案

自研（不引入开源库）：只是把一处信号投递改走项目已依赖的 litenvi-node 进程门面，没有可复用的第三方库问题。

- 改动只有一处：`f_killCronChild` 的整组投递由 `process.kill(-child.pid, 'SIGKILL')` 改为 `liteProcess.kill(-child.pid, 'SIGKILL')`（新增 `litenvi-node/lite-process.mjs` 的导入）。
- 未装配内存世界时门面原样转发真机 `process.kill`，真机上整组终止的语义不变；装配后门面按「没有此进程组」抛错，自然落到既有的 `child.kill('SIGKILL')` 回落分支。
- Windows 分支、回落顺序、账本口径都不动。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 验证：两条本单用例（SC-01、SC-02）转绿；`cron-abort-group-kill-bug-20261204-006` 等 4 个既有兄弟测试文件 9 例全绿；`npm run lint` 0 错误 0 警告。
- 真机上「下层进程一并结束」在内存世界里测不出来，沿 BUG-20261204-006 的人工真机核验口径。
- 重跑超时通道（10 分钟时限）同一函数覆盖，但无法在用例里触发，未单独验证。
- README「待人工确认」里列的其他使用点（`server.mjs`、`confirm-store.mjs`、`test-rerun.mjs`、`codex-adapter.mjs` 的整组投递与五处正号 PID 存活探测）**本单未改**，等人工决定。
