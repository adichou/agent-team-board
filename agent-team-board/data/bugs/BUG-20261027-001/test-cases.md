# 测试用例 — BUG-20261027-001 主服务未重启时确认任务被误标为服务重启中断

测试文件：`scripts/tests/bug-20261027-001.test.mjs`（模式对齐 bug-20261023-001.test.mjs：真实 server.mjs + HTTP，一律独立注册表 + 临时项目）。

## 背景与根因（排查结论）

- 事故（2026-10-26T15:51:03Z）：确认任务 task-mvpf87eo-82udeg 运行 npm test 期间被标记 interrupted（文案「服务重启」），而主服务（pid 70213）未重启、任务子进程仍存活。
- 根因：与 BUG-20261023-001 同源——BUG-20260915-008 引入的启动恢复（server.mjs onListening → recoverConfirmTasks）对 running 任务无属主核对，任何共享注册表的第二实例启动都会误中断存活实例的任务。事发（15:51Z）早于该修复落库（1be307f，16:41Z），任务当时为无归属字段的历史形态。
- 触发通道（本次定位）：npm test 期间测试进程无隔离注册表拉起真实 server.mjs——`scripts/tests/shutdown-forced-exit.test.mjs` 的 startServer 未传 ATB_REGISTRY，落回默认真实注册表（~/.agent-team-board/projects.json），onListening 遍历真实项目执行恢复。修复后属主核对已能拦住「属主存活」误伤，但测试服务仍不应触碰真实注册表（BUG-20261023-001 期望「测试服务必须使用独立注册表和临时项目」的隔离契约未覆盖该文件）。

## 用例

### I1 事故形态回归（端到端防回归守卫）

前置：独立注册表 R + 临时项目 P；实例 A（共享 R）启动。

1. 以 A 的 /api/health（pid + startedAt）盖章 P 的 running 确认任务（归属=A，与修复后 startConfirmTask 落账同形态）。
2. 拉起一个 30s 驻留子进程，模拟任务执行中的 npm test 子进程（事故现场 86256/86279 形态）。
3. 共享 R 的第二实例 B 启动（事故中的「另一服务实例启动恢复」）。
4. 断言：B 启动窗口内任务账本保持 running（B 不得把存活属主的任务判为中断）；A 的 pid/startedAt 全程不变；子进程全程存活（未被波及）。

期望：通过。属主核对修复（BUG-20261023-001）已覆盖该形态，本用例作为本单事故形态的防回归守卫；若去掉属主核对即红。

### I2 触发通道隔离契约（本单修复点，先红后绿）

对 `scripts/tests/**/*.mjs` 做静态扫描：凡真实拉起 server.mjs 进程（spawn/process.execPath 与 server.mjs 同近旁引用）的测试文件，必须设置 ATB_REGISTRY（独立注册表），不得落回默认真实注册表。

断言：`scripts/tests/shutdown-forced-exit.test.mjs` 满足上述契约。

期望（红）：当前 shutdown-forced-exit.test.mjs 的 startServer 未传 ATB_REGISTRY → 红。
实现：startServer 补独立 ATB_REGISTRY（临时文件）→ 绿；T2/T3 既有断言语义不变（关停行为只依赖 ATB_PORT/ATB_SHUTDOWN_FORCE_MS）。

### I3 排查盘点说明（非用例）

- `scripts/tests/bug-20260928-007.test.mjs` 含 server.mjs 字样但仅 spawn atb CLI 与源码契约断言，不拉起 server 进程，无需隔离（扫描用例的近旁引用判定不误报）。
- 其余拉起 server.mjs 的测试（bug-async-verify-20260915-008、bug-20261023-001 等 110 处）均已带 ATB_REGISTRY 隔离。
