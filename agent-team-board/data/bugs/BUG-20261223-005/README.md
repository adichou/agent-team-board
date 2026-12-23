# BUG-20261223-005 Swift 核验因测试目标推断错误和输出截断误报零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T14:17:03.354Z

## 现象

`atb-swift-lint` 的 `REQ-20261222-001`（`run-20261223-013`）在两条核验路径上被判为零匹配，无法合回。

## 复现步骤

1. 在看板对含有 `Tests/Plugin/ATBLintestFilterTests.swift` 的提交点「重新核验」。`Package.swift` 将 `Tests` 声明为测试目标 `ATBSwiftLintTests` 的源码路径。看板却执行 `swift package --disable-sandbox atb-lintest --filter Plugin`，实际退出码为 1。
2. 对同一条目重试自动提交。ATB 使用正确标识 `ATBSwiftLintTests.commandPluginFilterRunsSingleProbeWithPrerequisites`。测试命令退出 0，完整 stdout 共 18,774 字符，逐用例通过行从偏移 18,394 开始。ATB 只用 stdout 的前 12,000 字符判定执行证据，随后补记一条零匹配错误。

原始证据可在 `atb-swift-lint` 的 `agent-team-board/runtime/confirms/tasks.json` 和 `agent-team-board/runtime/commits/verification/REQ-20261222-001/1798033375488-32db285a/` 中核对。自动提交账本中的 `0001.json` 是实际命令结果，`0002.json` 是补记的零匹配结论。

## 期望行为

- 「重新核验」按 SwiftPM 清单解析测试文件所属目标，支持目录名与目标名不同的布局。
- 合回前验证和合回后复验应在裁剪展示输出之前确认登记用例的执行证据。长输出末尾的通过记录应被识别。命令退出 0 但确实缺少登记用例执行记录时，应继续阻止合回。
