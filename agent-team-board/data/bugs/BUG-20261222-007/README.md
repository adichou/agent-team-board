# BUG-20261222-007 自建守卫夹具的 node_modules 链接指向仓库根：条目工作区布局下悬空，守卫拦截类用例 fail-open

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:31:07.843Z

## 现象

scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs 与 commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs 在自己的临时板上自建守卫夹具，node_modules 符号链接指向仓库根；条目独立工作区布局（REQ-20261125-005）下仓库根没有 node_modules，链接悬空，守卫裸 specifier 解析失败按放行处理，「应被拦截」类断言失败。工作区布局复现 10 例，主仓布局通过（BUG-20261221-012 开发期发现，共享 mock-agent 夹具的同类问题已随该单修复，此单是自建夹具的残余）。

## 复现步骤

1.

## 期望行为
