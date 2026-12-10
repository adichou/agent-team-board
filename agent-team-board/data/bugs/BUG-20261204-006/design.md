# 设计 — BUG-20261204-006 定时测试终止或服务重启后遗留测试子进程，重跑无超时

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：**REQ-20261030-001（任务模块定时任务能力）**。三处缺口全部属于该需求引入的定时测试执行面，归因证据（2026-12-04 `git blame` / `git log -S` 只读核实）：

1. **人工终止只杀直接子进程**（`i_abortCronRun`，`scripts/lib/cron-tasks.mjs` 约 L1342）：函数体随提交 882e8bd6（REQ-20261125-005 提交批次，同时带入开发中的 cron-tasks.mjs 初版 893 行）首次入库，终止口径（SPEC-08「杀子进程、账本记 aborted」）由 REQ-20261030-001 定义，随后 4d9a9bfa（REQ-20261030-001 主提交，2026-11-27）演进为现形态。「只对 `handle.child` 发 SIGKILL」从初版起就是现状态。
2. **失败重跑无超时**（`f_runNodeTest`，同文件约 L736）：外层框架随 882e8bd6 入库，「按失败用例 pattern 重跑目标文件」的形态由 4d9a9bfa（REQ-20261030-001 SPEC-10）引入；从引入起就只等 `close` 事件，没有时限。
3. **服务关停清单不含定时测试**（`f_shutdownServer`，`scripts/server.mjs` 约 L3955）：确认 / 核验测试的关停清理随 BUG-20260915-008（提交 55ccd1ab，2026-09-15）引入——当时定时任务尚不存在（REQ-20261030-001 两个多月后才登记）；REQ-20261030-001 增加定时测试子进程时没有同步接入服务关停登记，缺口归因于 REQ-20261030-001 未覆盖关停面，而不是 BUG-20260915-008。

登记时的「未定位」就此解除；若修复阶段发现新证据与本节冲突，以新证据为准并回写本节。

## 根因分析

三处缺口共享同一个底层原因：**定时测试的子进程没有按「进程组」管理，生命周期边界（终止、关停、超时）都只照顾了最上面一层**。

1. **进程树只杀一层**：全量阶段 spawn 的是 `npm test`（`f_executeRun`，约 L1075）、重跑阶段 spawn 的是 `node --test`（`f_runNodeTest`，约 L736），都没有设 `detached` 独立进程组。终止时 `i_abortCronRun` 只 `handle.child.kill('SIGKILL')`——杀掉 npm / node --test 本身，`node --test` 再拉起的测试文件执行进程不在信号范围内，成为孤儿（现场 8 个进程即此形态）。同仓库的确认 / 核验测试执行器（`scripts/lib/confirm-store.mjs` 的 `f_spawnTestRun`，约 L392）已经用「`detached` 独立进程组 + `process.kill(-pid)` 整组终止」解决了同一个问题，定时测试没有沿用。
2. **关停清单漏登记**：服务关停（`f_shutdownServer`）遍历的是 `confirmTaskChildren` 集合，其成员由确认 / 核验执行面在 spawn 时经 `onSpawn` 回调登记（`scripts/server.mjs` 约 L2444）；定时测试模块持有自己的运行句柄（cron-tasks.mjs 的 `f_ACTIVE`，进程内 Map），既不登记进关停集合，也没有向服务暴露「结束当前运行子进程」的入口——关停时定时测试的子进程无人处理。
3. **重跑只等事件不设时限**：`f_runNodeTest` 的返回 Promise 只在 `error` / `close` 时 settle，没有超时分支；测试文件挂住（如 `setInterval` 保活 + 永不 resolve）时 Promise 永不 settle，`f_rerunFailures` 与整轮 `f_executeRun` 随之挂起。账本停留 `running`，`f_tickProject`（约 L1256）见 `running` 即跳过、手动触发也被拒（约 L1332），整条定时测试通道停摆。

关联缺口（本次只记录、不在本单范围内修复）：

