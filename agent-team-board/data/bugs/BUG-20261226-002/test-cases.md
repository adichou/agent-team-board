# 用例 — BUG-20261226-002 结束定时测试子进程时信号不旁路真机

本文件先给统计（多少例、各自验证哪条预期、现在红还是绿），再按预期行为逐条列出用例。预期行为的完整文字与条目 README「预期行为」一致。

## 用例统计

- 总数：2 例，全部是本单新行为的红灯用例（SC-01、SC-02，修复实现开始前为有效断言红灯：`ERR_ASSERTION`，实得 `0`、期望 `1`，没有装配问题、没有等待超时）。
- 按预期行为分布（EXPECT 编号见条目 README「预期行为」）：
  - EXPECT-01（人工终止经进程门面整组投递，子进程确定退出）：SC-01，共 1 例。
  - EXPECT-02（服务关停经进程门面整组投递，子进程随服务一并结束）：SC-02，共 1 例。
- 测试文件与方法（都在 `scripts/tests/bin/tasks/`，属 bin 分区：入口是安装得到的 `atb` 命令的 `atb serve`，在内存世界里启动真实看板服务；公开接口创建定时任务、手动触发、终止）：
  - SC-01 → `scripts/tests/bin/tasks/cron-abort-lite-kill-bug-20261226-002.test.mjs` · `testAbortKillsThroughProcessFacade`
  - SC-02 → `scripts/tests/bin/tasks/cron-shutdown-lite-kill-bug-20261226-002.test.mjs` · `testShutdownKillsThroughProcessFacade`
  - 共享装配 → `scripts/tests/lib/cron-lite-world.mjs`（`i_openRunningCronWorld` 装配内存世界并启动看板，`i_triggerCronRun` 创建任务并触发一次运行；只做装配、操作与读取，不含断言）。两份测试文件各调用这条 helper 链。
