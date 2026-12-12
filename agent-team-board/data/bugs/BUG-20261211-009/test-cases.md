# 测试用例 — BUG-20261211-009 cron-shutdown-paths 全量测试挂死：bin 自带装配冻结时钟后裸等 serve

## 用例统计

共 2 个可执行用例（SC-01～SC-02，红灯用例，文件 `scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs`）+ 1 项豁免（EXPECT-03 回归边界，护栏性质，不登记用例），没有占位用例。

**当前红绿（首次分析，2026-12-12，修复未实现）**：2 例全红，失败全部是 `ERR_ASSERTION` 断言红灯（`testCodeFailure`，不是运行器超时、取消、挂起或装配错误）：SC-01/SC-02 红在「20 秒守护内 serve 未退出」——bin 自带装配的裸 `waitForClose` 挂在 serve 冷启动首轮 `f_sleepMs(200)` 上不返回，正是本缺陷本身。挂死兜底由文件内 `f_guarded` 的 20 秒竞赛守护承担（竞赛成员的真实定时器是 lint 明确放行的超时竞赛形态，work 落定即 clearTimeout 撤销），判负一律由断言完成，红灯是行为红灯不是装配问题。

**测试入口**：文件归 bin 分区（scripts/tests/bin/tasks/），入口为 package.json bin 声明的 `atb` 命令——spawn `atb serve`（经 `i_installedAtbEnv` 安装链，PATH 前置安装 bin）。helper 链：`i_installedAtbEnv`（installed-atb.mjs）→ 文件内私有 `f_serveWorld`（装配：lite 五门面 + lite-timer 全部 t_mock、spawn atb serve）、`f_guarded`（守护竞赛）、`f_request`（健康观测）。环境边界与缺陷触发序一致：`liteTimer.t_mock({ now: 2026-11-25T10:00:30Z })` 冻结时钟**先于** spawn（与 cron-shutdown-paths 的 f_openBoard 同纪元同序），`t.after` 逐例六门面 `t_unmock`；不装 cron-tasks.mjs 遮蔽绑定（本单不涉及 cron 注入）；不 Mock 自研业务步骤，serve 冷启动、守护 spawn、探活全走真实 CLI 逻辑（内存世界进程内执行）。

| 预期行为 | 用例 | 文件 / 方法 | 首轮红绿（2026-12-12，修复未实现） |
| --- | --- | --- | --- |
| EXPECT-01 冻结时钟下 bin 装配冷启动 serve 完成且 CLI 正常退出 | SC-01 | serve-boot-frozen-clock-bug-20261211-009.test.mjs / testFrozenClockServeBootCompletes | 红（20 秒守护内 serve 未退出，ERR_ASSERTION） |
| EXPECT-02 冻结时钟下重复调用 serve 复用现有实例即时退出 | SC-02 | 同文件 / testFrozenClockServeReuseExits | 红（同因：首例冷启动挂死，守护断言判负，ERR_ASSERTION） |
| EXPECT-03 既有语义不变（回归边界） | 豁免专用用例：护栏边界不属本单新行为——未冻结路径由既有全部 bin 用例守护（serve 三用例等不冻结时钟的装配走原生定时器），cron-shutdown-paths 三例的关停语义由其自身断言守护（修复后复跑转绿），serve 虚拟驱动语义由 serve-clock.mjs 三个消费用例守护 | — | — |

