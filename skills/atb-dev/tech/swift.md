# Swift 技术栈装配（开发侧）

本文是开发阶段在 Swift 项目（Package.swift 或 Xcode 工程）的执行指引；分析侧装配见 [atb-refine 的 tech/swift.md](../../atb-refine/tech/swift.md)。环境有 `ut-swift` skill 时，编写测试前先读。

## 执行要点

- 沿分析确认的 SwiftPM product、scheme/test plan、环境 Factory 与公开入口实现；不为测试改变 View 入口或绕过真实生命周期。依赖声明与 Package.resolved 的变更沿分析交接的范围，不复制库源码，不写死另一台开发机的路径。
- 区分生产 DetachedTaskLauncher 与测试 RecordingTaskLauncher；测试的 `.onAppear`、drain、视图更新和 identifier 装配有问题时交回分析，不直接调用 Store/ViewModel 方法代替用户路径。
- 通过稳定 `accessibilityIdentifier` 定位控件，用带诊断消息的断言比较预期；不靠文本查找的巧合通过。
- 遵循可用的 ut-swift 规则和已有的执行授权。未经授权不自动运行真实 UI 自动化（XCUIApplication）；缺设备或权限时写清未验证，不能把 build-for-testing 当作用例通过，编译成功不等于测试通过。
- 只清理由本轮启动的 App 与资源，不关闭 Xcode、Device Hub 或其他会话进程。
