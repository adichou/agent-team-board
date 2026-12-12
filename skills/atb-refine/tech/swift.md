# Swift 技术栈装配（分析侧）

读取项目 Package.swift 或 Xcode 包依赖、实际 scheme/test plan 和当前 `litenvi-swift` README/Tutorial。若环境有 `ut-swift` skill，编写测试前先读；关键边界如下，不依赖另一台开发机的安装路径。

## 依赖与测试目标

- 通过 SwiftPM 引入真实 `litenvi-swift`：优先复用项目已声明的依赖；没有时核验可用的本地项目来源或其公开仓库地址，更新 Package.swift 依赖声明与 Package.resolved，按实际需要将 `FileSystem`、`CommandProvider`、`TaskLauncher`、`ViewInspectorMgr` 等 product 链接到正确 target，不臆造已删除的 product，不复制库源码，不写死另一台开发机的路径。依赖来源必须在目标项目可解析，解析失败如实报告。
- 非 UI 业务测试优先用不依赖宿主 App 的测试 target。SwiftUI ViewInspector 行为测试在同进程中触发控件事件，不需要为此启动真实 App 窗口。
- 从实际 scheme 和 test plan 确认用例归属；不要按文件名猜 scheme。记录可复现的测试过滤命令，混合项目分别列 Node 和 Swift 的范围。

## 环境和异步生命周期

- 使用协议、Factory 与 Mock 实现注入文件、命令和任务环境。Factory 的主线程约束以当前库为准，在测试 setup 中注入、teardown 中恢复。
- 生产异步任务通过已确认的 TaskLauncher 接线；测试注入 `RecordingTaskLauncher`，从 View 事件或生命周期触发后 `await recorder.drain()`，再观察结果。不用 sleep 或直接调用 ViewModel 方法代替用户路径。
- ViewInspector 不自动执行 `.onAppear`。明确调用生产需要的生命周期入口，或使用库当前提供的 appeared/hosted view 工具；不要猜 API 名称。
- 生产环境接线尚缺失时把修改点交给开发；分析不为了测试改变业务流程、构造额外成功路径或使用测试专用初始化器绕过真实入口。

## UI 可观察性和覆盖边界

- 通过稳定 `accessibilityIdentifier` 定位实际控件和结果文本。先读取 actual，再用带诊断的断言比较 expected；不要让文本查找异常掩盖真实差异。
- ViewInspector 无法完整模拟 NavigationLink push 并检查目标栈顶。分别验证根页面入口与前置条件、直接渲染目标页面验证行为；不得宣称已验证端到端导航，也不为测试把生产导航改成另一种结构。
- `.tap()` 触发控件 action 后等待已记录任务和视图更新，再重新读取视图结果；不要直接 new Store 或调用内部业务方法冒充 View 测试。
- 遵循用户对真实 UI 自动化、模拟器和真机的既有授权。未经授权不自动运行 XCUIApplication 测试；需要时先 build-for-testing，并将“已编译、未执行”的边界交接清楚。编译成功不能计作用例通过。
- 只清理由本用例启动的 App 和资源，不主动关闭 Xcode、Device Hub 或其他会话进程。
