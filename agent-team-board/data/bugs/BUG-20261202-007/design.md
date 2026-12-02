# 设计 — BUG-20261202-007 点「在当前 dev 上重新复验」后约 1 分钟内整个看板无响应、其它页面全部卡住：看板服务处理该请求时同步执行 npm run lint 和测试

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

**引入来源：REQ-20261127-002（引入了合回前后的 lint 与测试校验，并以同步方式在调用它的进程里执行）。**

排查过程：

- `git log -S"export function i_closeoutCommand" -- scripts/lib` 最早命中提交 `622e9c84`（2026-11-27 16:16，主题「feat: 完善 worktree 合回前后验证并在条目详情展示自测报告 REQ-20261127-002」）。同步执行 lint 和测试的 `i_closeoutCommand`（内部是 `child.spawnSync`）与 `i_runCloseoutChecks` 由这次提交引入。
- `git log -S"withLint: Boolean(selected)" -- scripts/lib/worktree.mjs` 最早命中提交 `6d728727`（2026-11-29 20:06，主题「fix: 合回复验失败后 dev 已前进，修复入库仍无法重试复验 BUG-20261129-008」）。这次提交让「在当前 dev 上重新复验」在合回后的复验里也跑 lint，冻结时长从「测试时长」变成「lint 加测试时长」（约 1 分钟）。它放大了现象，但不是同步执行的来源，所以不列为引入来源。
- 两个条目都在 `runtime/status/` 里核验过存在：REQ-20261127-002（done）、BUG-20261129-008（in-progress）。

## 根因分析

问题出在「同步执行」和「在看板服务进程里执行」这两件事同时成立。

调用过程（已实测的路径）：

1. 接口 `POST /api/item/<编号>/worktree-cleanup`（`scripts/server.mjs`）在处理请求的过程中直接调用 `i_retryWorktreeCleanup`，拿到结果才回应。
2. `i_retryWorktreeCleanup` → `f_verifyMergedWorktree`（`scripts/lib/worktree.mjs`）。选了「在当前 dev 上重新复验」时 `atCurrent` 为真，调用 `i_runCloseoutChecks(logDir, '合回后复验', …, { withLint: true })`。
3. `i_runCloseoutChecks` → `i_closeoutCommand`（`scripts/lib/worktree-verification.mjs`）→ `child.spawnSync(…, { timeout: 300_000 })`，依次执行 `npm run lint` 和各登记用例的 `node --test`。
4. `spawnSync` 会卡住 Node 的事件循环：命令结束前，看板服务不能处理任何其它请求。lint 实测 56～66 秒，整个看板就停这么久。

同一接口的另一个入口（按代码判断，未实测）：提示条上的「重试收口」，`atCurrent` 为假，不带 lint，只跑登记用例，冻结时长等于测试时长。

同类同步执行点（登记时标注「待核实」，分析阶段已核实代码，仍未实测复现现象）：「确认并继续」里的工作区重试合回（`scripts/lib/confirm-store.mjs` 的 `i_confirmCommitContinue` → `i_mergeBack`）会做合回前验证，其中包含 lint；`scripts/server.mjs` 的确认接口对 `i_confirmCommitContinue` 是 `await` 等待，`i_mergeBack` 是同步调用——它同样在看板服务进程里冻结服务，与主路径根因相同。它是否每次都重新执行 lint，取决于之前保存的步骤结果。该入口的前端请求设有 60 秒超时（`scripts/web/actions/confirms.mjs` 的 `CONFIRM_REQ_TIMEOUT_MS`），与 lint 时长同量级，可能出现页面已提示超时、服务还在跑的情况。是否随本单一并异步化见下方「方案 · 分析结论」。

不受影响的路径：Agent 上报时的 `atb run receipt`、手动 `/dev` 的 `atb report`，按调用位置判断，校验在各自的命令行进程里执行，不占用看板服务。

放大器：BUG-20261202-003（页面轮询没有在途保护）。冻结期间页面照常每 2 秒发请求，浏览器连接被占满；冻结结束后积压的请求集中到服务。

## 方案

以下是登记时的建议，最终以开发阶段的设计为准。

1. 复验改为异步任务，沿用 BUG-20260915-008 的做法：接口立即返回任务，lint 与测试用 `child.spawn` 在后台执行，阶段和结果写到 `runtime/` 账本，页面轮询任务状态来显示进度。
2. 任务进行中，同一重复验入口互斥：再次点击或再次请求不会启动第二次复验。
3. 保持结果口径：完成后写同样的记录文件，走同样的报告提交和「收口待处理」关闭逻辑；复验期间 dev 前进时结果作废（BUG-20261129-008）。
4. 「重试收口」和「确认并继续」的重试合回是否一并改走同一条异步通道，由分析阶段决定范围。

### 分析结论（2026-12-02）

