# 设计 — BUG-20261212-007 AI 分析 / AI 开发页签不再显示「定时测试运行中」横幅（SC-TP-01 在 dev 上失败）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

本文说明这个 Bug 是怎么来的、准备怎么修、修的时候要注意什么。逐项预期与用例见 [README.md](./README.md) 与 [test-cases.md](./test-cases.md)。

## 引入来源（源单）

- 引入来源：REQ-20261211-009（停止离开需求模块后的主刷新；横幅的数据原来挂在这条刷新链上，链停了横幅就没了）。登记时经 `atb list` 核验存在；人工答复里也点名了它的 SPEC-03。
- 关联但不引入：BUG-20261212-006 的轻量刷新没有覆盖这条通道（修复前后都失败），且其已确认用例 SC-06 / SC-07 要求「定时任务接口零新增」，是本单选择数据来源的约束。

## 根因分析

1. **横幅只有一个数据来源**。`scripts/web/app.js` 的 `f_cronRunBannerHtml()` 只读 `state.cronTasks.running`；这份内存数据只由 `f_refreshCronTasks()` 写入，它请求 `GET /api/cron-tasks`。
2. **来源被摘掉了**。`scripts/web/actions/board.mjs` 里，`f_refreshCronTasks()` 原来挂在每 2 秒的主刷新链 `poll` 末尾；REQ-20261211-009 之后停在任务模块不走 `poll`。
3. **补上的轻量刷新不取这份数据**。`lightPoll` 在 AI 分析 / AI 开发页签只调 `refreshBatch()`（请求 `/api/refine/current`、`/api/refine/candidates`、`/api/batch/current`、`/api/confirms`），只有停在「定时任务」页签或开着全局面板才调 `refreshCronTasks()`；切页签入口 `setBatchMode` 也不取。
4. **同源的第二个现象（过期横幅）**。`renderBatchDrawer` 每次重绘都读 `state.cronTasks.running`，但切到 AI 页签后没有任何取数更新它：之前停过「定时任务」页签留下的「运行中」会被原样画出，运行结束后也不消失。本轮用 SC-05 实测确认。

调用链上其他读 `state.cronTasks` 的地方：定时任务页签的任务行与表单、全局面板的运行结果、阶段进度的就地更新（`f_cronFindRunViewById`）、终止确认里取任务名（`f_cronAbortConfirm`）。前两类仍走 `/api/cron-tasks`，不受影响；`f_cronAbortConfirm` 在 AI 页签横幅上点击时要用到运行中的任务，修复时要保证它拿得到最新值。

## 方案

人工选定方案 C（2026-12-12 第 1 轮答复 q1 至 q4）：

1. **服务端**：`GET /api/batch/current` 与 `GET /api/refine/current` 的响应顶层新增 `cronRun` 字段，内容与 `GET /api/cron-tasks` 的 `running` 同形，没有运行时为 `null`。「没有当前轮」时提前返回的精简响应同样带这个字段。实现位置在 `scripts/server.mjs` 的两个路由分支，运行状态取自运行账本（`scripts/lib/cron-tasks.mjs` 已有只读视图 `i_cronTasksView`，可复用其中 `running` 的组装）。
2. **页面**：AI 分析 / AI 开发页签的横幅改从这两个接口响应的 `cronRun` 取数——进入页签的取数与停留期间的轻量刷新都走 `refreshBatch` / `refreshRefine`（`scripts/web/actions/app.mjs`、`tasks.mjs`），在那里把 `cronRun` 收进页面状态；`f_cronRunBannerHtml`、`f_syncCronBanner`、`f_cronAbortConfirm` 改读这份新数据。横幅的出现 / 消失沿用就地同步（BUG-20261204-005），不整板重建面板。
3. **过期横幅**：AI 页签不再读可能过期的 `state.cronTasks.running`，从「定时任务」页签切过来后，下一拍取数即以真实运行状态为准。
4. **不新增定时任务接口请求**：停在 AI 页签时不调 `refreshCronTasks`，BUG-20261212-006 的 SC-06 / SC-07 保持通过。
5. **读取失败**：当前轮接口失败时沿用面板既有行为（提示错误、保留上次数据），横幅保留上一次内容，恢复后下一拍更正（分析轮补充口径，见 README EXPECT-04）。