- **全量阶段 `npm test` 同样没有超时**：与重跑共用「只等退出」的写法，全量挂住时整轮同样停摆。本单按登记范围只处理重跑超时；全量超时是否补齐待人工决定。
- **cron 账本遗留 `running` 无启动恢复**：服务重启后遗留的 `running` 记录不会被标记 interrupted（核验 / 确认任务有 `recoverConfirmTasks` 同类机制，定时任务没有），只能靠人工「终止」清账。README EXPECT-02 已把登记时「下次启动标记 interrupted」的说法更正为「现状阻塞、待确认扩展」。

## 方案

三处修复，方向与登记时一致，落到实现上全部复用仓库既有模式，不引入新依赖：

1. **定时测试子进程按独立进程组启动**：`f_executeRun` 的 `npm test` 与 `f_runNodeTest` 的重跑 `node --test` 在 spawn 时加 `detached: process.platform !== 'win32'`（与 `f_spawnTestRun` 同口径），让每轮运行的进程树自成一个进程组。生产代码继续经 `liteChildProcess` 门面 spawn（未 mock 时透传原生），不绕开门面。
2. **终止与关停按进程组整组结束**：
   - `i_abortCronRun` 与确认测试的 `killGroup` 同构：优先 `process.kill(-child.pid, 'SIGKILL')`（非 win32），失败（ESRCH 等竞态）回退 `child.kill('SIGKILL')`；Windows 直接 `child.kill('SIGKILL')`。
   - 服务关停：cron-tasks 模块新增一个内部（`i_` 前缀、仅同包协作口径）查询 / 终止入口，或在 `f_executeRun` 启动时把子进程经回调登记进 server 的关停清单（沿用 `onSpawn` 模式）——两种接线取其一，以改动小、不引入跨模块状态为准；`f_shutdownServer` 在处理 `confirmTaskChildren` 的同一循环里覆盖定时测试子进程。**实施采用前者**：cron-tasks 导出 `i_killActiveCronChildren`，`f_shutdownServer` 在关停序列里调用（server.mjs 关停注释标注 BUG-20261204-006）。
   - 迟到回调抑制保持现状：`handle.aborted` 已让终止后的异步收尾不改写账本（约 L1088 / L1210 / L774 的现有分支），整组终止后孙进程的间接退出不会产生新的账本写入路径。
3. **重跑加超时**：`f_runNodeTest` 增加时限 `f_RERUN_TIMEOUT_MS = 10 * 60_000`（10 分钟，与 `scripts/lib/case-coverage.mjs` 的 `DEFAULT_TIMEOUT_MS` 同值——两者都是「整个测试文件一次运行」的上限，语义对齐）。**计时起点是「该次重跑子进程实际启动时刻」**：时限定时器与 `spawn` 同步注册，即每次重跑从自己启动起算 10 分钟——这符合 README EXPECT-03「单个文件的重跑超过时限后被视为未取得结果」的口径（时限属于单次重跑本身），不从任务触发时刻起算（run-20261204-214026-5831 续跑分析核实该口径并据此修订了 SC-BUG6-06 的用例时钟基准，见 test-cases.md「用例修订」）。到时按 `f_spawnTestRun` 的既有写法整组终止并把该轮按 `null` 处理：`f_rerunFailures` 现有逻辑对 `null` 结果已经走「`missingResults` → 摘要记『第 N 轮重跑未取得结果：相关用例按仍失败处理』→ 用例保留首轮错误进入下一轮」的完整路径（约 L786-L792），不需要新的落账口径。定时器用裸 `setTimeout` 标识（本文件的 litenvi 环境边界约定：定时器一律裸标识，测试经 register 钩子注入 lite-timer 遮蔽），到时或提前结束时清理定时器，避免悬挂。

**开源选型（REQ-20260909-015）**：不引入新库。进程组启动与整组终止是 Node `child_process` 内置能力（`detached` / `process.kill(-pid)`），仓库内 `f_spawnTestRun` 已有成熟用法；无可复用的成熟 npm 库能比内置能力更简单地解决，自研（沿用既有模式）成本最低。本单不创建 licenses.md（未使用新开源库）。

