# 用例 — BUG-20261218-001 服务启动不再无条件创建并启动 Codex 自动派发调度器

## 用例统计

- 总数：3 条，全部为真实行为用例，落在一个新测试文件
  `scripts/tests/bin/tasks/serve-dispatch-scheduler-startup-bug-20261218-001.test.mjs`：
  - SC-01（红灯登记，EXPECT-01 / EXPECT-03）：`testDisabledProjectStartupSkipsDispatchRecovery`
  - SC-02（护栏，不登记红灯引用，EXPECT-02）：`testEnabledProjectStartupStillRecovers`
  - SC-03（护栏，不登记红灯引用，EXPECT-04）：`testDispatchApiLazyBuildsAfterStartup`
- 执行命令（限定本单范围）：
  `node --test scripts/tests/bin/tasks/serve-dispatch-scheduler-startup-bug-20261218-001.test.mjs`
- 红绿基线（分析轮实测）：SC-01 红（当前实现启动即核销未启用项目的预留执行，phase 变 `failed`）；
  SC-02、SC-03 绿（护栏，当前行为即符合预期）。
- 入口与装配口径：bin 分区，beta 形态经宿主终端以 `node scripts/atb.mjs serve` 启动真实源码入口
  （同 `serve-project-scope-bug-20261211-002` 先例）；环境边界走 litenvi-node lite 链（lite-fs /
  lite-http / lite-server / lite-child_process / lite-process + node 命令集），业务数据全落内存卷。
- **观测面说明（为什么用「账本是否被改写」观测「调度器是否被创建」）**：调度器创建时唯一能从外部
  观察的副作用是 `recover()` 对派发账本 `run.json` 的改写（`scripts/lib/scheduler.mjs` 的预留核销
  分支）；调度器进程内定时器本身不经公开接口暴露。因此用「播种一条 `phase: reserved` 的开放执行、
  启动后核对 `run.json` 是否被改写」作为独立最终事实——它同时是 EXPECT-01（不创建调度器）和
  EXPECT-03（不做启动恢复核对）的共同观测锚点。
- **装配要点（复现者须知）**：①播种的 runId 必须符合生产格式 `run-YYYYMMDD-HHMMSS-hex4`
  （`dispatch-store.mjs` 对非法 runId 直接抛错，会导致恢复核对整体失败而非核销单条）；②注册表
  除显式 `ATB_REGISTRY` 外同时播种主目录回退路径
  （`<homedir>/.agent-team-board/projects.json`，与 lite-board 共享装配 `i_REGISTRY_FILE` 同路径），
  保证 serve 守护进程无论 env 传入层级如何都能读到项目清单。
- 用例影响：本轮新增 1 个测试文件，不修改、不删除任何既有用例。改动入口（`f_onListening` 启动
  流程）的反查依据：`schedulers` Map 与 `f_schedulerFor` 仅被 `/api/dispatch/*` 五个接口和启动
  流程引用（grep 全量核对，见 design.md「分析阶段要确认的点」第 2 条）；Codex 派发用例组已随
  REQ-20261209-003 淘汰删除，现存测试无断言「启动后存在调度器 / 启动日志含派发恢复核对」的用例，
  启动相关既有用例（serve 系列、cron 恢复、延后合回补做）不触碰派发调度器，均不受影响。

## 场景登记

- SCEN-01 未启用 Codex 自动派发的项目重启服务：启动不创建调度器、不做派发恢复核对，派发账本不被启动改写。（对应：EXPECT-01 SC-01）
- SCEN-02 已启用 Codex 自动派发的项目重启服务：启动照常创建调度器并做恢复核对，与现状一致。（处置：UC-03）
- SCEN-03 未启用项目在启动后调用 `/api/dispatch/*`：接口照常按需懒建调度器。（处置：UC-04）
- SCEN-04 服务进程退出时对调度器的 shutdown 清理：调度器集合为空 Map 时遍历无副作用。（处置：UC-01）
- SCEN-05 启动流程中的其他恢复动作（存量已合入迁移、定时任务恢复、空闲补做、核验/收口任务恢复、版本稳定性判定）不受本单改动影响。（处置：UC-05）

## 具体用例

### EXPECT-01 未启用项目启动后不创建调度器、不启动循环

#### 正常流程

##### SC-01 未启用项目启动不做派发恢复核对