本轮执行命令（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-009`）：

1. `node --test scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs` → 2 例：0 通过 / 2 失败 / 0 取消，失败全部 `testCodeFailure`（ERR_ASSERTION，非 `testTimeoutFailure`），单例约 20 秒（守护先到后断言判负），整文件约 40 秒完整退出（守护已撤销，无真实时间等待残留）。
2. `npx eslint scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs --max-warnings 0` → 退出码 0（0 错误 0 警告）。
3. 既有挂死复现（未改任何既有用例，仅证实缺陷）：`node --test --test-timeout=25000 scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` → 首例被运行器 25 秒超时（`testTimeoutFailure: test timed out after 25000ms`），整文件 0 通过、1 取消。该文件在修复前保持挂死属预期，不在本轮红灯登记内（挂死不是有效红灯形态），修复后由开发复跑转绿。
4. 修复方向自证（临时验证文件，验证后已删除、不登记）：同构装配 + `i_driveServeTicks(200, 60, () => closed)` 驱动并行等待 → 1 例通过（用例 69ms、整文件 145ms），CLI 退出码 0、健康接口 200——证明红灯用例在装配层接入驱动后可转绿。

### 用例影响（既有用例）

核查范围：全测试目录冻结 lite-timer 后裸等 serve 的装配面。008 已排查 UI 侧（i_openBoard 消费链）并修复；本轮复查 bin 分区：spawn `atb serve` 且 `liteTimer.t_mock` 先于 spawn 的文件仅 cron-shutdown-paths 一个（其余 bin 文件要么不冻结 lite-timer、要么自带 i_driveServeTicks 驱动——见 008 design.md 全量甄别与本轮复核）。受影响用例的共因是同一个缺陷，**本单不修改任何既有用例的输入、操作与断言**，修订动作是「随本单装配修复复跑转绿」：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUG6-QA05～QA07（SIGINT 关停结束子进程 / 重跑阶段关停 / 无运行关停落账不变） | `scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs`（f_openBoard 装配） | 无——三例断言的关停语义不因本单变化 | 无输入/断言变化；只是装配在 serve 冷启动首轮等待上挂死，整文件连坐（全量下永久阻塞） | **保留不改，随本单修复**：缺陷修复落在该文件 f_openBoard 的「等 CLI 关闭」一处（冻结探测 + i_driveServeTicks 驱动，见 design.md 方案）；输入、操作与断言一字不动，修复后由开发全文件复跑转绿（REQ-20261202-002 口径：挂死非有效红灯，不得为凑红灯改这些用例） | 抽样复现：25 秒运行器超时（见本轮执行命令 3） |
| serve 三用例（serve-beta-mode / serve-command-module-mode / serve-probe-recovery） | `scripts/tests/bin/tasks/serve-*.test.mjs` | 无 | 无——它们不冻结时钟开板，自带 i_driveServeTicks 驱动，不受本缺陷影响 | **保留不改**：EXPECT-03 的不回退边界；修复实现若把驱动等待下沉 serve-clock.mjs 本体，须复跑这三例（见 design.md 方案） | 未执行（不受影响，无修改） |

本轮修订说明（SC-02，2026-12-12 开发交回后修订）：SC-02 的 stdout 收集面从世界首个子进程（冷启动 cli）改为用例体内第二次 spawn 的子进程（again）——断言「stdout 含复用现有实例」的检查对象本就是第二次调用复用分支的输出，原收集面接错（首例 stdout 是「✓ 看板服务已后台启动」提示，断言永不成立）；分析期因首例冷启动挂死、该断言从未执行到，未在首轮红灯中暴露。断言语义与判定标准不变（第二次调用退出码 0、stdout 含复用提示、健康接口仍 200），不放宽。

## 具体用例

### EXPECT-01 冻结时钟下 bin 自带装配的 serve 冷启动应完成且 CLI 正常退出

对应 README「期望行为 · EXPECT-01」原文：

> - **前置环境**：测试已把 lite-timer 时钟冻结（`t_mock({ now })` 先于 spawn，与 cron-shutdown-paths 既有装配同序），bin 装配以空闲端口 + 内存世界冷启动 `atb serve`（真实 CLI 冷启动分支：spawn 守护 → 启动轮询）。
> - **操作**：spawn 后裸 `waitForClose` 等 CLI 退出。
> - **预期结果**：CLI 在守护时限（20 秒）内退出（退出码 0），健康接口返回 200 与服务 PID。serve 的两处等待由装配侧按「排空待处理事件 → 推进虚拟时钟 → 再排空」驱动到完成（与 008 修复同构），不得真实等待。验收条件：装配全程不得挂死——若仍挂死，用例必须以断言失败收场（20 秒竞赛守护兜底转断言红灯），不得拖到运行器超时或无限挂死。

#### 正常流程

##### SC-01 冻结时钟下 bin 装配冷启动 serve 完成且 CLI 正常退出

对应 EXPECT-01。前置数据：lite-timer 时钟冻结（`t_mock({ now: 2026-11-25T10:00:30Z })`，先于 spawn）；内存卷板根骨架（`/mock/project/agent-team-board/data`）、注册表与 `/tmp` 日志目录。入口：spawn `atb serve`（`i_installedAtbEnv` 安装链、空闲端口、ATB_PORT/ATB_HOST/ATB_REGISTRY 环境注入），全程由 20 秒竞赛守护兜底。

预期与观测：CLI 在守护时限内退出且 `deepEqual(closed, { code: 0, signal: null })`（现状红：serve 冷启动首轮 `f_sleepMs(200)` 冻在虚拟时钟上，守护先到，断言「应在 20 秒守护内退出」判负）；`GET /api/health` 返回 200 且 PID 为有限数值（用例本体经 http 门面独立观测）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs","method":"testFrozenClockServeBootCompletes"}
```

