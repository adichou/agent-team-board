# 设计 — BUG-20261210-001 待人工确认提交面板点「确认并继续」经常报「请求超时（60 秒无响应）」：合回重试在服务线程里同步跑 lint 卡住整个看板；另 package-lock.json 未随依赖入库导致合回必然失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261202-007（收口复验异步化只改了「在当前 dev 上重新复验」一条路径，合回前验证 scripts/lib/worktree.mjs 与合回后复验的同步版仍走 spawnSync）；更早的前提：REQ-20261125-005（确认并继续改为工作区合回，把含同步 lint 的 i_mergeBack 接进了服务进程）；问题 B 的引入：提交 3dd44712（REQ-20261126-001，见下文「3dd44712 为什么留下本地链接」）。

## 根因分析

**问题 A：确认并继续在服务事件循环上同步跑 lint。**

`POST /api/confirms/:id/continue` 的处理链是 scripts/server.mjs 的路由（约 :3814）→ `f_startConfirmTask`（:2713）→ 异步 IIFE 里 `await i_confirmCommitContinue(...)`（scripts/lib/confirm-store.mjs:675）。异步 IIFE 与被调用的 async 函数一样，会从函数体开头**同步**执行到第一个 await；而工作区条目的确认并继续在第一个 await 之前就调用了同步的 `i_mergeBack`（confirm-store.mjs:735）：

- `i_mergeBack`（scripts/lib/worktree.mjs:1378）→ `f_mergeBack`（:1383）在合回前验证处调用同步版 `i_runCloseoutChecks`（:1458），经 `spawnSync` 跑 `npm run lint`（scripts/lib/worktree-verification.mjs:110，超时上限 300 秒）；
- 合回成功后 `f_mergeBack` 末尾调用同步版 `f_retryWorktreeCleanup`（:1585）→ `f_verifyMergedWorktree`（:973，登记用例与选定提交复验也在 :1033 用同步版 `i_runCloseoutChecks`）。

lint 实测约 85 秒（agent-team-board/runtime/logs/perf.log 2026-12-10T02:30 与 02:33 UTC 各有一条 84–85 秒 kind:"block" 记录和一条 npm run lint 记录，与两次超时一一对应）。期间 Node 事件循环被占住：接口响应发不出去，前端 60 秒硬超时（scripts/web/actions/confirms.mjs:64）先报「请求超时」，看板其它请求也一起卡住。任务最终其实完成了，真实结论写在任务账本里，要点「重新核验」才能看到——这就是 EXPECT-04 描述的现象。

其余 `i_mergeBack` 调用方按进程归属分两类：

- **在服务事件循环上（必须异步化）**：cron 空闲补做链——scripts/lib/manual-closeout.mjs:151 `i_retryDeferredMergeBack` 与 scripts/lib/test-store.mjs:1131 `f_mergeTestRun`（经 `i_retryDeferredTestMerge`）都由 scripts/lib/cron-tasks.mjs 的 `f_catchUpMergeBacks`（:556）调用；`f_catchUpMergeBacks` 有两个触发点：scripts/server.mjs:3608（/api/board 轮询里的 `setTimeout(0)`）和 cron 到期检查 `f_tickProject`（cron-tasks.mjs:1862，定时器同样在服务进程）。定时测试结束后看板轮询一次就会在这里同步跑 lint，冻结整个看板。
- **只在 atb CLI 子进程里（保持同步，行为不变）**：scripts/lib/batch.mjs:610（批量回执合回，经 scheduler 子进程）、scripts/lib/batch.mjs:773（`atb run autocommit`，atb.mjs:2164）、scripts/lib/manual-closeout.mjs:66（`atb report`，atb.mjs:44）、test-store 的 `i_finishTestRun`（`atb test done/fail`，atb.mjs:1148）。CLI 进程阻塞自己不影响看板服务，与既有「同步版留给命令行」的分工一致（BUG-20261202-007 同口径）。

**问题 B：package-lock.json 反复变脏，合回必然失败。**

