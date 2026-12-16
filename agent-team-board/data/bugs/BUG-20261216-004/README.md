# BUG-20261216-004 AI 开发调度核对把已收尾的失败运行持续判为需人工处理，且没有出口

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T02:04:26.313Z

## 现象

现象：loop check 一直返回 needs_attention，指向运行 run-20261215-1045（REQ-20261209-002）。该运行账本已收尾：phase=failed、finishedAt 已写、receipt.json 已存在（result=failed，safeToContinue=false，原因「中断残留：昨日会话遗留，条目已被人工驳回为待接受，无存活执行者」），条目工作区已停放。按提示执行 atb run receipt run-20261215-1045 --result failed --reason 手工中断 被拒：「已有回执（failed），同一运行不得提交不同回执」。
复现：任一运行以 failed 且 safeToContinue=false 收尾后，执行 loop check。
原因（排查）：scripts/lib/batch.mjs 的 f_loopAbnormalRuns 把 phase=failed 且 safeToContinue=false 的运行一律列为异常，而提示的出口只有 run receipt 一种，对已有回执的运行必然被拒。
期望：已收尾、工作区已停放的失败运行不应永久挡住调度；loop check 应给出真实可执行的出口（或不再列为异常），并明确 safeToContinue=false 时项目暂停的解除方式。
影响：AI 开发调度无法继续派发，需人工处理账本才能恢复。相关需求：REQ-20261212-001（并发子代理与 loop check 异常核对）。

## 复现步骤

1.

## 期望行为
