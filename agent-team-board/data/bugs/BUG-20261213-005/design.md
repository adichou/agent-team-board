# 设计 — BUG-20261213-005 浏览器资源回归用例读取已退役的时钟模块，导致全量测试中断该文件

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261208-006（界面测试的时钟统一到 page.clock，退役 lite-browser-timer；编号经 `atb list` 核验真实存在，状态 done）。

该单把看板轮询改回页面原生 `setInterval`、从 `scripts/web/index.html` 的 import map 与开发态资源白名单删除 `litenvi-node/lite-browser-timer.mjs`，并在 litenvi-node 上游同步删除模块文件（当前锁定 1.2.0 已无该文件）。迁移时它删除了 `ui/tasks/browser-timer.test.mjs` 中依赖该资源的「同源模块资源白名单」「模块故障可诊断恢复」两个用例（退役行为改由 `browser-timer-retire-req-20261208-006.test.mjs` 反向断言），并在头注释写明「同源白名单与故障可诊断的通用约束由 `browser-vendor-resource-req-20261208-005.test.mjs` 的剪贴板/事件观察模块用例继续守护」——但被点名继续守护的文件本身仍在模块顶层 `import.meta.resolve` + `readFileSync` 已删除的 timer 文件（REQ-20261208-005 写 SC-RES-03 时为「周期 gate 清理配对」服务的装配遗留），退役后整个文件加载即 ENOENT。证据：BUG-20261213-002 全量日志 `fulltest-2026-12-13T06-17-07-380Z.log` 第 5843 行起的加载错误；排查过程见下方根因分析。

## 根因分析

- **崩溃点**：测试文件模块顶层（加载阶段即执行）的 `const f_TIMER_FILE = fileURLToPath(import.meta.resolve('litenvi-node/lite-browser-timer.mjs'))` 与 `const f_TIMER_SOURCE = readFileSync(f_TIMER_FILE, 'utf8')`。依赖包内该文件已随 REQ-20261208-006 删除，`readFileSync` 抛 ENOENT，node:test 把它判为文件级 `testCodeFailure`（exitCode 7），文件内 3 条用例零执行。
- **为什么会读这个文件**：REQ-20261208-005 写 SC-RES-03（依赖缺失故障注入）时，lite-fs 卷替换会把依赖模块一并落进空卷，当时共享页的周期 gate 清理配对（lite-board 旧 `timerMock` 装配）需要 timer 模块可按包名解析，所以故障期间要把 timer 源码写回卷内——读取文件源码就是为这个写回服务的。REQ-20261208-006 把轮询改回原生 `setInterval` 并删除周期 gate 装配后，写回已无存在理由，但对 timer 文件的顶层读取残留在文件里，成为加载期地雷。
- **上下文调用链核查**（步骤四）：本文件读取 timer 只服务 SC-RES-03 装配，无其他使用点。生产侧 `scripts/web/actions/board.mjs`（轮询）、`scripts/web/index.html`（import map）、`scripts/lib/browser-timer-resource.mjs`（白名单）、`scripts/tests/lib/lite-board.mjs`（夹具 pageClock 统一入口）均已在 REQ-20261208-006 完成迁移；`grep -rn "lite-browser-timer" scripts/` 其余命中均为注释，或为退役守护用例里有意保留的 404 断言地址（`browser-timer-retire-req-20261208-006.test.mjs`）——实际读取已退役文件的只有本单目标测试文件，无同类残留需要扩大修复。

## 方案

只改测试装配，不改生产代码（生产实现已随 REQ-20261208-006 正确迁移）：

1. 删除文件顶层对 `lite-browser-timer.mjs` 的 resolve 与读取（`f_TIMER_FILE` / `f_TIMER_SOURCE`），文件恢复可加载。
2. SC-RES-03 装配去 timer 化：删除「定时器模块写回卷内」，打开看板改经 pageClock 统一入口（`i_boardData({ pageClock: true })`）预装并暂停页面时钟——原生 `setInterval` 轮询被冻结，换卷窗口内不产生页面轮询读写，替代退役前写回 timer 所承担的窗口保护职责。
3. SC-RES-02 白名单表外路径清单并入已退役地址 `/vendor/litenvi-node/lite-browser-timer.mjs`（404，与 REQ-20261208-006 退役守护用例双覆盖，护栏强化不另立用例）。
4. 三条用例方法名保持不变（`test_SC_RES_01_…` / `test_SC_RES_02_…` / `test_SC_RES_03_…`），REQ-20261208-005 用例文档的既有登记引用不受影响；SC-RES-01 断言零改动。

验证口径（litenvi-node v2）：`npm run lint`（0 错误 0 警告）+ `node --test scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs`（退出码 0、3 条用例全过）。修订前该文件在加载期 ENOENT 崩溃（exitCode 7）；修订后实测 3 pass / 0 fail。本单无红灯用例（被修的是测试装配自身，退役 404 行为已有绿灯守护），分析回执按 `--no-red-tests` 声明交人工核对。

**开源选型（REQ-20260909-015）**：本单只修订既有测试装配，不引入任何新依赖，不创建 licenses.md。

## 风险与边界

- 本单只恢复 REQ-20261208-005 守护文件的执行能力，不改变任何生产行为与既有断言口径；浏览器资源的白名单/回源/故障守护回到有人看守状态。
- 已退役路由 404 由本文件 SC-RES-02 与 REQ-20261208-006 退役守护用例双覆盖；若未来白名单再调整，两处检查需同步。
- 全量测试其余失败项归 BUG-20261213-002 汇总处理，不在本单范围；本单修复合回后由 BUG-20261213-002 复测确认该文件不再中断全量。