dev 上 package-lock.json（提交 3dd44712 起）里保留了 `../litenvi-node` 本地链接条目，而 package.json 已是发布态写法 `"litenvi-node": "0.1.0"`。同级目录 litenvi-node 仓库在 11-28 的提交 26fb8fc 给自己的清单新增了 diff、ignore、minimatch 三个依赖；此后本仓库每次 `npm install`（含收口流程的「依赖安装」步骤，worktree.mjs:909 触发条件是合回改动了依赖清单）都会按同级清单把锁文件里 `../litenvi-node` 条目的依赖表补写成最新，没人提交就反复变脏；合回的「会冲突的未提交改动」检查（worktree.mjs:1486-1495）必然命中，报「合回失败：……（package-lock.json）」，重试无效。用户已在 dev 提交 ab8004e6 把这 3 行入库，看板目录恢复干净，合回障碍解除；但清单声明（发布态）与锁内容（开发态链接）不一致仍在（EXPECT-03，见「风险与边界」的人工决策项）。

**3dd44712 为什么留下本地链接（已查明）**：该提交（REQ-20261126-001「统一的 atb 插件发布命令」）把 package.json 的 `litenvi-node` 从 `file:../litenvi-node` 改成 `0.1.0`，同时把锁文件 `packages[""]` 根依赖字段同步改成了 `0.1.0`，但**没有按 package.json 顶部「//」键登记的切换步骤第 3 步执行 `npm install litenvi-node@0.1.0 --save-exact` 重装**——锁里 `packages["../litenvi-node"]`（link 条目）和 `packages["node_modules/litenvi-node"]`（`resolved: "../litenvi-node"`, `link: true`）原样留下。这正是「//」键第 3 步警告的形态：「不要只跑裸 npm install：平级目录里的包版本号与清单相同时，裸安装会保留本地链接」。切换流程的缺陷在于第 3–5 步（重装、核对锁、提交）没有执行也没有拦住第 2 步的手改入库——核对清单与锁一致性的检查缺失，属于发布切换流程缺陷；本单不改切换流程本身，只把一致性问题作为决策项交人工（见风险与边界）。

## 方案

沿 BUG-20261202-007 确立的「异步孪生」模式，不改任何判定与结论口径，只把服务进程路径上的外部命令执行换成 spawn 后台：

1. **worktree.mjs 新增 `i_mergeBackAsync` / `f_mergeBackAsync`**（i_mergeBack / f_mergeBack 的异步孪生）：合回前验证改走已有的 `i_runCloseoutChecksAsync`（spawn 不阻塞事件循环，阶段经 onStage 上报）；合回成功后的复验与清理改走已有的 `f_retryWorktreeCleanupAsync`（其复验已走 `f_verifyMergedWorktreeAsync` → `i_runCloseoutChecksAsync`）。收口互斥锁沿用 `f_withCloseoutLock`（与既有 `i_retryWorktreeCleanupAsync` 同一形态）。其余步骤——现场收编、同步、冲突检查、整理分组提交、快进、清理——逐字保持同步版口径，两体需同步维护。CLI 专用调用方（batch.mjs、manual-closeout.mjs:66、test-store `i_finishTestRun`）继续用同步版，行为不变。
2. **确认并继续改走异步入口**：confirm-store.mjs:735 `i_mergeBack` → `await i_mergeBackAsync(...)`。`i_confirmCommitContinue` 本就是 async、由服务的后台任务 await，改后 lint 与登记用例期间事件循环空闲，任务句柄立即可返回，结论经任务账本轮询回填。
3. **cron 空闲补做改走异步入口**：manual-closeout.mjs `i_retryDeferredMergeBack` 改 async（await `i_mergeBackAsync`）；test-store.mjs `f_mergeTestRun` 改 async（await `i_mergeBackAsync`），`i_retryDeferredTestMerge` 改 async；cron-tasks.mjs `f_catchUpMergeBacks`、`i_cronIdleCatchUp` 改 async 并逐层 await；server.mjs:3608 调用点改为接住 Promise（`.catch` 记日志，不打断看板读取）；`f_tickProject` 的调用点已有 `Promise.resolve(...).catch(...)` 包裹，无需改。补做互斥 `f_CATCHUP_INFLIGHT` 守卫语义不变（in-flight 覆盖到 await 完成为止）。
4. **问题 B（EXPECT-03）**：本单只交付「锁与清单按登记口径一致」的红灯守护用例（config 分区，读真实 package.json 与 package-lock.json，按「//」登记的形态断言一致性）。修复动作本身需要人工先做一个决策（见风险与边界）：登记的发布态切换步骤第 1 步无法满足——npm 上 litenvi-node 只有 2026-11-23 发布的 0.1.0，**缺 26fb8fc 之后本仓库测试基建依赖的能力**（lite-ai-agent 门面：scripts/tests/lib/mock-agent.mjs:16 的 `initAdapter`；lite-cmd-node 的 npm pack 模拟：scripts/tests/lib/npm-atb-snapshot.mjs 及其 3 个消费用例；lite-browser 的 t_clipboard：scripts/tests/lib/lite-board.mjs:342）。按 0.1.0 强切发布态会让全新安装的整个测试栈跑不起来，且 node_modules 里的链接会被替换成旧版。因此是否「把清单切回开发态 `file:../litenvi-node`（登记里既有形态，与本机 node_modules 链接实态一致）」还是「先发布 litenvi-node 1.0.0 再按「//」步骤完成切换」，由人工决定后实施；决定前锁文件保持 ab8004e6 现状不动。

