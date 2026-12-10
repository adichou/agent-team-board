# 设计 — REQ-20261208-006 界面测试的时钟统一到 page.clock，退役 lite-browser-timer

> 分析阶段（refine-1，RUN-ID run-20261209-224856-d2ad）补充。开发实现前请通读「方案」与「风险与边界」。

## 背景

看板界面测试的时间控制要统一到 `page.clock`，退役 `lite-browser-timer`，并治理四类测试耗时。需求事实与痛点见条目 README，本文件只写怎么改、怎么验证、哪里有坑。

## 方案

### 1. 页面侧：轮询改回原生 setInterval（SPEC-01/SPEC-02）

- `scripts/web/actions/board.mjs` 删除 `import { setInterval, clearInterval } from 'litenvi-node/lite-browser-timer.mjs'`，改用全局 `setInterval` / `clearInterval`。`startPolling` / `stopPolling` / 在途保护逻辑不动。
- 删除 `scripts/web/index.html` import map 里的 `litenvi-node/lite-browser-timer.mjs` 映射；删除 `scripts/lib/browser-timer-resource.mjs` 的登记与 `scripts/lib/development-testing.mjs` 白名单里的 `lite-browser-timer.mjs` 条目。`browser-timer-resource.mjs` 若因此变空壳，整个文件一并删除（调用点同步清理）。
- 实测依据（本轮探针）：门面在模块加载期捕获全局 `setInterval`，无论时钟先装还是装完重进页面，`runFor` 都推进不了门面注册的轮询；原生 `setInterval` 在页面脚本执行前已被 Playwright 的初始化脚本替换为假时钟，加载期注册即受控——所以「改回原生」是 SPEC-01 红灯转绿的充分改动，无需其他配合。

### 2. 测试辅助：统一入口（SPEC-01/SPEC-05/SPEC-07）

- `lite-board.mjs` 的 `i_openBoard` 已有 `pageClock` 选项（本轮分析加入）：置真时在 `goto` 之前 `clock.install({ time: '2026-10-08T04:00:00Z' })` 并 `pauseAt(安装时刻 + 1 小时)`，随例 `t.after(resume)`。这是「先装时钟再加载」的唯一入口，暂停时刻恒晚于安装时刻，从根上消除 `Cannot fast-forward to the past`（陷阱 1）。
- `req-selectors.mjs` 的 `i_pausePageClock` 保留给「页面已打开后才需要冻结时间读数」的场景（搜索防抖类），随例恢复。两个入口都不让用例直接碰 `clock.install` / `clock.pauseAt`。
- 9 个直接调用 `clock.install` / `clock.pauseAt` 的测试文件（清单见 README 痛点背景）迁移到统一入口：需要管加载期定时器的用 `pageClock` 选项（必要时光标装好后重进页面，沿用 dispatch.test.mjs 的写法）；只需冻结读数的用 `i_pausePageClock`。
- 15 个用门面的测试文件迁移：`timerMock` / `i_setTimerMock` / `i_tickIntervals` 改成 `pageClock` 选项 + `runFor` 推进；断言逐条保留。`browser-signals.mjs` 与 `lite-board.mjs` 里的 `timerMock` 装配在最后一个使用方迁走后删除。

### 3. 定时任务调度器：按下一到点时刻检查（SPEC-04）

