# 设计 — BUG-20261219-003 发布按钮点击后，界面没有自动刷新，需要手动刷新才能看到发布进度

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（`atb list` 核验真实存在，状态 merged）。
- 归因依据：git 提交 b1336ad30（「feat: 发布模块整体流程优化…REQ-20261215-004」）重写了发布页签前端。旧流程在发出启动请求后立即调用执行轮询自愈入口（`ensureReleasePoll`，diff 中被删除的 `-    ensureReleasePoll(); // BUG-20260928-012：发现活动发布（含恢复场景）即启动执行轮询` 一行）；新的一键发布 `doPublishStart` 改成「等启动请求返回后才拉取发布数据」，把旧流程里这一步丢了，形成本 Bug。

## 根因分析

调用链（修复要动的边界，全部在前端 `scripts/web/actions/build.mjs`）：

1. 页面 `[data-rel-start]`（发布按钮）点击 → `doPublishStart()`。
2. `doPublishStart` 先 `POST /api/build-publish/from-build` 创建运行（服务端 `i_create`，运行初始状态 draft，立即返回）；紧接着 `POST /api/build-publish/run/{id}/start` 启动。
3. 服务端 `/start` 的处理是 `await i_start(...)`：十三步动作清单在同一请求里同步执行完（dev / main 全量测试等步骤真实耗时，整段可达分钟级），**运行到达终态（成功 / 失败）才返回响应**。
4. `doPublishStart` 在 `await` 这个请求返回之后才调 `ensureReleaseData(true)` 拉取运行记录——因此执行期间页面数据（`state.rel.runs`）从未更新。
5. 执行轮询的自愈入口 `ensureReleasePoll()`（每次 `render()` 经 `reconcileLifecycle` 调用）的启动条件是「页面数据里已有状态为 running 的运行」；执行期间该条件永远不成立，3 秒轮询不会启动。

两条路径叠加的结果：从点「发布」到运行结束，界面停留在「启动中…」，动作清单区域保持「还没有发布记录」；手动点「刷新」（`refreshReleasePane`）或重载页面才拉到进行中的运行。附带后果：`renderReleasePane` 只在数据显示运行进行中时渲染「取消发布」按钮，执行期间该按钮不出现，用户无法从页面取消。

同一边界的其他使用点（步骤四调用链核查结论）：

- `doPublishRetry`（「从失败步骤重试」）：同样 `await` 整个执行完成的 POST，之后才 `ensureReleaseData`，执行期间界面停在旧的失败态、「取消发布」不出现——同一现象。该入口是否随本单修复曾挂起征求人工意见，人工已答复**本单修**（2026-12-19）：同一启动边界、同一根因、同一修复点，随本单一并收口，预期与用例见 README 的 EXPECT-04 与 test-cases.md 的 SC-03。
- 定时发布等服务端自主启动的运行：页面打开发布页签时 `ensureReleaseData` 一次性拉到 running 运行，轮询条件成立、能正常自动刷新——不受本 Bug 影响，无需改动。
- `doNpmQuery` / `doNpmOtpSubmit` / `doNpmWebAuth`（npm 出口）：请求耗时与执行期不同量级且结束后都调 `ensureReleaseData(true)`，现状可接受，不属本单。

测试为什么漏了：既有发布用例（`scripts/tests/ui/build/release-*.test.mjs`）全部接口直驱、npm / git 命令打桩，发布毫秒级完成，「启动中…」窗口不可观察；没有用例从页面点「发布」并在执行期间观察界面自动更新。

## 方案

（建议方向，供开发定稿；原则只有一条：运行一旦创建并启动，进度展示必须走既有刷新链路，不能等启动请求返回。）

- 建议：`doPublishStart` 不再以「等待 start 响应」作为界面更新前提——from-build 返回运行编号后立即刷新发布数据（`ensureReleaseData(true)`），让 3 秒执行轮询按既有条件自愈接管；start 请求继续发出但只用于错误回填（失败时写 `publishError`、按钮恢复），不再阻塞进度展示。等价做法（如 busyStart 期间轮询兜底拉取）只要满足 README 的 EXPECT-01 / EXPECT-02 也可接受。
- 重试入口随本单一并修复（人工已确认本单修）：`doPublishRetry` 同口径处理——重试请求继续发出但只用于错误回填，请求发出即刷新发布数据、让执行轮询接管进度展示，满足 README 的 EXPECT-04。
- 开源选型（REQ-20260909-015）：本修复为既有前端轮询逻辑的时序修正，不引入新依赖，无 licenses.md。

## 风险与边界

- 只改发布页签前端的刷新时序，不改服务端十三步执行、终态落账、确认锁回退与 npm 出口逻辑；发布结果（成功 / 失败 / 取消）的落账口径不变。
- 「启动中…」与「发布中…」两个状态并存：from-build 成功到数据刷新之间可能有短暂「启动中…」，属正常过渡；用例断言以「运行出现后自动可见」为准，不锁定具体毫秒。
- 迟到响应防护沿用既有 seq 机制（`ensureReleaseData` 的 seq 比对丢弃过期回包），修复不得绕过或移除该防护。
- 页面重载 / 离开发布页签再回来的既有自愈行为不变；轮询间隔维持 3 秒（`RELEASE_POLL_MS`），不在本单调整。
