# BUG-20261211-009 cron-shutdown-paths 全量测试挂死：bin 自带装配冻结时钟后裸等 serve，属冻结时钟缺陷的第二处装配面

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T15:44:09.994Z

## 现象

BUG-20261211-008 修复了 i_openBoard 装配面（scripts/tests/lib/lite-board.mjs），但 cron-shutdown-paths 测试文件自带一套装配（bin 路径），t_mock 冻结时钟后裸等 serve 导致全量 npm test 在该文件永久挂死（无超时）。BUG-20261211-008 的 design.md 全量台账有实测记录（2026-12-11，npm test 默认参数挂死于 cron-shutdown-paths）。修复方向与 008 同类：bin 装配层的 serve 等待接虚拟时钟驱动，或补运行器超时兜底，不回退 REQ-20261211-001。

## 复现步骤

1.

## 期望行为