具体实现方式（状态放在哪、函数怎么拆）由开发决定；上面是必须满足的行为与约束。

**开源选型（REQ-20260909-015）**：本单不引入新的开源库——改动是在现有接口响应里加一个字段、页面改读另一份数据，都是项目自有代码，没有可用第三方库替代的必要，也不涉及复制开源源码，故不创建 licenses.md。

## 风险与边界

- **两份数据并存**：定时任务页签仍读 `state.cronTasks`，AI 页签横幅读 `cronRun`。两者来自同一运行账本，但取数时机不同；开发要避免停在 AI 页签时被过期的 `state.cronTasks.running` 覆盖（SC-05 守这条）。
- **接口响应变大**：两个接口每次多带一个运行对象（含阶段进度）。`stages` 与 `elapsedMs` 的结构沿用现有口径，页面做签名比对时应沿用「剔除 `elapsedMs`」的做法，避免运行期间每 2 秒整板重绘。
- **字段名是契约**：`cronRun` 由分析轮拟定，用例按它断言；改名需回分析修订用例。
- **不改的部分**：横幅文案与样式、`/api/cron-tasks` 接口、主刷新链停拍、BUG-20261212-006 的轻量刷新节拍、需求模块与 AI 总结 / AI 翻译页签的行为。
- **未单独覆盖**：浏览器刷新后落在任务模块、AI 开发页签的接口读取失败（与已覆盖通道同形），见 test-cases.md「未覆盖范围」。

## 返工记录（2026-12-13，从开发轮交回分析）

**为什么返工**：开发轮实现完成后实测本单 7 例 6 过 1 败，唯一红灯 SC-07 不是功能缺陷，而是用例自身的「失败确已发生」完成点写错了位置——它在面板外等 `#toast` 出现注入文案，而读取失败的实际既有提示方式是在面板内显示 warn notice（「读取失败：原因」，不经 toast）。开发轮以 `atb return-analysis` 交回分析修订（运行 run-20261213-981）。

**证据（run-20261213-981，探针复刻 SC-07 装配实测）**：注入 `GET /api/refine/current` 500 后，8～15 秒内 `#toast` 始终不出现（false）；同一时刻面板内 `.notice.warn` 已含注入原因（true）；横幅恰好保留 1 条且仍写明「等待定时测试结束」。与既有口径一致：REQ-20261201-012 SC-38（已合入用例）规定当前轮读取失败在面板内显示「读取失败：原因」+「重试」；`scripts/web/actions/app.mjs` 中 BUG-20261212-006 注释明言「读取失败由面板自己的失败提示呈现，不弹 toast」；本单 README EXPECT-04 也写「页面按既有方式提示错误」——既有方式即面板 notice。证据文件在 `agent-team-board/runtime/dispatch/runs/run-20261213-981/`（`evidence-sc07-probe.md` 等）。

**修订决定**：把 SC-07 的完成点从「等 `#toast` 出现注入文案」改为「等面板内含注入原因的 warn notice（`#runsView .notice.warn`）出现」。这不是放宽断言：预期事实没有变——读取失败必须被页面提示、横幅必须保留恰好一条、恢复后必须移除；改的只是「等到失败提示出现再核对横幅」这个完成点的观测位置，从实际不存在的 toast 改到既有行为的真实呈现位置。其余断言原样保留；测试方法名与文件不变（引用块与登记时逐字一致），SC-01 至 SC-06 与 EXPECT-04 口径复核后无需改动。

**修订后验证（本轮实测，工作区 `atb/BUG-20261212-007`）**：本单 7 例全绿（`node --test scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs`）；`npm run lint` 0 错误 0 警告；回归 `panel-light-refresh-bug-20261212-006.test.mjs` 3 例全过（停在 AI 页签不新增定时任务请求的边界保持）；SC-TP-01 通过（横幅已恢复）。修订只动了用例与文档，未改业务源码；实现仍为停放现场提交 `5ca5a413`，随开发阶段合回。
