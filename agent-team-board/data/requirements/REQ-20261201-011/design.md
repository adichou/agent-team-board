# 设计 — REQ-20261201-011 手工 /dev 认领中的条目也算在途：定时测试启动前避让

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

定时任务（REQ-20261030-001）的空闲判定在 `scripts/lib/cron-tasks.mjs` 的 `f_findCronBlocker(dataDir)`：依次扫 refine 运行、dispatch 运行（跳过 executor 为 manual 的记录，BUG-20261130-002）、holds（holding）与 confirms（waiting）。手工 `/dev` 认领（`atb claim`，core.mjs `i_claim`）产生两类持久信号：

- `runtime/dispatch/runs/manual-<ID>/run.json`：executor 为 manual、phase 为 reserved 的归因记录；`atb report` 收口后由 `i_saveManualRunResult` 落为 reported；`atb return-analysis` 不改这条记录（保持 reserved，下一轮认领覆写前归档）。
- 认领锁 `runtime/.locks/<ID>.lock`：claim 创建、report / return-analysis / 撤单重排 / 确认完成释放；24 小时（core.mjs `CLAIM_LOCK_STALE_MS`）未续认即按 mtime 过期，可被接管。

只看运行记录无法区分「开发中」和「中断残留」（return-analysis 后记录仍是 reserved），认领锁正好补上这个语义：锁在且新鲜 = 会话在开发；锁没了或过期 = 已收尾或已中断。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为既有模块内的判定与编排改动，无新增外部依赖，不引入开源库，不创建 licenses.md；自研理由：改动点全部在项目既有模块（cron-tasks.mjs / manual-closeout.mjs / worktree.mjs）内部，无合适开源库可替代。

1. **空闲判定加一路 manual 在途检查**（MD-1，改 `f_findCronBlocker`）：在现有「AI 开发运行」检查之后追加一遍 dispatch 运行扫描——对 executor 为 manual 且 phase 为 reserved 的记录，读该条目认领锁文件：锁存在且 mtime 年龄 ≤ 24 小时（与 `CLAIM_LOCK_STALE_MS` 一致，从 core 导出或同值常量，读文件用 lite-fs）→ 返回 `{ itemId, reason: '<ID> 手工 AI 开发在途（/dev 认领中）' }`；锁缺失或过期 → 跳过。放在非 manual 检查之后，保证批量 / Codex 运行在途时先按现状原因留痕（MD-1 口径不变）；`i_triggerCronRun` 复用同一函数，手动立即运行自动同口径（MD-1）。判定只读文件，不改状态。
2. **收尾解除（MD-2）**：无需新代码路径——report 落 reported 且释放认领锁、return-analysis 释放认领锁，第 1 点的判定自然放行；用例覆盖这两种解除。
3. **中断解除（MD-3）**：沿用认领锁 24 小时过期判定（锁 mtime 年龄 > 24h 视为过期），不新增人工入口；既有人工流转（撤单重排、确认完成等）本来就释放锁，即时解除。
4. **收口合回避让（MD-4）**：`i_closeoutManualReport` 的合回分支在调用 `i_mergeBack` 前先查 `i_cronRunBlock(dataDir)`（既有跨进程查询口，读 cron 账本）：无运行 → 现状合回；有运行 → 跳过本次合回，把延后状态持久化（建议落在 manual 运行记录，如 `mergeBackDeferred: { at, cronRunId, reason }`），上报输出打印「定时测试运行中，合回延后（结束后自动补做）」，条目照常进入待测试；cron 侧在 `f_tickProject`（空闲、无 running 运行时、任务判定之前）扫描待补做的合回并重试 `i_mergeBack`，成功后清除延后标记（合回成功本就删除工作区记录），失败走既有「合回失败→待人工确认提交」挂起。补做在任务启动判定之前执行，保证不与下一次运行重叠。选择「延后 + 空闲补做」而非「report 同步等待」：定时测试可能跑十几分钟，不能让上报命令挂住；且定时测试由 serve 进程执行，到期检查循环必然在跑，补做有可靠的触发时机（服务未运行时定时测试也不会运行，不存在需要补做而无循环的场景）。

## 风险与边界

- 手工认领超过 24 小时不续认，空闲判定放行定时测试——与认领锁本身过期可被接管的时点一致，属于既有语义的既定取舍；会话仍在开发时会被他人接管锁，风险不因本单新增。
- MD-4 的延后期间，条目处于待测试且工作区未合回：与「合回失败挂起」的中间态形态一致，工作区抽屉 / 运行记录按既有形态展示；延后不登记「待人工确认提交」（否则 confirms waiting 会反过来挡住定时任务，与自动补做矛盾）——只有补做真正失败才挂起。
- 例外授权进入开发（不经 claim）无认领锁，不算在途（README 异常流程已声明）；非 Git 项目无 cron npm test 与合回场景，天然不受影响。
- 既有用例核查结论：cron-run-trigger-req-20261030-001 的 SC-MANUAL-01 / 02（manual 归因、done 条目、无认领锁）在新判定下仍不阻塞，SC-MANUAL-03（run-real 在途）因非 manual 检查在前仍指 run-real，SC-CR-03 / SC-CR-07 的 claim 发生在运行结束或终止后、不留后续触发点——均无需修订；本单新用例独立成文件，不改既有用例。