**litenvi 能力缺口（GAP）记录**：内置进程门面不模拟进程组语义——`lite-child_process` 的信号投递按 pid 精确匹配（负号 pid 不支持，`kill` 命令对 pid ≤ 0 直接回 usage 错误），因此「孙进程被整组结束」无法在内存世界黑盒断言。本单用例改断言可观测的等价事实：spawn 调用账本里的 `detached` 选项（`t_calls` 公开测试接口）+ 直接子进程被 SIGKILL 结束；孙进程级的最终效果只能在真实 OS 验证，已在 README 验收条件标注「开发完成后按复现步骤真机核验一次」。若后续要让该行为也能内存世界验证，需向 litenvi-node 提「进程门面支持 detached 进程组与负号 pid 投递」的需求（本节即需求草案素材），由人工决定是否提出；等待期间本单用现有断言口径推进。

## 实施记录（续跑 run-20261206-822）

主体修复（独立进程组、终止 / 关停整组结束、重跑超时）已随前轮收口合入 dev（提交 20c2891f，test 8025f064）。本轮续跑补上 AI 测试补充用例暴露的一处残留缺口（SC-BUG6-QA06 红灯）：

- **问题**：`i_killActiveCronChildren`（关停入口）只整组杀子进程，没有像 `i_abortCronRun` 那样给句柄置 `aborted`。重跑阶段关停时，挂住的重跑进程被杀、`close` 迟到回调返回部分结果，`f_rerunFailures` 把它当「未取得结果」接着起第二轮重跑——新起的进程落在服务正在退出的窗口里，之后无人结束，正是本单要消除的遗留形态。
- **修复**：`i_killActiveCronChildren` 遍历时先置 `handle.aborted = true` 再整组终止（与人工终止同构）。被杀子进程的 `close` 迟到回调在 `f_rerunFailures`（`if (handle.aborted) return null`）与 `f_executeRun`（两处 aborted 早退）短路——不再起新一轮重跑、不改写账本、不自动提 Bug；关停后账本遗留 `running` 的处理沿 README EXPECT-02 既定边界（人工终止清账）。单线程模型下信号处理器只在 await 挂起点插入，`handle.child` 在 spawn 后同步赋值，不存在「置了 aborted 又起新 spawn」的窗口。
- **验证**：SC-BUG6-QA06 修复前在「关停后不得再启动新的重跑」断言红（2 !== 1），修复后转绿；本单 5 个测试文件 10 条用例全绿；相邻回归（cron-run-trigger / cron-run-failure / cron-run-now / cron-coverage-duration、verify-async、service-lifecycle、cron-stage-marker / cron-stage-run / cron-duration-whole-round / cron-duration-qa-branches）实跑通过；全仓 `npm run lint` 0 错 0 警。
- **既有失败（非本单引入，不在本单修）**：`cron-duration-qa-branches-bug-20261204-007.test.mjs` SC-QA-03 与 `cron-stage-run-req-20261204-001.test.mjs` SC-02 在 dev 基线（主仓无本单改动）同样失败——前者属队列中 BUG-20261204-007 的用例（该单 planned 待开发），后者属 REQ-20261204-001（in-progress 待人工验收，SC-02 复跑可过、属时序抖动）。两者都有在途归属条目，不另登记新 Bug。



## 风险与边界

1. **范围外不改**：全量阶段 `npm test` 无超时、cron 账本遗留 `running` 无启动恢复——两者是本 bug 暴露的相邻缺口，本单不动；若人工决定纳入，另立条目。
2. **Windows**：无独立进程组可用，终止 / 关停在 win32 退化为 `child.kill('SIGKILL')`（与确认测试同口径），孙进程残留风险在 Windows 上不承诺消除。
3. **超时与真实执行的竞态**：重跑恰在时限边界自然结束的场合，以「Promise 已 settle 则不触发超时终止」为准（与 `f_spawnTestRun` 的 done/settled 写法同构），避免对已退出进程重复投递信号；超时轮的输出不完整，由现有 `missingResults` 口径兜底，不伪造用例结果。
4. **lint 与测试纪律**：修复不得以放宽断言、删改本单红灯用例或调整 lint 规则换取通过；`npm test` 全量必须绿（本单红灯用例在修复后转绿是交付的一部分）。
5. **真机核验项（人工）**：EXPECT-01 / EXPECT-02 的「孙进程及以下全部结束」属真实 OS 行为，自动化用例只能覆盖到 spawn 选项与直接子进程层；合入前按 README 复现步骤场景一 / 场景二各核验一次，核验结果回填测试报告。