- **范围**：`POST /api/item/<编号>/worktree-cleanup` 的两条路径（「重试收口」atCurrent=false、「在当前 dev 上重新复验」atCurrent=true）都走同一条异步通道并共用互斥——两者是同一个函数 `i_retryWorktreeCleanup`，只改一条会留下另一条同步冻结路径。这两条是本单硬验收（README 预期行为 EXPECT-01～05）。
- **「确认并继续」的重试合回**：已核实同样同步冻结服务（见上文），但未实测复现本单现象，且牵涉确认流程状态机与前端 60 秒超时，改动面与本单不同。结论：**不在本单硬验收内**，建议开发阶段评估能否低成本共用同一异步执行器；若不能，另登记独立 Bug。是否一并处理由人工在开发前定夺。
- **服务重启收场**（登记时的待确认项）：按登记底线具体化为 EXPECT-05——未跑完的复验不记成通过、不关闭「收口待处理」、不触发合回后确认，阶段记录文件不出现「通过」结论；重启后条目仍可直接重新复验。实现上可在任务账本里落「中断」标记，服务启动时把遗留的进行中任务标为中断。
- **BUG-20261202-003（轮询在途保护）已完成**，冻结期间请求堆积的放大效应已消除，但不改变本单根因，本单仍需修。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

自研理由：使用 Node 内置的 `child_process.spawn`，加上仓库里已有的异步测试执行器 `i_runProjectTestsAsync` 和任务账本模式，不需要引入第三方库。

验证思路（用例推导已完成，见 [test-cases.md](./test-cases.md)）：把 lint 和测试命令换成可以人工放行的替身。替身卡住期间请求看板接口，应当正常返回，任务状态显示进行中；放行后，结论和记录文件应当与修复前一致。现有测试环境能否这样卡住子进程，需要在开发阶段核实；分析轮未新增可执行测试文件（本单只补文档与演示，红灯用例随开发落地，声明见回执）。

## 风险与边界

- 改动集中在服务端复验的执行方式和前端的进度展示，不改复验的判断规则。
- 改成异步后，看板服务中途重启会留下没跑完的任务，收场方式已在分析阶段明确（EXPECT-05）：不能记成通过，条目要能重新复验。
- lint 本身要跑多久不在本单范围。本单只保证它不再卡住看板。
- 登记时发现另一个独立原因，不在本单、也还没有登记：任务页每 2 秒轮询的 `/api/confirms` 单次要 1.0～1.35 秒，同样是同步执行（每次约 200 次 git），会让服务周期性卡顿。它不是这次截图的原因，但修完本单后任务页仍会受它影响，建议单独登记。

## 关联

（状态为 2026-12-02 分析复核时的实际值）

- BUG-20260915-008（同类先例：核验同步跑测试冻结看板，已改为异步任务，done）
- BUG-20261130-003（同类：详情里的同步 git 核对，done）
- BUG-20261202-003（放大器：轮询没有在途保护，done）
- BUG-20261129-008（让复验带上 lint、把冻结拉长到约 1 分钟的改动，done）

## 实施记录（2026-12-03 开发轮）

- **异步通道**：新增 `scripts/lib/cleanup-tasks.mjs`（收口复验任务账本 `runtime/workspaces/cleanup-tasks.json`，每条目最近一次任务）；`server.mjs` 的 `POST /api/item/<id>/worktree-cleanup` 改为 `f_startCleanupTask`——立即返回 `{ accepted, taskId, task }`，`i_retryWorktreeCleanup` 的同步语义原样移到后台执行（`i_retryWorktreeCleanupAsync` + `onStage` 阶段回调：lint / test），通过时照旧触发 `i_resolveConfirmAfterMerge`；重试收口（atCurrent=false）同通道。
- **互斥**：running 期间重复请求返回 `{ conflict: true, task }`；遗留 running 任务先核对归属——本实例身份（pid + startedAt）直判存活（lite 世界 / 测试沙箱的进程探测不可靠，`process.kill` 虚拟 pid 会 ESRCH 误判），跨实例用 `i_instanceAlive` 的 pid + ps 启动时间核对。
- **重启收场**：服务启动时 `i_recoverCleanupTasks` 遍历账本，归属实例已退出的 running 任务标 `interrupted`（不记通过、不改工作区记录），条目可直接再次复验。
- **前端**：`f_wtNoticeHtml` 新增进行中（蓝色信息条 + 阶段）与中断（并入收口待处理同一条提示条）形态；`f_pollCleanupTask` 2 秒轮询任务端点回填阶段与结论，终态 toast（成功路径上工作区记录先被清理、条目载荷不再带 worktree，终态提示不依赖 worktree 存在）；发起复验后无条件挂轮询（快任务可能在抽屉刷新前完成）；新文案进 `scripts/web/i18n.js` 中英文。
- **不变项**：判定语义（`f_verifyMergedWorktree` / `i_runCloseoutChecks`）只在「在哪跑、怎么等」上改异步，结论、步骤记录文件字段（step/at/root/revision/command/args/exitCode/stdout/stderr/error）、报告提交、dev 前进作废（BUG-20261129-008）全部保持；bin 层判定用例 7 例与 ui 层既有用例不改且全绿。
