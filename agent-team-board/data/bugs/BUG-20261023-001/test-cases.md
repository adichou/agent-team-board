# 测试用例 — BUG-20261023-001

测试文件：`scripts/tests/bug-20261023-001.test.mjs`（单元直连 lib + 黑盒真实 server.mjs）。
黑盒一律独立注册表（`ATB_REGISTRY` 指向临时文件）+ 临时项目，不触碰真实用户项目与任务。

## 实例归属判定（lib/confirm-recovery.mjs instanceAlive）

| # | 用例 | 期望 |
| - | ---- | ---- |
| U1 | 存活子进程 + 实测其启动时间作为归属 | alive = true |
| U2 | 归属 pid 不存在（ESRCH） | alive = false |
| U3 | 归属 pid 存活但记录的启动时间早于该进程实际启动（模拟 PID 复用） | alive = false（启动时间不匹配） |
| U4 | 归属仅有 pid、无启动时间（兼容形态） | 退化为存在性判定，alive = true |

## 启动恢复 recoverConfirmTasks（四类场景）

| # | 用例 | 期望 |
| - | ---- | ---- |
| R1 | 原服务存活：running 任务归属存活实例（实测启动时间） | 不中断：recovered=0，账本状态保持 running |
| R2 | 原服务退出：归属实例已退出 | 标记 interrupted，理由含归属 pid；确认记录留痕 task-interrupted、保持 waiting |
| R3 | 并发启动：任务归属本进程（等价另一实例仍存活时新实例启动） | 不中断 |
| R4 | 历史记录：无归属字段的遗留 running 任务 | 兼容中断（保留 BUG-20260915-008 既有重启恢复契约，理由文案不变） |
| R5 | 混合账本一次恢复：存活 / 退出 / 历史三条并存 | 各自正确：存活跳过，退出与历史中断，计数=2 |

## 黑盒跨实例（真实 server.mjs，HTTP）

| # | 用例 | 期望 |
| - | ---- | ---- |
| S1 | 复现现场形态：A 持有 verify 任务（HTTP 触发、账本带 A 归属），B 共享同一注册表启动 | B 不误伤：A 的任务照常 done 落账；A health pid/startedAt 全程不变 |
| S2 | 原服务退出恢复：A 任务运行中被终止，任务遗留 running | 新实例 C 启动后任务标记 interrupted（理由含归属）；确认保持 waiting；可立即重新核验（互斥不残留） |
| S3 | 冲突路径恢复：账本遗留归属已退出实例的 running 任务，向存活实例 POST verify | 不再 409：先恢复遗留任务再接受新任务；归属存活实例（活子进程）时保持 409 |
| S4 | 测试注册表隔离：B 使用与 A 不同的独立注册表 | B 恢复循环不感知 A 的项目：A 的遗留任务不被 B 触碰；换共享注册表的 C 才恢复 |

## 既有回归（不改动，随全量跑）

- `scripts/tests/bug-async-verify-20260915-008.test.mjs` S3：无归属遗留任务重启后标记 interrupted（历史兼容口径一致）。
- `scripts/tests/bug-20260918-004.test.mjs`：任务账本口径（timeoutMs 落账）不受影响。
