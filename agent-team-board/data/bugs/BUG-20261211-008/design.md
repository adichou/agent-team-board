# 设计 — BUG-20261211-008 t_mock 冻结时钟下 i_openBoard 页面用例合入 REQ-20261211-001 后超时卡死

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261211-001（编号经 `atb list` 核验真实存在）。代码提交 2dbef171「feat: serve 等待看板启动改走 lite-timer，缺省端口用例不再真实等待 5 秒」把 scripts/atb.mjs 里 serve 两处等待共用的 `f_sleepMs` 定时器，从全局 setTimeout 改成 `import { setTimeout } from 'litenvi-node/lite-timer.mjs'` 具名导入。

## 根因分析

按因果链讲清楚（每一环都有代码位置可核对）：

1. **lite-timer 的虚拟时钟是模块级单例**（litenvi-node/scripts/lite-timer.mjs 的 `f_clock`）：同一进程里任何模块一旦调用 `t_mock()`，所有静态导入了 lite-timer 定时器的模块——不管是不是注入目标——的定时器都一起切进冻结时钟，直到有人 `t_advanceMs` 推进。
2. **REQ-20261211-001 把 serve 的等待接进了这个单例时钟**：之前 `f_sleepMs` 用全局 setTimeout（原生实现，lite-timer 不触碰宿主全局，冻结影响不到它）；改后 atb.mjs 自己静态导入了 lite-timer 的 setTimeout，于是任何测试 `t_mock` 都会把 serve 等待一起冻结。
3. **页面用例的装配不驱动时钟**：i_openBoard → f_ensureServer（scripts/tests/lib/lite-board.mjs）spawn `atb serve`（lite-child_process 虚拟子进程，进程内执行真实 CLI 逻辑）后只 `await liteChildProcess.waitForClose(child)`——没有任何「推进 lite-timer」的循环。
4. **serve 冷启动首轮等待必然挂死**：启动轮询是「先 `await f_sleepMs(200)` 再探测」的循环（scripts/atb.mjs f_serveCmd 冷启动分支），这个 200ms 定时器挂在冻结时钟上永不触发 → serve 不退出 → waitForClose 不返回 → 首个开板的用例挂到运行器超时，整文件连坐。
5. **为什么 REQ-20261211-001 自身验证没发现**：项目 litenvi 策略只跑本单目标用例；serve 三用例自带 serve-clock.mjs 的 `i_driveServeTicks` 驱动且不冻结时钟开板，全绿。受影响面是「冻结先于本文件首例 i_openBoard」的用例——scripts/tests/ 下共 39 个文件引用 lite-timer（其中 ui/tasks 下 28 个），隔离实验确认 cron-run-trigger 与 REQ-20261210-013 的 SC-3/4/8/9/10 挂死；本单又以红灯用例 SC-01/02 实测复现（复现记录见 test-cases.md）。

## 方案

人工已在看板裁定（REQ-20261210-013 hold q1 答复，2026-12-11T13:11Z）：**新登一个 Bug 实施（即本单）、不回退 REQ-20261211-001、修复落在 i_openBoard 装配层 scripts/tests/lib/lite-board.mjs、不并入 REQ-20261210-013。**

**开源选型（REQ-20260909-015）**：不引入新库——复用依赖里已有的 litenvi-node lite-timer（MIT 白名单内， licenses.md 既有登记体系不变）与项目内 serve-clock.mjs 既有驱动模式，无 vendor、无新增 licenses.md 义务。

给开发的具体落点建议（分析不实现，交开发按红灯用例驱动）：

- f_ensureServer 在 spawn serve 之后、`await waitForClose(child)` 处，改为「等待关闭与虚拟时钟驱动并行」：当 lite-timer 处于冻结态（可用 `t_advanceMs(0)` 探测——未 mock 时它会抛错，据此分辨）时，按 serve-clock.mjs 既有的「排空待处理事件 → 推进 stepMs → 再排空」循环逐轮推进（step 取 200ms 与 serve 启动轮询同拍，轮数上限覆盖 25×200ms + 10×250ms 的两处等待预算），直到子进程关闭或轮数用尽（用尽即装配失败，报错信息沿用现有格式）；未冻结时维持纯 waitForClose，行为一字不变。
- 驱动循环建议在 lite-board.mjs 内实现或与 serve-clock.mjs 下沉共享；若改 serve-clock.mjs 本体，须同步复跑它的三个消费用例（serve-beta-mode / serve-command-module-mode / serve-probe-recovery，EXPECT-03 的不回退边界）。
- 不修改 scripts/atb.mjs（业务入口），不动 lite-timer 包。

