# BUG-20261222-012 收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T12:01:52.584Z

## 现象

BUG-20261222-005 修复合回前验证时，查 Swift Testing 展示名只用测试目标分组里第一个登记文件（worktree-verification.mjs 的 group.file），同一目标其他文件里带 @Test 标题的用例查不到展示名，输出里只有展示名、没有方法名，于是实际跑过且通过也被判零匹配。litenvi-swift BUG-20261221-001 现场：ViewEndpointHubTests 的 4 例（ViewEndpointHubTests.swift）用正确过滤实参执行通过，仍被拒。

## 复现步骤

1.

## 期望行为
