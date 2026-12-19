# BUG-20261219-011 全量测试基线红灯：SC-12 指南引用的源码路径与函数名真实存在（REQ-20261218-011 改名 i_manifestTestTargets 未同步指南与测试）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T06:14:02.226Z

## 现象

合回后全量测试持续失败用例：scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs SC-12「指南引用的源码路径与函数名真实存在」。诊断结论：REQ-20261218-011 将函数/常量改名为 i_manifestTestTargets 后，GUIDE（stack-support 技术栈指南）引用与该测试断言未同步，属基线既有失败（被测提交 1289bb05d 之前已存在），与本轮合回（BUG-20261219-008、BUG-20261219-009、REQ-20261217-001）无关。修复方向：同步指南引用与 SC-12 断言至现名。

## 复现步骤

1.

## 期望行为