## 风险与边界

- **驱动推进的外溢**：推进 lite-timer 时钟会同时推进同进程其他冻结定时器（如被注入的 cron-tasks.mjs 的 tick）。首例开板时任务卷尚未播种（装配先于逐例复位与播种），cron tick 空转，无业务外溢；此语义与 cron 用例既有的显式推进同源，不算穿透。
- **次要挂点**：探活复探（f_confirmProbe）与端口释放等待（f_waitPortFree）两处等待同走 f_sleepMs。常规页面开板走不到这两条路径（仅「健康慢恢复」与「版本过旧自动重启」分支触发）；开发实现按同一驱动机制一并覆盖，分析阶段未为它们单独立例（见 test-cases.md 未覆盖范围）。
- **红灯守护的真实时限**：SC-01/02 的 20 秒竞赛守护只作挂死兜底，不用于时序判定；修复后两例应在秒级完成，若修复后逼近守护上限须回头查驱动效率。
- **修复后的回归义务**：本单 SC-01/02 转绿；受影响的 cron 系文件至少全文件复跑 cron-run-now 与 cron-tick-idle；REQ-20261210-013 按其 hold 决议在其工作区同步 dev 后补跑 SC-3/4/8/9/10，补跑不过不得收口（该单既定边界，不是本单义务，但本单合入是它的前置）。

## 实施记录（开发轮，2026-12-11，by zcode-dev-openboard-clock）

按人工裁定方案实施：修复只落在 `scripts/tests/lib/lite-board.mjs` 装配层，不回退 REQ-20261211-001、不改 scripts/atb.mjs、不动 lite-timer 包。引入来源：REQ-20261211-001（atb list 核验）。

**装配层改动（lite-board.mjs）**

- 新增文件私有 `f_waitForServeClose(child, stderrText)`，替换 `f_ensureServer` 里裸的 `waitForClose`：等待关闭与虚拟时钟驱动并行。
- 冻结探测：`liteTimer.t_advanceMs(0).then(() => true, () => false)` 归结成布尔——未 t_mock 时 t_advanceMs 以拒绝收场（原生透传）。不用 try/catch 分支变量：lint 调用链分析按值走路径（test-entry-analysis 的 IfStatement 求值），catch 里给布尔赋 `false` 会被判成「未冻结」恒真、只走提前 return，t_mock 装配点不可达而使用点仍登记，产生「有使用无装配」误报；Promise 链归结对分析保持未知，两条路径都可达，运行语义不变。
- 未冻结：纯 `waitForClose`，行为与改动前一字不变（绝大多数 UI 用例走这条路径）。
- 冻结：复用 serve-clock.mjs 既有 `i_driveServeTicks(200, 60, () => closed)`——「排空待处理事件 → 推进 200ms → 再排空」逐轮并行驱动，step 与 serve 启动轮询同拍，60 轮覆盖两处等待预算（启动轮询 25×200ms + 探活复探 10×250ms 合计至多 45 拍）；子进程先关即返，轮数用尽仍未关按装配失败抛错，报错沿用「看板 CLI 装配失败（…）」既有前缀格式。serve-clock.mjs 本体零改动（三消费用例的驱动语义无接触面）。
- 装配纪律补证（atb/no-unmocked-litenvi-in-test）：lite-board.mjs 引用 lite-timer 后，所有 i_openBoard 消费链都「使用」lite-timer。对齐 f_ensureServer 对 lite-http/lite-server 等五门面的既有模式补齐证据——冻结分支内 `liteTimer.t_mock()`（幂等：无 now 实参不改写既有纪元与到期队列，运行到此处时钟必已由用例冻结，是空操作；未冻结用例不执行该分支）+ 文件级 after 兜底 `liteTimer.t_unmock()`（幂等，正常由各例 t.after 自行还原）。不改规则、不改配置，运行语义不变。

**红灯用例守护的悬空定时器清理（serve-boot-frozen-clock-bug-20261211-008.test.mjs）**

- 现象：修复后两例秒级转绿，但文件级耗时仍 20.6 秒——`Promise.race` 不取消败者，work 落定后 20 秒守护的原生 setTimeout 句柄仍挂在事件循环上，进程要等守护到期才退出（单例运行实测：用例 314ms、文件 20.25s）。对照既有 UI 文件收尾仅 ~0.2s，属本文件守护的资源清理缺口，不是装配驱动慢（开板实测 302ms，远低于守护上限）。
- 处理：守护定时器改为 work 落定即 `clearTimeout` 撤销（`revokeGuard`），断言与守护语义一字未动，定时器仍保持 `Promise.race` 数组成员执行器的 lint 放行形态。文件级耗时 20.6s → 1.1s，符合 REQ-20261202-002「不留真实时间流逝的等待残留」。

