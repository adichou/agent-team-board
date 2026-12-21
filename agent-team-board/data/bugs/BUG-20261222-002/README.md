# BUG-20261222-002 REQ-20261221-005 合回后 lint 接线与文档断言不一致（3 条）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:07:21.838Z

## 现象

dev@9075500d6 全量测试失败中 3 条与 REQ-20261221-005（arch 目录与 stack-support 接线）相关：1) REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定——断言 AGENTS.md 应写明「新增、修改、删除公共接口」的约定范围，当前根 AGENTS.md（中英两版）无该文字，该条目复验失败挂起待确认；2) SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片；3) REQ-20261210-001 SC-05 接线是唯一自有追加且公共配置不承担——eslint.config.mjs 实际产出多出 scripts/lib/stack-support/**/*.mjs 的 atb-local 自有块，与「接线是唯一自有追加」断言不符。疑因：REQ-20261221-005 合回时接线方式与既有约束用例预期不一致、根 AGENTS.md 文字未随合回落实。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-21T16-43-01-852Z.log

## 复现步骤

1.

## 期望行为
