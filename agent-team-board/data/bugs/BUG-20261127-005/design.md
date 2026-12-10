# 设计 — BUG-20261127-005 refine hold 经人工确认续跑后未释放条目认领锁，续跑领取被自己上一轮的锁挡住最多 24 小时

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261125-005（经 `atb list` 核验，编号真实存在）

归因过程：分析领取时发放条目认领锁（`runtime/.locks/<条目编号>.lock`）、回执时释放的机制由
REQ-20261125-005 引入。该需求把锁的释放接到了四条收尾路径（`refine done`、`refine fail`、
`refine release`、人工终止批次），但更早的「人工确认续跑」机制（REQ-20260914-001）的续跑函数
`i_resumeAfterAnalysisConfirm` 没有随新锁补上释放，锁留存到 24 小时过期或人工 `prune-locks`。

## 根因分析

- 领取：`i_nextRefineItem`（scripts/lib/refine-store.mjs）对带工作区/开启 litenvi 的条目先
  `i_acquireLock(<条目>.lock, 24h, { owner: 'refine:<--by>' })`；锁被占用且未过期时该条目落
  skipped（「该条目的认领锁被其他会话持有」）。
- 释放：条目锁只在 `f_closeRefineWorkspace` 里删除，调用方为 done / fail / release / abort 四条
  收尾路径。
- 漏点：人工在「待人工确认」点「确认并继续」后，服务端调 `i_resumeAfterAnalysisConfirm` 把运行落
  interrupted、条目重排队首、解除队列暂停，最后只释放了全局 `refine.lock`，没有释放条目认领锁，
  工作区记录也保持 active。于是下一次 `refine next` 试图领取队首条目时被自己上一轮的锁挡住，
  领到下一条，直到锁过期或人工清锁。

## 方案

**开源选型（REQ-20260909-015）**：本修复是单一函数内的锁释放补线，属既有自研锁机制的收尾补全，
不引入新的第三方库（无合适库：锁文件是本项目 runtime 约定，`i_acquireLock` / `i_releaseLock`
已存在，补的只是调用点）。

改动点（均在 scripts/lib/refine-store.mjs）：

1. 新增文件私有函数 `f_releaseRefineItemLockIf(dataDir, itemId, owner)`：读条目锁文件，owner
   与期望持有者（`refine:<run.owner>`）一致才 `i_releaseLock` 删除；锁不存在（已被清理）按已释放
   幂等返回，持有者不符不删——避免陈旧锁已被新领取接管时误删新运行的互斥保护。
2. `i_resumeAfterAnalysisConfirm` 在落账（重排队首、retryItems、解除暂停、保存批次）之后、释放
   全局 `refine.lock` 之前，调用上述函数释放本条目认领锁。

行为边界（与 EXPECT-02 / EXPECT-03 对齐）：

- 等待人工确认期间（尚未确认）不进本函数，条目锁照旧占用；「保持挂起」「重新核验」路径不调用。
- 确认时锁已不存在（过期清理等）：读锁失败按已释放返回，确认流程不报错、不中断。
- 确认与并发领取同帧：领取整段在 `refine-next.lock` 临界区内，且账本 activeByItem 保证同条目
  单在途；本释放只删仍归上一轮持有者的锁，不产生同条目双运行持有。
- 工作区现场保持 active 原状不停放：续跑 `refine next` 复用原工作区并由新运行重新持有锁，后续
  回执照常经 `f_closeRefineWorkspace` 停放并释放。
- 登记时「待确认」的两条在完善阶段改写后的 README（已确认口径）中已不再保留：确认续跑只要求
  「复用原工作区」，未要求停放或改状态——本修复让工作区记录保持原状（active）即为最小实现；
  历史遗留的这类锁也不在领取时做自动接管，仍按现状由人工 `atb prune-locks` 清理。

## 风险与边界

- 影响面收敛在「分析挂起 → 人工确认续跑」一条路径，done / fail / release / abort 收尾与纯人工
  暂停路径零改动。
- 非 Git / 未开启 litenvi 的分析条目本来就不发放条目锁，释放为幂等空操作，既有用例
  （BUG-20261104-001 SC-04、confirm-runtime-traces）不受影响。
- 若锁文件恰好被并发领取以陈旧判定重取（>24h），owner 不符即跳过删除，交由账本
  activeByItem 防同条目双在途；残留锁仍由 24h 过期兜底。
- 验证：新增用例 `refine-hold-lock-bug-20261127-005.test.mjs`（SC-REFINE-LOCK-01）红灯→绿灯，
  加两条既有关联用例与项目 lint 通过。