**验证（工作区全量，详见 test-report.md）**

- SC-01/SC-02：红（各 ~20s 守护判负，ERR_ASSERTION，整文件 40.3s）→ 绿（659ms / 190ms，整文件 1.1s）。
- 挂死复现文件 cron-tick-idle-req-20261208-006：修复前首例 25s 运行器超时整文件 0 通过 → 修复后 1 例通过，整文件 615ms。
- `npm test` 全量与 `npm run lint` 结果见 test-report.md（本轮收口数据）。

**全量发现的遗留问题（如实记录，不在本单修复面内）**

- `npm test`（默认命令，无单测超时）会在 `scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` 上永久挂死：该文件自带装配（不导入 lite-board.mjs，不消费 i_openBoard），在 spawn `atb serve` 之前自行 `liteTimer.t_mock({ now })`（其 153 行）后裸 `waitForClose`（196 行）——命中同一缺陷（REQ-20261211-001 把 serve 等待接进 lite-timer），但不在人工裁定的修复面（lite-board.mjs）内，且属他人条目（BUG-20261204-006）交付的用例文件，本单不得改用例。其余 bin 文件（cron-abort-group-kill / cron-shutdown-cleanup / cron-real-two-step / service-lifecycle / serve-beta-title）均只 mock fs/http/server/process 门面、不冻结 lite-timer，serve 等待走原生定时器，不受影响；serve 三用例自带 i_driveServeTicks 驱动，也不受影响。此文件为全量中唯一挂死点（队列在它之后的所有文件因挂死未起跑）。
- 处置：全量验证改用 `node --test --test-timeout=60000` 强制完成；该遗留挂死建议另行登记 Bug（同一根因的第二处装配面，修复方式与本单同构：装配层等待关闭与虚拟时钟驱动并行）。分析轮影响表「约 20+ 个文件随本单修复转绿」的口径对 ui 系（经 i_openBoard）成立，对这一 bin 文件不成立，属分析轮影响面排查的遗漏，在此如实补记。

**全量最终结果（--test-timeout=60000 强制完成，2038 用例：2031 过 / 6 失败 / 1 取消，约 214 秒）**

失败逐一甄别（每例均单独复跑取证）：

1. `cron-shutdown-paths-bug-20261204-006`（bin，文件级超时）：上条已述的既有挂死，与本单改动无关（该文件不导入 lite-board，改动前后行为相同）。
2. `cron-tasks-result-req-20261204-002` SC-01（页签六→五）：**dev 上既有失败**——期望含「AI 测试」页签，而 REQ-20261210-011「AI 测试功能下线」（提交 7defa774）已移除该页签，属过期用例；本单改动前它也失败（该文件不冻结时钟，与本单改动零交集），单独复跑同样失败。
3. `npm-otp-req-20261210-005` SC-8-01（等待态呈现验证网址）：**并行负载偶发**——单独复跑整文件 12/12 全过（SC-8-01 仅 994ms）。
4. `cron-run-now-req-20261130-004` SC-MR-01（triggerAt 应为受理时刻）、`cron-stage-marker-req-20261204-001` SC-08（静态检查结束时间）、`cron-stage-run-req-20261204-001` SC-01（静态检查开始时间）、`cron-two-step-order-req-20261209-001` SC-2S-01（静态检查开始时间）：**本单修复的固有外溢**，如实呈现如下——这四例冻结时钟的纪元做**精确相等**断言（如 `triggerAt === 纪元`），而开板驱动必然推进共享虚拟时钟（单跑实测 +4.6～6.2 秒，负载下更多；推进量取决于 serve 守护进程真实模块加载相对虚拟推进的滞后，非零不可避免）。REQ-20261211-001 合入后它们挂死（0 通过），本单修复后可运行、但精确断言转为确定性失败（单独复跑逐例复现，且各文件其余用例全过）。要恢复绿色须修订这批他人条目已确认用例的时间断言口径（如相对断言），超出本单权限（AGENTS.md：不得代替人工修订已确认用例），在此如实交人工决策；design 风险节「cron tick 空转无业务外溢」的判断只覆盖了 tick 触发、漏了时间戳维度，一并补记。

本单净效果：全量通过数由修复前的 391（且其后约 1600 例因挂死无法起跑）提升为 2031 过 / 6 失败（全部逐例甄别如上）；本单登记用例 SC-01/SC-02 绿，lint 0 错 0 警。