**开源选型（REQ-20260909-015）**：本单为既有自研通道的异步化与依赖锁状态治理，未引入新的开源库；复用已有的 litenvi-node 门面（spawn / lite-child_process）与既有异步孪生模式，无需新增依赖，不创建 licenses.md。

## 风险与边界

- **待人工决策（问题 B 收尾，已决策并实施）**：litenvi-node 清单（发布态 0.1.0）与锁（开发态链接）不一致，修复动作两选一：① 清单切回开发态 `file:../litenvi-node`（与登记的开发态行、本机链接实态一致，改动仅 package.json 一行 + 锁重装核对）；② 先在 litenvi-node 仓库发布 1.0.0，再按「//」键第 1–5 步完成发布态切换（0.1.0 缺测试基建必需能力，不能直接切）。人工已答（hold 第 1 轮 q1–q3，2026-12-10）：选 ①，不做发布态切换、发布前再按「//」键处理；开发已按 ① 改回开发态写法并重装核对锁文件（清单与锁一起随本单提交），SC-04 守护用例转绿。
- **`f_withCloseoutLock` 与异步孪生**：既有 `i_retryWorktreeCleanupAsync` 已把异步动作传给同步的 `f_withCloseoutLock`，锁在孪生函数同步前缀结束即释放（不覆盖整个 await 期）。本单 `i_mergeBackAsync` 沿用同一形态保持一致；服务侧同条目任务另有确认任务与收口任务账本各自互斥兜底。若要锁覆盖整个 await 期，属独立改进，不在本单扩大。
- **合回后复验的「依赖安装」步骤**：`f_verifyMergedWorktreeAsync` 里 `npm install` 仍走同步 `i_closeoutCommand`（BUG-20261202-007 既留形态）。它只在合回改动依赖清单时触发，不属于本单「lint 与登记用例」范围；若也要异步化，另立条目。
- **cron 补做互斥**：`f_CATCHUP_INFLIGHT` 键在 await 期间保持占位，finally 释放；单条失败留痕后继续其余条目的口径不变。
- **本机环境**：工作区里 `../litenvi-node`、`../atb-eslint-plugin` 解析到 /Users/adichou/Documents/src/ 下的真实仓库（与主仓一致），测试运行不受影响；本单不执行任何发布态重装（那会把 node_modules/litenvi-node 换成缺能力的 0.1.0）。
