# 设计 — BUG-20261218-018 BUG-20261218-013 合回后 worktree-cleanup 命令恒报成功且退出码为 0，主干全量测试新增 31 条失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261218-013（已合入 fix-timer，提交 39ee05b7c）。该单把收口锁改为异步，但同步包装 i_retryWorktreeCleanup 的调用方 scripts/atb.mjs 没有加 await，导致 worktree-cleanup 命令恒报成功；另有 7 条测试夹具没有随新增的构建同源校验适配。失败清单与根因见 README.md。BUG-20261218-011、005 经核实与本批失败无关。

## 根因分析（2026-12-18 分析轮核实）

**第一类（产品回归，24 条）**：013 把收口锁 `f_withCloseoutLock`（scripts/lib/worktree.mjs）改为 `Promise.resolve().then(action).finally(...)` 异步持有；同步包装 `i_retryWorktreeCleanup`（worktree.mjs:1394，声明仍为同步但返回值变成 Promise）的调用方 scripts/atb.mjs:579 没有加 `await`。CLI 把 Promise 当结果对象：`JSON.stringify` 恒输出 `{}`、`result.reason` / `result.verifiedCloseout` 恒 undefined，于是恒报成功、退出码恒 0、确认闭环不触发；action 抛错（如无清理记录的 i_AtbError）无人接，进程以未处理拒绝崩溃。**漏 await 全量排查**：013 异步化的六处生产入口的全部调用点逐一核对，其余全部已有 await（manual-closeout.mjs:75/171、batch.mjs:742/915/1574、confirm-store.mjs:768、cron-tasks.mjs:787、atb.mjs:662/2224、server.mjs:2786）；`i_releaseWorktreeCleanup` 未被异步化（atb.mjs:567、server.mjs:4164 无需 await）。atb.mjs:579 是全仓唯一漏网点，24 条失败全部经它产生。

**第二类（测试适配，6 条）**：013 的构建同源校验 `i_assertDispatchBuildConsistency` 用 `f_isAtbBuildRoot`（清单名 agent-team-board + scripts/atb.mjs 在位）识别 ATB 构建本体；4 个测试文件的夹具 package.json 复制自仓库（name 恰为 agent-team-board）且带 atb.mjs 桩，被判为本体；「同一 git 仓库放行」靠 `git rev-parse --git-common-dir`，litenvi git mock 不支持该参数、两侧均 null，宽限失效 → 合回被拒 → 上报看似成功但收口挂起、报告未落盘。普通项目（name 不同）走端口探测分支，探测不到承载服务即放行，真实项目不受影响。

**第三类（测试适配，1 条）**：013 修复了异步收口锁「Promise 建立即释放」的旧缺陷（`try { return action(); } finally { i_releaseLock(lock); }` → `.finally` await 到收口完成），锁被正确持有后，SC-13「模拟服务重启却不真杀第一实例」的僵尸任务合法持锁，第二实例新复验被拒（实测任务账本终态 `failed:<taskId>`）；真实重启持有者已死，锁按 ESRCH 接管（core-base.mjs `f_lockHolderIsDead`）。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入任何开源库——产品修复是给既有调用补一个 `await`，测试适配是改夹具清单字段与既有用例的模拟补全，均无新能力需求，无合适库可引也无需引入。未使用开源库，不创建 licenses.md。

**产品修复（第一类）**：scripts/atb.mjs:579 调用处加 `await`（`const result = await i_retryWorktreeCleanup({...})`），一处改动恢复三个行为——真实结果对象输出、失败原因与退出码如实回报、`i_resolveConfirmAfterMerge` 确认闭环恢复。不改动 worktree.mjs、不新增抽象。

**测试适配（第二类，开发轮执行，已逐条登记于本单 test-cases.md）**：4 个文件的夹具 package.json name 覆盖为非 agent-team-board 名字（fixture-sample-project / fixture-registration-project / fixture-nodc-project / fixture-autoplan-project），改动只落在装配 helper，用例体与断言零改动。分析轮已用临时副本实证：4 文件改名后全部用例通过（9/9、16/16、24/24、6/6）。

**测试适配（第三类，开发轮执行）**：SC-13 改为真正结束第一实例——从收口锁文件读持有者 pid，经 litenvi 公开门面 liteProcess.kill 结束并确认死亡（虚拟 kill 命令 → lite-child_process 进程表信号原语；虚拟 node 执行内 process.kill 路由同一进程表，接管判定与生产一致），在旧任务标 interrupted 之后、发起再次复验之前执行；断言意图不变。备选「夹具改写/删除残留锁文件」不采纳（绕开或伪造接管机制）；若实测发现 pid 与进程表登记不符，退路为「锁文件持有者改写为已不存在的 pid」，需在报告说明。

## 风险与边界

- **修法不掩盖其他问题**：加 `await` 后原先被吞的 i_AtbError 会以 f_die（stderr + 退出码 1）浮出，这是恢复契约而非新故障；CLI 的其余命令不受影响（无其他漏网点，已全量核对）。
- **用例保护对照**：第二类改动在装配 helper（用例体零改动），用例级对照不受影响；第三类 SC-13 改在用例体内，开发轮上报时已确认用例保护会把 SC-13 列为被修改——本单 test-cases.md 的修订登记即授权依据，被拦时人工核对放行或走 return-analysis，不得改弱断言绕检查。
- **不纳入本单的边界**：git 不可用时同仓合回被 fail-closed 误拒（013 新增宽限的降级缺口）——不在本批 31 条内，合回本身依赖 git、损失限于文案失真，修法涉及 fail-open/closed 取舍，已写入 README「待人工确认」由人工决策。
- **测试适配只动装配与模拟，不动断言**：若开发轮发现某条必须改断言才能过，单独列出说明，不擅自改。