- 为什么观测点是「内存世界 kill 命令的记账」：被修的行为是「信号投递的落点」。未撞号时，走真机 `process.kill` 与走进程门面的可见结果完全一样（都回落结束了虚拟子进程），没法从「子进程是否退出」反推信号发到了哪里；而真实撞号无法人为构造。所以装配时把内存世界的 `kill` 命令换成一版「先记下调用参数、再原样交内置实现」的替身，直接看终止那一刻信号有没有进内存世界。替身只记账，不改投递结果。
- 当前结果（开发阶段，2026-12-26，dev-worker-2）：SC-01 绿、SC-02 绿；既有兄弟用例 4 个文件 9 例全绿；`npm run lint` 0 错误 0 警告。修复前的红灯记录保留在下面各条。
- 分析阶段红灯记录（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-002`，2026-12-26）：SC-01 红、SC-02 红；`npm run lint` 0 错误 0 警告。
  - SC-01 红灯点：「人工终止应经进程门面向本轮子进程整组投递一次 SIGKILL」实得 `0`，记账里只有两笔进程存活探测（`-0`）。此前的基线断言（看板启动、创建与触发成功、子进程存活、账本运行中、终止接口成功）全部通过，证明红在信号投递的落点而不是装配。
  - SC-02 红灯点：「服务关停应经进程门面向本轮子进程整组投递一次 SIGKILL」实得 `0`；此前的服务退出、端口释放断言已通过。
  - 修复实现后两例应转绿。分析时临时去掉这条落点断言各跑过一遍，其余断言（子进程以 SIGKILL 退出、账本、再次触发、端口释放）当前全部通过，说明修复后转绿的路径没有被别的断言卡住。
- 执行与 lint 命令：
  - `node --test scripts/tests/bin/tasks/cron-abort-lite-kill-bug-20261226-002.test.mjs`（当前 1 红）
  - `node --test scripts/tests/bin/tasks/cron-shutdown-lite-kill-bug-20261226-002.test.mjs`（当前 1 红）
  - `node --test scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`（既有兄弟用例，回归用，当前 13 例全绿）
  - `npm run lint`（0 错误 0 警告）
- 用例影响（按被改入口反查）：本单要改的是 `f_killCronChild`（结束定时测试子进程的信号投递落点），调用它的测试文件逐个核查如下，全部**保留、不改断言**：
  - `cron-abort-group-kill-bug-20261204-006.test.mjs`（SC-BUG6-01，本单登记的失败用例）：断言子进程以 SIGKILL 退出、账本 aborted、spawn 带 detached。修复后信号进门面并回落，这些断言全部照旧成立，且不再受真机状态影响；分析时已复跑，当前绿。
  - `cron-shutdown-cleanup-bug-20261204-006.test.mjs`（SC-BUG6-03）与 `cron-shutdown-paths-bug-20261204-006.test.mjs`（SC-BUG6-QA01～QA07）：同一函数的服务关停与重跑阶段关停路径，预期不变；分析时已复跑，8 例全绿。
  - `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`（SC-BUG6-QA01～QA04）：重跑阶段的超时终止与人工终止也调 `f_killCronChild`，预期不变；分析时已复跑，4 例全绿。
  - 反查依据：在 `scripts/` 内检索 `f_killCronChild` 的调用点只有 `i_abortCronRun`、`i_killActiveCronChildren`、`f_runNodeTest`、`f_runSwiftCommand` 四处，均在 `cron-tasks.mjs`；再检索测试目录中调用 `/abort`、向服务投递关停信号、重跑超时的用例，即上列文件。
- 为什么每个测试文件只放一条用例：栈命令替身经 `mgr.t_defineUserCommand` 登记，登记表不随内存卷卸载而清空；同文件第二条用例重新装配世界时，上一条登记的 `node` 替身在卷里已没有命令文件，看板守护进程冷启动会拉不起来（分析时实测：`atb serve` 退出码 1，守护进程报 `spawn /mock/bin/node ENOENT`）。同目录既有的 `cron-shutdown-*` / `cron-abort-*` 用例也是一文件一例，本单沿用。

### 四道固定检查的核对留痕

1. **影响通道**：受影响对象是「结束定时测试子进程时发出的整组 SIGKILL」。它从两条通道到达用户——任务页「终止」按钮对应的终止接口（人工终止），与服务关停（重启 / 停止 / Electron 壳退出）。另有失败重跑超时这条系统触发通道（`f_runNodeTest`、`f_runSwiftCommand` 的 10 分钟时限）。三条通道共用 `f_killCronChild`：前两条分别由 SC-01、SC-02 验证；超时通道记入下方「未覆盖范围」（时限 10 分钟，内存世界用例无法在合理时间内触发）。
2. **控件清单**：本单新增或改动的可点击控件为零。既有「终止」按钮的「点击后独立结果」由 SC-01 经终止接口核对（账本落 aborted、子进程确实退出、信号投递落点），不以按钮可见代替。
3. **测试数据形状**：栈命令替身照真实形态挂起不退出（lint 段经 `npm run lint`、覆盖率段直接 `node --test`，REQ-20261218-006 / BUG-20261219-016 的现行两段编排）；项目清单带 lint 与 test:coverage 脚本。记账刻意包含噪声：进程存活探测（信号 `0`）与向服务投递的 SIGTERM 都会进同一份 kill 记账，用例按「SIGKILL + 负号 PID + 本轮子进程号」筛，筛不对会直接红。
4. **上下文调用链**：`f_killCronChild` 的四个调用方见「用例影响」。同一能力（向负号 PID 整组投递）在仓库里还有 `scripts/server.mjs`、`scripts/lib/confirm-store.mjs`、`scripts/lib/test-rerun.mjs`、`scripts/lib/codex-adapter.mjs` 四处，另有五处用正号 PID 探测存活——都记入条目 README「待人工确认」，未擅自并入本单。

## 场景登记

- SCEN-01 定时测试停在首段静态检查时人工终止，整组 SIGKILL 进内存世界进程面，子进程以 SIGKILL 退出，账本记已人工终止，可再次触发（对应：EXPECT-01 SC-01）
- SCEN-02 定时测试停在首段静态检查时服务收到关停信号，服务退出并释放端口，整组 SIGKILL 进内存世界进程面，子进程一并结束（对应：EXPECT-02 SC-02）

## 具体用例

### EXPECT-01 人工终止经进程门面整组投递，子进程确定退出

用户在任务页对运行中的定时测试点「终止」后，看板经进程门面（`liteProcess.kill`，未装配内存世界时原样转发真机 `process.kill`）向本轮子进程的进程组投递 SIGKILL，再按既有顺序回落结束直接子进程。内存世界里门面按「没有此进程组」处理并回落，子进程以 SIGKILL 退出。账本仍记为已人工终止（不记通过），终止后可再次手动触发。

验收条件：终止接口返回成功后，内存世界的 kill 命令恰好记下一笔对本轮子进程的整组 SIGKILL 投递（`kill -s SIGKILL -<子进程PID>`）；子进程退出信号为 SIGKILL 且不再存活；账本该轮状态为 `aborted`、摘要含「已人工终止」、用例通过数不落值；服务进程仍在，同一任务可再次手动触发成功。

#### 正常流程

##### SC-01 人工终止时整组终止信号落在内存世界进程面且子进程退出

- 前置数据：内存世界里的项目（带 lint / test:coverage 脚本）与只登记它的注册表；`atb serve` 启动的看板；栈命令替身挂起不退出，定时测试停在首段 `npm run lint`。
- 真实入口操作：公开接口创建定时任务 → 手动触发一次运行 → 等首段子进程拉起 → 对该任务调用终止接口 `POST /api/cron-tasks/<id>/abort`。
- 明确预期：终止成功；内存世界 kill 命令记账里对本轮子进程的整组 SIGKILL 恰好一笔；子进程退出信号为 SIGKILL 且不再存活；账本该轮 `aborted`、摘要含「已人工终止」、通过数为空；服务仍在，可再次手动触发。
- 独立观测：kill 命令记账（装配时替换的替身所记，不信任接口回显）；子进程退出事件与公共信号入口 `liteProcess.kill(pid, 0)` 的存活探测；读内存卷里的账本文件 `runtime/cron/runs.json`。
- 实际文件/方法：`scripts/tests/bin/tasks/cron-abort-lite-kill-bug-20261226-002.test.mjs` · `testAbortKillsThroughProcessFacade`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/cron-abort-lite-kill-bug-20261226-002.test.mjs",
  "method": "testAbortKillsThroughProcessFacade"
}
```

