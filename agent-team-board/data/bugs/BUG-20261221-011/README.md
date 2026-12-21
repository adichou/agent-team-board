# BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T10:16:42.737Z

## 现象

litenvi-swift 的 LiteUITesting 拆分收口失败。ATB 生成 LiteUITests.testLaunchWithoutTasksAllowsOmittingAssertion，SwiftPM 实际标识为 LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion()，导致退出 0 但零匹配。修复过滤器，精确支持目标内顶层、suite 与嵌套 suite 用例；保留零匹配拦截，并在受影响工作区验证真实 SwiftPM 执行。

## 复现步骤

1.

## 期望行为
