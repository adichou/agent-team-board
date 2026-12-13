# BUG-20261213-003 ATB 帮助的全量复跑用法泄漏条目编号，帮助回归测试失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T02:56:10.132Z

## 现象

执行 atb --help、atb help 或 atb -h，atb loop fulltest --rerun 用法行显示内部条目编号，预期公开帮助不显示内部条目编号。单跑 scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs 可复现 SC-01、SC-05。BUG-20261212-008 的停放工作区同文件另有 SC-02 行数断言（109），合入复跑用法后当前实际为 110，需对照最新命令清单核验。

## 复现步骤

1.

## 期望行为
