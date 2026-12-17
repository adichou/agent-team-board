# 设计 — BUG-20261217-011 atb 进程被强行终止后遗留收口锁，持有者已死仍阻塞合回近 4 小时

> 由 Agent 在分析阶段补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261127-002（已核验真实存在，状态 done）
- 引入内容：该单给合回前后验证加了条目级收口互斥锁 `runtime/workspaces/<条目编号>.closeout.lock`（`scripts/lib/worktree.mjs` 的 f_withCloseoutLock，经 `i_acquireLock` 获取，有效期 CLOSEOUT_LOCK_TTL_MS = 4 小时，锁载荷 `{ pid: process.pid }`）。锁的过期判定沿用 `i_acquireLock` 的既有口径——只比较锁文件修改时间与有效期，从不检查锁载荷里 pid 的进程是否还活着；持有者被 `kill -9` 后锁文件残留，就出现「死锁挡合回近 4 小时」的本 Bug。`i_acquireLock` 本身更早存在（REQ-20261031-001 前的重构已含同一年龄口径），但收口锁 4 小时长的有效期与「合回被强杀」场景组合后危害集中显现，归因到引入收口锁的 REQ-20261127-002。

## 根因分析

1. **锁过期判定只看文件年龄**：`scripts/lib/core-base.mjs` 的 `i_acquireLock(lockPath, staleMs, payload)` 在 EEXIST 分支里读锁载荷、用 `Date.now() - stat.mtimeMs` 算年龄，`age > staleMs` 才删除重取；锁载荷里的 `pid` 只用于占用报错文案（「持有者 <pid>」），从不用于存活判定。
2. **收口锁有效期 4 小时、持有者必然是本机 atb 进程**：f_withCloseoutLock 用 `i_acquireLock(lock, CLOSEOUT_LOCK_TTL_MS, { pid: process.pid })`，TTL 长达 4 小时（给合回落账里的 lint 与测试留时间，本身合理）。持有者是本机 atb 进程——进程死了，锁就必然是残留锁，年龄大小不再有意义。
3. **调用链上下文**：拿这把锁的入口有六个，全部经 f_withCloseoutLock → i_acquireLock 同一闸口——上报收口合回（f_mergeBack / f_mergeBackAsync，`atb report` 与 `atb loop mergeback`、`atb run autocommit` 最终都走这里）、重试收口（i_retryWorktreeCleanup / Async，CLI 与看板「重新复验」共用）、解除清理记录（i_releaseWorktreeCleanup）。修一处 i_acquireLock 的接管判定，六个入口同时受益；f_withCloseoutLock 与 CLOSEOUT_LOCK_TTL_MS 不需要动。
4. **项目内已有同口径先例**：`scripts/lib/scheduler.mjs` 的恢复核对（`process.kill(last.pid, 0)` 探测，失败按进程已退出走回收分支）与 `scripts/lib/confirm-recovery.mjs` 的归属探测都已是这个形态——锁持有者存活探测不是新能力，是把同一探测接进 i_acquireLock。

## 方案

改 `scripts/lib/core-base.mjs` 的 `i_acquireLock`（EEXIST 分支），在现有年龄判定之外加一条「持有者已死即过期」判定：

- 触发条件（三者同时满足才接管）：`staleMs` 有限（非 Infinity）；锁载荷里有合法 pid（正整数）；对该 pid 做信号 0 探测（`process.kill(pid, 0)`，与 scheduler.mjs 同口径）确认进程已不存在（ESRCH）。满足则按现有过期路径删除锁文件并重试获取。
- 探测抛 EPERM（进程存在但不可探测）或探测本身异常时按存活处理（宁可误占、不可误接管），维持「锁被占用」报错；报错文案与现有口径一致。
- **Infinity 有效期的锁不参与接管**：`runtime/.locks/impl.lock` 家族用 `i_acquireLock(path, Infinity, …)` 且有明确约定「不因过期自动接管，异常走人工核对」（REQ-20260906-002，scheduler 只在自家恢复流程按 kind=codex + pid 已死回收）——本修复不得改变这个语义，所以接管只在有限有效期的锁上生效。手工 impl.lock 载荷没有 pid，天然不受影响。
- 受益而不改行为的锁：认领锁（载荷只有 owner，无 pid）走原年龄路径；config.lock、impl-sem.lock、派发锁（有限 TTL 且带 pid）额外获得死持有者快速回收，方向一致。
- f_withCloseoutLock / i_releaseWorktreeCleanup / CLOSEOUT_LOCK_TTL_MS 都不改：接管发生在 i_acquireLock 内部，上层入口无感。

**开源选型（REQ-20260909-015）**：无合适开源库——这是项目自有锁机制（锁文件 + 状态机 + 接管口径）十行级的行为补全，proper-lockfile 等文件锁库面向的是另一类锁场景，引入后需重构全部锁调用点，成本远高于自研；本单不引入开源依赖，不创建 licenses.md。

### 修复时需补的用例

红灯用例已在本单 test-cases.md 登记并跑红（`scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs`，2 例）：SC-1 重试收口接管死持有者锁、SC-2 解除清理记录接管死持有者锁。实现后两例转绿；实现时不要为过检删断言或放宽 lint 规则。

## 实施记录（开发阶段补充）

- 改动位置：`scripts/lib/core-base.mjs`——新增文件私有 helper `f_lockHolderIsDead(staleMs, holder)`，`i_acquireLock` 的 EEXIST 分支把过期判定从单一的 `age > staleMs` 改为 `age > staleMs || f_lockHolderIsDead(staleMs, holder)`，接管沿用既有删除重取路径（`wx` 独占创建 + 二次重试、ENOENT 忽略）。
- 接管条件（同时满足）：`staleMs` 有限（Infinity 的 impl.lock 家族不参与，维持「不因过期自动接管」约定）；锁载荷 pid 为正整数；信号 0 探测返回 ESRCH（进程已不存在）。EPERM 或探测异常按存活处理（宁可误占、不可误接管），报错文案与现有口径一致。
- 未改动的部分：`f_withCloseoutLock`、`i_releaseWorktreeCleanup`、`CLOSEOUT_LOCK_TTL_MS` 都不变——接管发生在 `i_acquireLock` 内部，六个入口（上报收口合回、串行合回、重试收口、解除清理记录、看板复验）无感受益。
- 验证结果（工作区实跑）：本单 2 例 `node --test scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs` 2/2 通过（修复前 2/2 红灯）；受影响既有用例 `worktree-cleanup-release-bug-20261204-004` bin 文件 20/20、ui 文件 8/8 通过；`npm run lint` 0 错 0 警。

## 风险与边界

- **pid 复用**：残留锁的 pid 被无关新进程复用时，探测判存活 → 不接管 → 走 4 小时 TTL 兜底。方向安全（不误删活锁），只是极端场景下退回现状等待，可接受。
- **并发接管竞态**：接管删除与并发获取之间的竞态由现有 `wx` 独占创建 + 二次重试兜底；删除失败 ENOENT 按现有口径忽略。
- **跨机共享目录不适用**：本机进程探测对 NFS 共享的看板目录无意义；项目单机使用的约束不变（runtime/ 本就不跨设备同步）。
- **既有用例影响**：BUG-20261204-004 的 bin / ui 两份用例给收口锁播种的持有者 pid 原是测试宿主进程号——本修复落地后该 pid 在测试世界的生产侧探测不到（已死），会被误接管，两处已在本单修订为播种真实存活的虚拟进程（见 test-cases.md「用例影响」）；其余手工播种的实施锁载荷（kind=batch / manual）都没有 pid，不受影响。
