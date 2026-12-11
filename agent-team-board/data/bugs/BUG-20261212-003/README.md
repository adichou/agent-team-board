# BUG-20261212-003 界面用例 SC-MR-01 稳定失败：手动运行 triggerAt 比受理时刻晚 1 秒

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T23:25:02.521Z

## 现象

问题现象：node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs 时 SC-MR-01（空闲时立即运行直接提交并落账）稳定红灯——第 150 行断言 run.triggerAt 应等于受理时刻（lite-timer mock 起点 2026-11-30T10:00:30.000Z），实际为 10:00:31.000Z，恰差 1 秒；该文件其余 9 例通过。复现步骤：在该仓库工作区直接运行上述命令，SC-MR-01 not ok；已复跑 2 次并在基线提交 d52025fa（不含 BUG-20261211-001 改动）的临时检出上同样失败，排除本单改动影响。预期行为：手动运行账本记录的 triggerAt 为受理时刻（mock 时钟起点），SC-MR-01 全绿。疑似方向：受理时刻经 cron-tasks.mjs 的 new Date().toISOString()（约 1973 行）取自 lite-timer 遮蔽时钟，疑似遮蔽时钟随真实耗时推进或近期时钟统一改动（REQ-20261208-006 / REQ-20261211-003）后取值漂移，留待分析定位。

## 复现步骤

1.

## 期望行为