对应规格：EXPECT-01（兼 EXPECT-03 的启动日志口径）。前置数据：内存卷中已初始化看板的项目
（未写派发设置，`codex.enabled` 取缺省 `false`），条目账本含一条 planned 无认领条目，派发账本
含一条 `executor=codex-exec`、`phase=reserved` 的开放执行。真实入口操作：`node scripts/atb.mjs
serve` 启动看板（独立注册表与端口），等待 serve 命令正常退出（退出码 0）。明确预期与独立观测：
启动后直接读内存卷 `runtime/dispatch/runs/<runId>/run.json`——`phase` 仍为 `reserved`、
`recoveryNote` 仍为 `null`、`updatedAt` 与播种值逐字一致（红灯点：当前实现启动即建调度器，
`recover()` 把预留核销为 `failed` /「恢复核销：预留后未启动」）；伴随断言 serve 的 stderr 不含
「派发恢复核对」报错。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-dispatch-scheduler-startup-bug-20261218-001.test.mjs",
  "method": "testDisabledProjectStartupSkipsDispatchRecovery"
}
```

### EXPECT-02 已启用项目启动行为与现状一致

豁免专用用例：本预期是护栏（当前实现即绿、无红灯可登记），按 v2 口径护栏用例不登记 code-ref
红灯引用；守护用例已随本单落盘——同文件 `testEnabledProjectStartupStillRecovers`（SC-02：播种
`codex.enabled=true` 与同构的预留执行，断言启动后被核销为 `failed` 且备注含「预留后未启动」），
随修复一并合入，修复后必须保持绿。

### EXPECT-03 启动时的派发恢复核对日志与提示不再出现（未启用时）

对应规格：EXPECT-03。由 SC-01 承接：未启用项目启动后既无恢复动作（账本不改写，见 SC-01 预期 2）、
stderr 也无「派发恢复核对」报错（SC-01 预期 3）；启用时的日志行为由 SC-02 护栏守护（恢复核对
真实发生，日志口径随实现不变）。引用同 SC-01，不重复计数。

### EXPECT-04 调度器相关接口懒建行为不变

豁免专用用例：本预期是护栏（懒建为既有行为、当前即绿），按 v2 口径护栏用例不登记 code-ref 红灯
引用；守护用例已随本单落盘——同文件 `testDispatchApiLazyBuildsAfterStartup`（SC-03：未启用项目
启动后直接调 `GET /api/dispatch/status`，断言 200 且状态体归属本项目、`enabled=false`），修复后
必须保持绿。

### EXPECT-05 服务启动时的其他恢复动作不变

豁免专用用例：启动流程其余步骤（存量已合入迁移、定时任务恢复、空闲补做、核验/收口任务恢复、
版本稳定性判定）与派发调度器无共享状态（SCEN-05）；既有 serve 系列与 cron 恢复用例在本单修复后
照常回归即守护，不单设新用例。

### EXPECT-06 另外两个常驻真实定时器的查证（只要求留档）

豁免专用用例：本预期只要求分析查证并留档，不改代码、无用例；三项实测结论与证据见 design.md
「范围扩展：另外两个常驻真实定时器」与「分析核对结果（续跑轮收口）」。

## 未覆盖范围

- UC-01（SCEN-04）进程退出时对空调度器集合的 shutdown 清理。（结论：不处理——空调度器集合的 shutdown 是无副作用的纯内存遍历，无公开观测面，既有 cron-shutdown 系列用例已守护 shutdown 通道本身；未启用项目启动后集合本就为空，行为与未注册任何项目的服务一致）说明：`schedulers` 为空 Map 时遍历无副作用是纯内存行为，无独立公开观测面，本单不重复建用例。
- UC-02「进程内不存在 4 秒定时器」的定时器句柄级观测。（结论：不处理——定时器句柄级观测超出黑盒可达范围，属测试基建能力而非本单行为；「调度器未被创建」已由 SC-01「启动无恢复副作用」与 SC-03「首调接口才懒建」两个公开观测面充分锚定）说明：调度器定时器经 lite-timer 门面但进程内句柄集合无公开枚举接口，黑盒观测不可达，依据见用例统计的观测面说明。
- UC-03 EXPECT-02（已启用项目启动照常恢复核对）的守护。（结论：不处理——本预期是护栏，当前实现即绿、无红灯可登记；守护用例已随本单落盘：同文件 testEnabledProjectStartupStillRecovers 断言启动后预留执行被核销为 failed 且备注含「预留后未启动」，按 v2 口径护栏用例不登记 code-ref 红灯引用，修复后必须保持绿）
- UC-04 EXPECT-04（派发接口懒建不变）的守护。（结论：不处理——懒建是既有行为、当前即绿；守护用例已随本单落盘：同文件 testDispatchApiLazyBuildsAfterStartup 断言启动后首调 GET /api/dispatch/status 返回 200、归属本项目且 enabled=false，按 v2 口径护栏用例不登记 code-ref 红灯引用，修复后必须保持绿）
- UC-05 EXPECT-05（启动其他恢复动作不变）的守护。（结论：不处理——启动流程其余步骤与派发调度器无共享状态，既有 serve 系列与 cron 恢复用例在本单修复后照常回归即守护，不单设新用例）
