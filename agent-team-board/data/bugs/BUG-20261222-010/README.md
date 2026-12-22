# BUG-20261222-010 Xcode 工程仅在 project.pbxproj 声明 litenvi-swift 时可能被判为 v1

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T04:50:12.914Z

## 现象

ATB 的 Swift v1/v2 检测需要读取 Xcode 工程的实际包依赖。以 cam-media-man 为例，根 Package.swift 只声明工具依赖，但 cam-media-man.xcodeproj/project.pbxproj 通过 XCLocalSwiftPackageReference 引入 ../litenvi-swift。仅检查 Package.swift 会漏掉这种配置，可能导致分析提示和测试登记合同选择 v1。复现夹具应覆盖只有 xcodeproj 的项目，以及同时含不声明 litenvi-swift 的工具 Package.swift 的项目。预期识别 project.pbxproj 中实际声明的本地与远程 litenvi-swift 包引用，进入 v2，并在分析、开发提示和登记校验中使用一致判定。未声明该依赖、仅有注释或无关名称的工程仍保持原判定。atb-swift-lint 自身未声明 litenvi-swift 的上轮判定是另一个场景，不能直接作为本 Bug 的复现证据。

## 复现步骤

1.

## 期望行为
