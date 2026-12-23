# BUG-20261223-005 Swift 核验因测试目标推断错误和输出截断误报零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T14:17:03.354Z

## 现象

复现于 atb-swift-lint REQ-20261222-001（run-20261223-013）。看板「重新核验」将 Tests/Plugin 的目录名当作目标，发出 swift package --disable-sandbox atb-lintest --filter Plugin 并退出 1。Package.swift 声明的测试目标为 ATBSwiftLintTests。自动提交重试使用正确目标，但命令退出 0 且完整 stdout 有逐用例通过行时，ATB 仍因判定前截取前 12,000 字符而补记零匹配。预期按 SwiftPM 清单解析测试文件所属目标，并在裁剪展示输出前基于完整执行证据判定；缺少登记用例的执行记录时仍应阻止合回。

## 复现步骤

1.

## 期望行为