- 服务端 `scripts/lib/cron-tasks.mjs` 的 `i_ensureCronLoop` 现在是固定间隔 `setInterval`。产品侧改法：每次检查完成后，按「下一个可能到点时刻」安排下一次检查（下一 cron 分钟边界、最早 `nextAttemptAt`、`ATB_CRON_TICK_MS` 作上限兜底三者取最小），而不是固定间隔空转。
- 用例侧不引入 `litenvi-node` 新接口。观测口径：测试用 register hook 向 `cron-tasks.mjs` 注入 lite-timer 遮蔽绑定（与 cron-run-trigger 用例同型装配），注入时给定时器回调包一层计数壳（全局计数器 `__cronTimerFires`）——只统计调度模块自己的定时器被触发的次数，时钟语义不变，不属于自制 litenvi 能力。红灯实测：现状拨快一小时触发 36000 次（与登记时的实测一致）；改后断言 ≤10 次。断言场景（REQ-20261208-006 第 1 次开发交回分析后修订）：用「每小时至多一个到点分钟」的 `7 * * * *` 任务验证「≤10 次」——每分钟到点的任务一小时合法到点 60 次，按下一到点时刻调度的实现每个到点分钟各触发一次检查（停放实现实测 120 次），对它设 10 次上限与「到点任务照常启动」结构性冲突；每分钟任务的到点检查次数由既有启动/延后/终止断言口径守护。修订版用例在停放工作区实测：任务照常启动、触发 2 次（≤10）。

### 4. 请求体上限旋钮（SPEC-03）

- `scripts/server.mjs` 的 `BODY_MAX_BYTES` 改为模块加载期读取环境变量 `ATB_BODY_LIMIT_BYTES`：值为正整数时作为字节数上限，未设置或不是正整数时回退 12 MiB。与 `ATB_PORT` 同口径（模块加载期读取），装配服务前写入即可生效。
- 默认值 12 MiB 的证明方案（登记时留给分析阶段定）：既有 `body-limit.test.mjs` 的两条大文件用例改用小上限旋钮走同样代码路径（断言不变）；另保留一条「不设环境变量时 12 MiB+1 被拒、12 MiB-1 受理」的用例证明默认口径——这是证明默认值的最低成本（上限检查在读取请求体时进行，无法只用头部触发）。非法值回退用例：设 `ATB_BODY_LIMIT_BYTES=abc` 时 1 MiB 请求照常受理。

### 5. 静态规则与插件登记（SPEC-06/SPEC-07）

- 工厂 `createConfig` 新增选项 `fixedSleepAllowedFiles`（缺省 `[]`）：`no-fixed-sleep-in-test` 收紧为「测试目录出现真实 `setTimeout` / `setInterval` / `setImmediate` 调用即报错」后，清单内文件豁免。ATB 的 `eslint.config.mjs` 不传该选项；`litenvi-node` 仓库的配置传 `['scripts/tests/export/native-reference.test.mjs']`。从 `lite-timer` 导入的同名函数不算真实定时调用；`page.clock` 是页面一侧合法时钟，由统一入口规则另行约束。
- 新增一对规则语义（规则名与实现形态由插件仓库定，ATB 只约定行为）：(a) 用例文件里直接调用页面时钟的 `install` / `pauseAt`（挂在任何变量上的 `.clock.install(` / `.clock.pauseAt(` 调用形状都算）报 error；(b) 用例调用了页面时钟暂停必须在同一用例或适用收尾钩子里恢复（`resume`），漏恢复报 error。`fastForward` / `runFor` 推进与统一入口内部实现不在禁止之列。
- 插件仓库同步退役三处登记：`test-case-lifecycle.mjs` 配对表删 `lite-browser-timer` 行与 `lite-browser.mjs t_timer` 行、`no-unmocked-litenvi-in-test` 清单删 `lite-browser-timer`、清理规则测试删对应用例。
- 规则有效性证明（登记时约定「样例取自真实失败写法」）：应报错组=耗时用例闸门写法（`setTimeout(() => gate.resolve(), 500)`）与直接安装/暂停（含 `pauseAt(new Date())` 同刻竞态，SC-CONFIRM-31 的失败形状），已作为红灯用例登记在本仓库；不应报错组=lite-timer 装配用法（本仓库护栏用例已登记）与统一入口 `i_pausePageClock` 用法（由 5 条已迁移的搜索用例真实调用持续守护，插件仓库规则测试再补矩阵）。

### 6. 上游同步（litenvi-node 与 atb-eslint-plugin）

