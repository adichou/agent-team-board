# BUG-20261213-006 用例文档

本单是测试用例修订单：看板刷新规则已按 REQ-20261211-009 生效，三条旧用例还在按旧规则等请求，分析阶段直接把这三条用例修订到与新规则一致。本档先讲清用例总量与影响，再按预期行为逐条列出用例。

## 用例统计

- **总数**：修订既有用例 3 条（SC-BUILD-FLOW-13、SC-TASK-VERIFY-01、testSyncCommandLoggedWithCommandDurationAndRequestId）；新增 0 条、删除 0 条。
- **登记的红灯用例**：0 条。原因：本单要「实现」的对象就是这三条过期用例本身——看板产品行为符合 REQ-20261211-009 的设计，本单没有要开发的新行为。按 v2 约定「规格影响先说明，再直接修订用例」，分析阶段直接完成修订；修订后的用例必须全部通过（绿灯）才能证明修复有效，不存在「先红后绿」的新行为红灯。随 `refine done --no-red-tests` 声明，本档按约定不放 code-ref-js 引用块，用例定位以「文件 · 方法名」给出。
- **护栏（不登记，已实测）**：REQ-20261211-009 自己的两个用例文件全部通过（3 条 + 2 条），看板新刷新规则没有被本单回退。

### 用例影响（受 REQ-20261211-009 影响的既有用例，逐条列明）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUILD-FLOW-13 轮询随进出收敛 | `scripts/tests/ui/build/build-workflows.test.mjs` · `test_SC_BUILD_FLOW_13_轮询随进出收敛` | EXPECT-01 | 计时信号失效：原用例拿「看板列表 /api/board 又轮询了一次」当计时器，发布模块主刷新停拍后永远等不到，推进 5 拍后超时。修订：计时信号换成顶栏徽标独立节拍 `/api/dispatch/pending`（任何模块都每 2 秒一拍）；原有两个验证目的与断言（停留期读取增量 ≤ 3、离开后读取停增）不变 | 修改（换观察信号，2026-12-13） | `node --test --test-name-pattern '^SC-BUILD-FLOW-13 轮询随进出收敛$' scripts/tests/ui/build/build-workflows.test.mjs` |
| SC-TASK-VERIFY-01 核验异步任务闭环 | `scripts/tests/ui/tasks/verify-async.test.mjs` · `test_SC_TASK_VERIFY_01_核验异步任务闭环` | EXPECT-02 | 活跃信号失效：原用例等「出现看板列表请求」证明页面没卡死，任务模块停拍后 10 秒内计数为 0。修订：改等页面在任务运行期间自动发起的核验任务状态查询 `GET /api/confirms/<编号>/task`（观察循环每秒一拍，端点读任务态不经测试闸门），并只数已拿到回包的请求；其余断言（核验句柄、阶段推进、结论落账、不隐式解除挂起）不变 | 修改（换观察信号，2026-12-13） | `node --test --test-name-pattern '^SC-TASK-VERIFY-01 核验异步任务闭环$' scripts/tests/ui/tasks/verify-async.test.mjs` |
| testSyncCommandLoggedWithCommandDurationAndRequestId | `scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` · `testSyncCommandLoggedWithCommandDurationAndRequestId` | EXPECT-03 | 触发档位失效：原用例播「待接受」档条目等首屏提交状态查询，「待接受」档已不查询（SPEC-02 只在「已完成 / 待测试」两档拉取）。修订：条目换成「待测试」档并点击「待测试」档位 chip（切档立即拉取一次）；perf.log 断言（kind=cmd 的 git 记录带命令、非负耗时、请求 ID）不变 | 修改（换触发档位，2026-12-13） | `node --test --test-name-pattern '^testSyncCommandLoggedWithCommandDurationAndRequestId$' scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` |

### 本轮执行记录（2026-12-13，本单工作区）

- 修订前三条单跑全部红灯（报错与定时运行一致：轮询应推进第 1 拍 / 首屏应发起提交状态查询 / 看板接口照常响应，均为等待超时）。
- 修订后三条单跑全部通过；三个测试文件整文件运行全部通过（build-workflows 21 条、verify-async 2 条、perf-cmd-log 5 条）。
- 护栏：`scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs`（3 条）与 `scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs`（2 条）整文件运行全部通过。
- lint：`npx eslint <三个修订文件> --max-warnings 0` 通过（0 错误 0 警告）。

### 未覆盖范围

- UC-01 SC-BUILD-FLOW-17 创建面板输入框位于候选之前的整文件偶发失败：失败点「候选加载中两输入框应已渲染」（boundingBox 取不到输入框，463 毫秒即失败）。本工作区 6 次整文件对照里，修订前基线出现 1 次，修订后早期出现 2 次、最近 2 次未复现；该用例单跑稳定通过，与 FLOW-13 的最小组合、FLOW-13..17 顺序子集也全部通过，基线（未修订时）同样偶发——不是本单修订引入，与本单修订的刷新规则无关。（结论：不做——存量偶发问题不属于本单修订范围，本单不修；是否另立 Bug 单由人工核对时决定）
- UC-02 机器负载高时的偶发失败（如 SC-2S-01 一类）：沿 README「不在本单范围」口径不覆盖。（结论：不做——负载偶发与刷新规则无关，README 已划出本单范围）

## 具体用例

### EXPECT-01 构建页轮询用例改用发布模块里仍在发生的请求来计时

