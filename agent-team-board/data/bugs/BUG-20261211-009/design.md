# 设计 — BUG-20261211-009 cron-shutdown-paths 全量测试挂死：bin 自带装配冻结时钟后裸等 serve，属冻结时钟缺陷的第二处装配面

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261211-001（编号经 `atb list` 核验真实存在，当前 in-progress）。代码提交 2dbef171「feat: serve 等待看板启动改走 lite-timer，缺省端口用例不再真实等待 5 秒」把 scripts/atb.mjs 里 serve 两处等待共用的 `f_sleepMs` 定时器改成 `import { setTimeout } from 'litenvi-node/lite-timer.mjs'` 具名导入。
- 裸等 serve 的装配本身更早：cron-shutdown-paths 用例文件由 BUG-20261204-006 交付（提交 8025f064，2026-12-06），自带装配从创建起就是「冻结时钟 + 裸 waitForClose」。REQ-20261211-001 合入前 serve 等待走原生定时器，冻结影响不到它，文件一直正常；合入后该文件即挂死。与 008 同源归因：缺陷在「REQ-20261211-001 把 serve 等待接进 lite-timer 单例时钟」与「该装配不驱动时钟」的叠加，前者是引入动作。

## 根因分析

按因果链讲清楚（每一环都有代码位置可核对）：

1. **lite-timer 的虚拟时钟是模块级单例**：同一进程里任何模块一旦 `t_mock()`，所有静态导入了 lite-timer 定时器的模块的定时器都一起切进冻结时钟，直到有人 `t_advanceMs` 推进（008 design.md 根因第 1 条，同一机理）。
2. **REQ-20261211-001 把 serve 的等待接进了这个单例时钟**：scripts/atb.mjs 的 `f_sleepMs = (ms) => new Promise((r) => setTimeout(r, ms))` 走 lite-timer，serve 冷启动启动轮询（25×200ms）、探活复探（10×250ms）、端口释放等待都在它上面。
3. **cron-shutdown-paths 自带装配不驱动时钟**：该文件的 f_openBoard 在 spawn `atb serve` **之前**执行 `liteTimer.t_mock({ now: '2026-11-25T10:00:30.000Z' })`（约 153 行，冻结纪元是它的既有装配语义），随后裸 `await liteChildProcess.waitForClose(cli)`（约 196 行）——没有任何「推进 lite-timer」的循环。该文件不导入 lite-board.mjs，不吃 008 对 i_openBoard 的修复。
4. **serve 冷启动首轮等待必然挂死**：f_serveCmd 冷启动分支是「先 `await f_sleepMs(200)` 再探测」的循环，第一个 200ms 定时器挂在冻结时钟上永不触发 → CLI 永不退出 → waitForClose 不返回 → 文件首例挂死。node --test 默认无单测/单文件超时，全量 `npm test` 在此永久阻塞，队列在后的文件全部不起跑（008 全量台账实测；本轮 2026-12-12 复测确证，见 README 复现步骤）。
5. **为什么 REQ-20261211-001 与 008 都没拦住它**：REQ-20261211-001 只跑本单目标用例（serve 三用例自带 `i_driveServeTicks` 驱动且不冻结时钟开板，全绿）；008 的人工裁定把修复面圈定在 lite-board.mjs（i_openBoard 装配层），且 cron-shutdown-paths 属他人条目（BUG-20261204-006）交付的用例文件，008 不得改用例，故如实记为遗留挂死并建议另开本单。

## 方案

**开源选型（REQ-20260909-015）**：不引入新库——复用依赖里已有的 litenvi-node lite-timer（MIT 白名单内，licenses.md 既有登记体系不变）与项目内 scripts/tests/lib/serve-clock.mjs 既有驱动模式，无 vendor、无新增 licenses.md 义务。

修复方向沿 008 同构（README 已写明「不回退 REQ-20261211-001」）：**bin 装配层的 serve 等待接虚拟时钟驱动**。给开发的具体落点建议（分析不实现，交开发按红灯用例驱动）：