### EXPECT-02 冻结时钟下重复调用 serve 复用现有实例即时退出

对应 README「期望行为 · EXPECT-02」原文：

> - **前置环境**：同 EXPECT-01 的冻结装配，冷启动已完成、服务在监听。
> - **操作**：同一端口再次调用 `atb serve`（走复用分支：健康 ok → 不另起实例）。
> - **预期结果**：第二次调用即时退出（退出码 0），stdout 报告「复用现有实例」，不误重启、不另起守护进程，健康接口仍 200。修复不得只治冷启动、让复用路径退化。

#### 正常流程

##### SC-02 冻结时钟下重复调用 serve 复用现有实例即时退出

对应 EXPECT-02。前置数据：同 SC-01 的冻结装配；先完成一次冷启动（守护兜底），再对同一端口第二次 spawn `atb serve`（同环境）。入口：两次 atb serve 调用，全程同一 20 秒守护兜底。

预期与观测：两次调用都退出且退出对象均为 `{ code: 0, signal: null }`；第二次 stdout 含「复用现有实例」（不误重启）；健康接口仍 200（现状红：首例冷启动即挂在冻结时钟上，同因连坐，由守护断言判负；修复后转绿并保护复用路径不回归）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs","method":"testFrozenClockServeReuseExits"}
```

### EXPECT-03 既有语义不变（回归边界）

豁免专用用例：回归边界属护栏性质，不是本单新行为——未冻结路径由既有全部 bin 用例守护（不冻结时钟的装配占绝大多数，serve 等待走原生定时器），cron-shutdown-paths 三例的关停语义由其自身断言守护（随本单装配修复复跑转绿），serve 的虚拟时钟驱动语义由 serve-clock.mjs 三个消费用例（serve-beta-mode / serve-command-module-mode / serve-probe-recovery）守护。修复实现若触碰这些面，随收口复跑对应既有用例即可，不新登记红灯用例。

## 未覆盖范围

- 探活复探（f_confirmProbe 10×250ms）与端口释放等待（f_waitPortFree）两个次要挂点无专项用例：常规冷启动走不到这两条路径（仅「健康慢恢复」与「版本过旧自动重启」分支触发），开发按同一驱动机制覆盖；修复后实测仍有挂点再补红灯例（与 008 未覆盖口径一致）。
- cron-shutdown-paths 三例的绿色验证与全量复跑：属开发收口验证，不在分析红灯登记内；该文件现状挂死不能作为本单红灯登记（挂死不是有效红灯形态）。
- 运行器超时兜底（npm test 加 --test-timeout）：分析轮列为待确认建议（见 design.md），未立用例——它是全量运行行为的全局变更，超出本单缺陷面，是否采纳由人工决策。