预期行为（原文）：修订 SC-BUILD-FLOW-13，不再把看板列表轮询当计时器，改用发布模块里仍然每 2 秒发生的请求来观察「时间在走」；反复进入发布页不叠加构建状态读取、切回需求页后读取不再增加这两个验证目的保持不变。判定：单独运行这条用例通过；`build-workflows.test.mjs` 整文件运行通过。

#### 正常流程

##### SC-01 空闲停留不叠加读取，以徽标节拍计时

- 对应预期行为：EXPECT-01。
- 前置：发布模块打开（`i_openBuild`，页面时钟预装并暂停）。
- 输入与操作：整页刷新重进发布页记录 `/api/build/state` 读取基线；推进页面时钟两个轮询周期，以 `/api/dispatch/pending` 新增回包数观察「时间在走」。
- 预期：徽标节拍推进第 1、2 拍各被观察到；期间 `/api/build/state` 读取增量 ≤ 3（无叠加爆发）。
- 独立观测：lite-server 请求账本（两条路径的请求计数）。
- 实际文件/方法：`scripts/tests/ui/build/build-workflows.test.mjs` · `test_SC_BUILD_FLOW_13_轮询随进出收敛`。
- 状态：已修订，单跑与整文件运行实测通过。

##### SC-02 离开发布页后构建状态读取停增

- 对应预期行为：EXPECT-01。
- 输入与操作：再次刷新重进发布页（每次进入恰一次进入读取）；点击顶栏「需求」页签离开发布模块，徽标节拍继续推进两个周期。
- 预期：重进后读取数大于基线（进入读取恰好一次）；离开后徽标节拍继续推进而 `/api/build/state` 计数不再增加。
- 独立观测：同上。
- 实际文件/方法：同 SC-01（同一条用例的后半段）。
- 状态：已修订，实测通过。

### EXPECT-02 核验任务用例改用任务模块里仍在发生的请求来证明页面没卡死

预期行为（原文）：修订 SC-TASK-VERIFY-01，证明「测试运行期间页面没有卡死」时改等任务模块里仍然会发生的请求（页面在任务运行期间自动发起的核验任务状态查询）；其余验证保持不变。判定：单独运行这条用例通过；`verify-async.test.mjs` 整文件运行通过。

#### 正常流程

##### SC-03 测试运行期间页面照常活动且任务闭环不减弱

- 对应预期行为：EXPECT-02。
- 前置：开发确认面板打开，npm/node 命令替身把测试闸在运行态。
- 输入与操作：点「重新核验」；闸门未放行期间观察页面活动；之后放行闸门。
- 预期：POST 核验立即返回 accepted 句柄（运行态、60 分钟超时上限、开始时间）；闸门未放行期间 `GET /api/confirms/<编号>/task` 持续出现且回包 200（页面没卡死的新证据）；任务阶段推进到 test；放行后任务 done、`verify.ok` 与测试结论落账；记录保持挂起（核验不隐式确认）。
- 独立观测：请求账本 + 确认记录文件（`i_confirmRecord`）。
- 实际文件/方法：`scripts/tests/ui/tasks/verify-async.test.mjs` · `test_SC_TASK_VERIFY_01_核验异步任务闭环`。
- 状态：已修订，单跑与整文件运行实测通过。

### EXPECT-03 提交状态查询用例改到会查询提交状态的档位

预期行为（原文）：修订 testSyncCommandLoggedWithCommandDurationAndRequestId，把用例里的条目从「待接受」档换成「待测试」档，让首屏确实会查询提交状态；查询提交状态时执行的同步 git 命令写进诊断日志的验证保持不变。判定：单独运行这条用例通过；`perf-cmd-log-bug-20261203-005.test.mjs` 整文件运行通过。

#### 正常流程

##### SC-04 「待测试」档触发提交状态查询且同步命令写进诊断日志

- 对应预期行为：EXPECT-03。
- 前置：环境变量 `ATB_PERF_THRESHOLD_MS=0`（文件进程级写入）；一条「待测试」档条目。
- 输入与操作：看板打开后点击「待测试」档位 chip（SPEC-02：切到两档立即拉取一次提交状态）。
- 预期：`/api/commit/item-status` 请求到达；`runtime/logs/perf.log` 出现 `kind=cmd` 记录，其中 git 命令记录带命令串（git 开头）、非负耗时、非空请求 ID（该命令发生在处理提交状态查询期间）。
- 独立观测：请求账本 + perf.log 文件逐行解析。
- 实际文件/方法：`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` · `testSyncCommandLoggedWithCommandDurationAndRequestId`。
- 状态：已修订，单跑与整文件运行实测通过；README 原「待确认」（改档后后续断言是否全部通过）已实测解决——全部通过。

### EXPECT-04 看板刷新规则不回退，用例的验证目的不减弱（护栏）

豁免专用用例：护栏用例按 v2 约定不登记、不写进本单用例清单——看板刷新规则的行为由 REQ-20261211-009 自己的用例文件承验，本单只保证不回退。核验入口：`scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs`（离开需求模块主刷新链停拍、切回立即拉取、徽标独立节拍，3 条）与 `scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs`（两档之外不拉提交状态、切到两档立即拉取，2 条），2026-12-13 在本工作区整文件运行全部通过；看板产品代码本单零改动（git 差异仅三个测试文件）。定时全量测试不再因这 3 条提 Bug 属发布后的持续判定，随下次定时运行自然验证。