### EXPECT-02 服务关停经进程门面整组投递，子进程随服务一并结束

看板服务收到关停信号（重启、停止、Electron 壳退出）时，结束运行中定时测试子进程的整组 SIGKILL 同样经进程门面投递，不旁路真机。服务自身退出、端口释放的既有行为不变。

验收条件：向服务进程投递 SIGTERM 后，服务进程退出、原端口可重新绑定；内存世界的 kill 命令恰好记下一笔对本轮子进程的整组 SIGKILL 投递；子进程退出信号为 SIGKILL、不再存活。

#### 正常流程

##### SC-02 服务关停时整组终止信号落在内存世界进程面且子进程结束

- 前置数据：同 SC-01 的世界，定时测试停在首段 `npm run lint`。
- 真实入口操作：创建定时任务 → 手动触发 → 等首段子进程拉起 → 经公共信号入口 `liteProcess.kill` 向健康接口返回的服务 PID 投递 SIGTERM。
- 明确预期：服务进程退出、原端口可重新绑定；内存世界 kill 命令记账里对本轮子进程的整组 SIGKILL 恰好一笔；子进程退出信号为 SIGKILL 且不再存活。
- 独立观测：kill 命令记账；子进程退出事件与存活探测；重新绑定原端口的探针。
- 实际文件/方法：`scripts/tests/bin/tasks/cron-shutdown-lite-kill-bug-20261226-002.test.mjs` · `testShutdownKillsThroughProcessFacade`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/cron-shutdown-lite-kill-bug-20261226-002.test.mjs",
  "method": "testShutdownKillsThroughProcessFacade"
}
```

## 未覆盖范围

- **失败重跑超时通道**（UC-01）：`f_runNodeTest` / `f_runSwiftCommand` 超过 10 分钟时限后同样调用 `f_killCronChild`。修在 `f_killCronChild` 内即一并覆盖，但内存世界用例无法在合理时间内触发 10 分钟时限，本轮不为它单写用例；真机超时下的整组终止由 BUG-20261204-006 的人工真机核验口径承接。
- **真机上的整组终止效果**（UC-02）：内存世界的 kill 命令不建模进程组，门面对负号 PID 一律按「没有此进程」回答。真机上「下层进程一并结束、不留孤儿」的效果在内存世界里测不出来，沿 BUG-20261204-006 的既定缺口记录，由人工真机核验；本单不改变真机语义，验收以「未装配内存世界时门面原样转发真机 `process.kill`」为据。
- **真实撞号现象**（UC-03）：SC-BUG6-01 的原始失败依赖真机上恰好有同号进程组，无法人为构造，不写复现用例；本单用「信号是否进内存世界进程面」这一确定可观测的事实代替（见统计节的说明）。
- **同类写法的其他使用点**（UC-04）：`scripts/server.mjs`、`scripts/lib/confirm-store.mjs`、`scripts/lib/test-rerun.mjs`、`scripts/lib/codex-adapter.mjs` 的整组投递，以及五处正号 PID 存活探测，待人工确认是否并入（见 README「待人工确认」）；确认前不写用例、不改代码。