- cron-shutdown-paths 的 f_openBoard 在 spawn serve 之后、`await waitForClose(cli)` 处，改为「等待关闭与虚拟时钟驱动并行」：冻结态探测（`liteTimer.t_advanceMs(0)` 未 mock 时拒绝，经 Promise 链归结成布尔——008 在 lite-board.mjs 已验证该写法，避免 try/catch 分支变量被 lint 链路分析误判）；未冻结维持纯 waitForClose（行为一字不变）；冻结态按 serve-clock.mjs 既有 `i_driveServeTicks(200, 60, () => closed)` 逐轮推进（step 200ms 与启动轮询同拍，60 轮覆盖 25×200ms + 10×250ms 两处等待预算至多 45 拍），轮数用尽仍未关按装配失败抛错。
- 本单红灯文件 serve-boot-frozen-clock-bug-20261211-009.test.mjs 的装配等待做同样处理——它就是第二处装配面的化身，修复后与 cron 文件一起转绿。
- **驱动等待建议下沉共享**：三处（lite-board.mjs 的 f_waitForServeClose、cron 文件、本单红灯文件）同一形态，可把「冻结探测 + 驱动等待关闭」提取成 serve-clock.mjs 的导出（如 `i_waitForServeClose`），lite-board.mjs 改为委托。若改 serve-clock.mjs 本体，须同步复跑它的三个既有消费用例（serve-beta-mode / serve-command-module-mode / serve-probe-recovery，不回退边界）；不改本体则零接触面。
- 不修改 scripts/atb.mjs（业务入口），不动 lite-timer 包，不回退 REQ-20261211-001；cron 文件三例的输入、操作与断言一字不改，只修装配等待。

**待确认建议（交人工决策，不属本单缺陷面）**：全量运行器超时兜底——`npm test`（node --test）默认无超时，任何未来的装配挂死都会再次无限阻塞全量。可评估给 npm test 加 `--test-timeout`（如 008 全量验证实际使用的 60000ms 口径），让挂死变成有界失败。这是全量运行行为的全局变更（影响所有用例的超时口径），本单方案不包含它，仅作建议记录。

## 风险与边界

- **驱动推进的外溢**：推进 lite-timer 时钟会同时推进同进程其他冻结定时器。cron 文件装配在 spawn 时任务卷尚未播种（定时任务在装配返回后才经 API 创建），启动阶段 tick 空转，无业务外溢；本单红灯文件不涉及 cron，无此面。
- **时间戳精确断言核查（008 的教训）**：008 发现四例他人条目用例对冻结纪元做精确相等断言，驱动推进使其转为确定性失败。本单已逐一核对 cron-shutdown-paths 三例的时间口径：QA05/QA06 只断言 `runs[0].status`（running 等），QA07 是「关停前后 runs[0] 快照 deepEqual」对照，均无 epoch 精确相等断言——驱动推进不破坏它们，修复后应直接转绿；开发复跑时若见时间类失败，先按本条甄别而非改断言。
- **次要挂点**：探活复探（f_confirmProbe 10×250ms）与端口释放等待（f_waitPortFree）同走 f_sleepMs。cron 文件与本单红灯用例的常规冷启动走不到这两条路径（仅「健康慢恢复」与「版本过旧自动重启」分支触发）；开发按同一驱动机制一并覆盖，分析未单独立例（见 test-cases.md 未覆盖范围）。
- **关停阶段不驱动**：装配修复的驱动范围只覆盖「等 serve CLI 关闭」；三例的关停段（SIGINT/SIGTERM 后的子进程收口）在 008 合入前就在冻结时钟下通过，不依赖时钟推进，修复不触碰。
- **红灯守护的真实时限**：20 秒竞赛守护只作挂死兜底，不用于时序判定；修复后冷启动应在秒级完成（驱动方案自证实测 69ms 量级），若修复后逼近守护上限须回头查驱动效率。守护定时器在 work 落定即 clearTimeout 撤销（REQ-20261202-002 不留真实时间等待残留，008 实施轮已验证此纪律）。
- **修复后的回归义务**：本单 SC-01/SC-02 转绿；cron-shutdown-paths 三例全文件复跑转绿；若 serve-clock.mjs 本体被改动，同步复跑其三个消费用例。cron 文件属 BUG-20261204-006 交付物，本单只修装配不改断言，收口时在 test-report 如实记录改动范围。