- `lite-browser-timer` 模块在 ATB 退役后无使用方。本轮核对了本机 `src/` 全部同级仓库：引用只出现在 litenvi-node 自身（模块、自身测试、文档）、atb-eslint-plugin（两处规则登记）、ATB（一处生产导入与测试装配）。**结论：建议从 `litenvi-node` 删除模块与 `t_timer` 驱动子对象，同步删自身测试、更新 README/GUIDE/FEATURE/AGENTS/SKILL 文档；插件按第 5 节删登记。** 是否还有本机之外的项目在用，属发布范围确认，见「待确认」。
- 上游删除后 ATB 需把 `package.json` 的 `litenvi-node` 依赖更新到删除版本并重装锁文件（`file:` 链接依赖，改上游代码即生效；版本发布流程见根 package.json 登记说明）。
- 上线顺序沿用登记时定案：先做退役与口径修改（本单主体，`page.clock` 成为规则承认的合法做法），再上「暂停配恢复」与「固定睡眠收紧」（这两条上线即扫出三个仓库存量问题，须等本单把 ATB 这边清干净——ATB 侧存量真实定时调用：`lib/dispatch-world.mjs` 一处（模拟子进程稍后输出；`codex-workdir-req-20261129-003.test.mjs` 一处随 REQ-20261209-003 删除）。改法：换成 `queueMicrotask` / `process.nextTick` 等不涉时间的延后执行，逐处核对调用方挂监听的时机；litenvi-node 侧约 32 处同型改法在上游处理）。

### 7. 耗时用例迁移口径（SPEC-08）

- BUG-20261203-005 的浏览器耗时用例（perf-cmd-log 文件 `testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId`）：`i_pausePageClock` 冻结时间读数 → 闸门扣住 `/api/item/<id>` 回包 → `runFor(500)` 推进页面时间 → 放行 → 断言 `record.requestMs === 500` 精确相等。依据：页面计时是 `performance.now()` 的调用期全局读取（scripts/web/actions/http.mjs），时钟安装后即受控（本轮分析核实），推进 500 毫秒即精确 500。服务端闸门等待本身仍是真实等待，但不再依赖「点击开销 ≤50 毫秒」这类下限断言。
- 同文件的其余用例（真实轮询等待）按 SPEC-05 的盘点口径迁移。

### 8. 本轮新增测试与运行方式（全部红灯，开发完成后转绿）

| 用例 | 文件 / 方法 | 验证 | 命令（仓库根执行） |
| --- | --- | --- | --- |
| 轮询由页面时钟驱动 | scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs / testPageClockDrivesBoardPolling | SPEC-01/03/05 | `node --test scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs` |
| 门面资源退役 | scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs / testBrowserTimerResourceRetired | SPEC-02 | `node --test scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs` |
| 到期检查不空转 | scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs / testCronDueCheckIdleEliminated | SPEC-04 | `node --test scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs` |
| 上限旋钮调小 | scripts/tests/ui/requirements/body-limit-knob-req-20261208-006.test.mjs / testBodyLimitKnobRejectsSmallOverLimit | SPEC-03 | `node --test scripts/tests/ui/requirements/body-limit-knob-req-20261208-006.test.mjs` |
| 闸门写法应报错 | scripts/tests/config/eslint.config.test.mjs / testGateStyleRealTimerReportedByFixedSleep | SPEC-06/08 | `node --test --test-name-pattern "REQ-20261208-006" scripts/tests/config/eslint.config.test.mjs` |
| 直接安装暂停应报错 | 同上文件 / testDirectPageClockInstallPauseReported | SPEC-07 | 同上 |
| （护栏）lite-timer 用法不报错 | 同上文件 / testLiteTimerAndUnifiedEntryClockNotReported | SPEC-06 不应报错组 | 同上（护栏，登记前已绿） |

lint：`npx eslint --max-warnings 0 <触及文件>`（与 `npm run lint` 同口径，本轮全部 0 错 0 警）。

## 风险与边界

