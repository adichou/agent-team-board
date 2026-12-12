# BUG-20261211-009 cron-shutdown-paths 全量测试挂死：bin 自带装配冻结时钟后裸等 serve，属冻结时钟缺陷的第二处装配面

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T15:44:09.994Z

## 问题现象

全量 `npm test` 在 `scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` 上永久挂死（无超时）：该文件为 BUG-20261204-006 交付的命令入口用例，自带一套 bin 装配（spawn `atb serve` + 裸等 CLI 退出），并在 spawn 之前用 `liteTimer.t_mock({ now })` 冻结时钟。REQ-20261211-001 把 serve 的两处等待（启动轮询 25×200ms、探活复探 10×250ms）接进 lite-timer 后，serve 冷启动首轮「先睡 200ms 再探测」冻在虚拟时钟上永不触发，CLI 永不退出，文件首例（SC-BUG6-QA05）的 `await liteChildProcess.waitForClose(cli)` 永不返回。现象 100% 确定复现，每次全量验证都被阻断：挂死文件本身无产出，排在它之后的所有测试文件不起跑。

这是 BUG-20261211-008（i_openBoard 页面装配面，scripts/tests/lib/lite-board.mjs）确认的同一根因的第二处装配面：008 的 design.md 全量台账有实测记录（2026-12-11，npm test 默认参数挂死于 cron-shutdown-paths，队列在其后的文件未起跑），并把该文件明确列为「建议另行登记 Bug」的遗留挂死点；本单即该遗留单。本轮分析复查实测（2026-12-12，本单工作区，未改任何既有用例）：`node --test --test-timeout=25000 scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` 首例 25 秒被运行器超时（`testTimeoutFailure`），整文件 0 通过——挂死确证。修复方向与 008 同类：bin 装配层的 serve 等待接虚拟时钟驱动，或补运行器超时兜底，不回退 REQ-20261211-001。

## 复现步骤

1. 准备环境与数据：任意包含 REQ-20261211-001（提交 2dbef171）的工作区（dev 或本单工作区均可），无前置业务数据；工作目录取仓库根。
2. 从真实入口执行操作：运行 `node --test --test-timeout=25000 scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs`（加超时参数只为让复现可退出；全量 `npm test` 默认无超时，会直接无限挂死）。
3. 记录出现问题的位置及结果：文件首例「SC-BUG6-QA05 SIGINT 关停服务时运行中的定时测试子进程以 SIGKILL 结束」不结束，到 25 秒被运行器判 `test timed out after 25000ms`（`testTimeoutFailure`），整文件 0 通过、用例取消；不带超时参数时无限等待。挂点在该文件 f_openBoard 的 `await liteChildProcess.waitForClose(cli)`（约 196 行）：前置的 `liteTimer.t_mock({ now: '2026-11-25T10:00:30.000Z' })`（约 153 行）把时钟冻在 spawn 之前，serve 冷启动首轮 `f_sleepMs(200)`（scripts/atb.mjs，启动轮询 25×200ms 的第一次睡眠）的定时器挂在冻结虚拟时钟上永不触发。

## 预期行为

### EXPECT-01 冻结时钟下 bin 自带装配的 serve 冷启动应完成且 CLI 正常退出

- **前置环境**：测试已把 lite-timer 时钟冻结（`t_mock({ now })` 先于 spawn，与 cron-shutdown-paths 既有装配同序），bin 装配以空闲端口 + 内存世界冷启动 `atb serve`（真实 CLI 冷启动分支：spawn 守护 → 启动轮询）。
- **操作**：spawn 后裸 `waitForClose` 等 CLI 退出。
- **预期结果**：CLI 在守护时限（20 秒）内退出（退出码 0），健康接口返回 200 与服务 PID。serve 的两处等待（启动轮询 25×200ms、探活复探 10×250ms）由装配侧按「排空待处理事件 → 推进虚拟时钟 → 再排空」驱动到完成（与 008 修复同构），不得真实等待。验收条件：装配全程不得挂死——若仍挂死，用例必须以断言失败收场（20 秒竞赛守护兜底转断言红灯），不得拖到运行器超时或无限挂死。

### EXPECT-02 冻结时钟下重复调用 serve 复用现有实例即时退出

- **前置环境**：同 EXPECT-01 的冻结装配，冷启动已完成、服务在监听。
- **操作**：同一端口再次调用 `atb serve`（走复用分支：健康 ok → 不另起实例）。
- **预期结果**：第二次调用即时退出（退出码 0），stdout 报告「复用现有实例」，不误重启、不另起守护进程，健康接口仍 200。修复不得只治冷启动、让复用路径退化。

### EXPECT-03 既有语义不变（回归边界）

cron-shutdown-paths 既有三例（SC-BUG6-QA05～QA07）断言的关停语义（SIGINT/SIGTERM 关停结束子进程、重跑阶段关停、无运行关停落账不变）与未冻结时钟路径的全部既有 bin 用例行为不因本单修复变化。装配修复只改「等 CLI 关闭」的方式，不改任何用例的输入、操作与断言。

### 界面展示

不涉及界面改动：本缺陷与修复都只落在测试装配层（bin 用例的 serve 等待方式），看板产品界面无任何变化，因此不提供 ui-demo.html 演示。