- **陷阱 1（同刻安装暂停）**：暂停时刻必须晚于安装时刻。统一入口固定「安装时刻 + 1 小时」，用例不得再直接调 `clock.pauseAt(new Date())`（SPEC-07 规则拦下）。
- **陷阱 2（暂停后定时器不再自动到期）**：时钟暂停期间页面里的兜底定时器（如结果面板 300 毫秒挂出）永远不到点，用例要自己 `runFor(300)`。静态规则挡不住，评审把关。
- **陷阱 3（过渡态闸门要先装且别只扣一次）**：闸门必须先于触发操作装好，单次闸门会被别的操作顺带发出的请求占用。
- **轮询观测窗口**：`i_openBoard` 在页面就绪后才清点请求账目，首轮轮询不在账内；需要观测轮询的用例要么 `reload` 后数（本轮 RT-2 的做法），要么以清点后的增量为断言（RT-1 的做法）。
- **轮询红绿灯的边界**：RT-1 以 `/api/board` 请求增量为断言，推进两轮各至少一轮；不做「恰好一次」断言（在途保护会合并触发）。真实时间在暂停时钟下不会污染计数（推进调用间隔为毫秒级）。
- **RT-3 的计数壳**：只包 `cron-tasks.mjs` 经遮蔽注入拿到的定时器回调，不改变时钟推进语义；「恰好启动一次」类断言交给既有定时任务用例，本单用例的任务为 `7 * * * *` 单到点场景（一小时窗口内一个到点分钟），断言只取「启动过」。
- **上游联动**：`litenvi-node` 删除模块后，ATB 若残留导入会在启动/装配时立刻暴露（模块解析失败），不会静默；插件登记删除后，存量「未装配 lite-browser-timer」不再报错，属预期（模块同时已无人导入）。
- **既有用例影响**：断言内容全部不变，变化的是时间控制装配（迁移清单见下表），随本单开发阶段执行；不存在「改断言凑通过」。

| 受影响既有用例（族） | 文件 | 影响 | 修订动作 |
| --- | --- | --- | --- |
| 用到门面的 15 个测试文件（批量、轮询、定时任务） | scripts/tests/ui/tasks/*.test.mjs 等 | `timerMock`/`i_tickIntervals` 装配退役 | 开发阶段迁到 `pageClock` + `runFor`，断言不变 |
| 直接 `clock.install/pauseAt` 的 9 个测试文件 | 略（README 有清单） | 竞态与统一入口口径 | 开发阶段迁到统一入口，断言不变 |
| BUG-20261203-005 浏览器耗时用例 | scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs | 闸门写法与断言精度 | 开发阶段按第 7 节口径改写（`requestMs === 500`） |
| body-limit 两条大文件超限用例 | scripts/tests/ui/requirements/body-limit.test.mjs | 上限旋钮使小文件可超限 | 开发阶段改用 `ATB_BODY_LIMIT_BYTES` 小上限小文件，断言不变；另补默认 12 MiB 证明用例 |
| 「切项目清理选择并重发搜索」 | requirements-races.test.mjs | 暂用 `timerMock` 扣轮询 | 开发阶段迁 `pageClock`（轮询改原生后页面时钟可管住它） |

### 待确认

1. **`lite-browser-timer` 是否有本机之外的使用方**：本机 `src/` 同级仓库已核对（见第 6 节），外部使用方查不到，发布删除前请人工确认一次。确认前 ATB 侧退役照常进行（上游文件保留不影响 ATB 改回原生）。
2. **litenvi-node 侧约 32 处存量真实定时调用**：登记时只数了文件与计数，未逐处核对调用方挂监听的时机；上游按第 6 节改法逐个确认。
3. **SPEC-05 盘点清单**：以「断言前等待 ≥2 秒真实轮询」为准盘点（检索 `expect.poll` + `/api/board` 与「轮询」注释，初步命中 build-workflows 的 SC-BUILD-FLOW-13、worktree-records 族、loop-panel 族等）；完整逐例清单在开发迁移时按此口径落实并回填测试报告。

**开源选型（REQ-20260909-015）**：本单不引入新库（复用既有 Playwright `page.clock`、litenvi-node、atb-eslint-plugin），不创建 licenses.md。
