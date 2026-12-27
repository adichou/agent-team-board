# BUG-20261223-005 Swift 核验因测试目标推断错误和输出截断误报零匹配

- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T14:17:03.354Z

## 问题现象

`atb-swift-lint` 的 `REQ-20261222-001`（`run-20261223-013`）在看板重新核验时用了错误的测试目标，自动提交时又漏掉实际通过的登记用例。两条路径都无法完成核验。

## 复现步骤

1. 在已接入 atb-lintest 的 SwiftPM 项目中，准备带本单编号的提交，涉及 `Tests/Plugin/ATBLintestFilterTests.swift`。根目录 `Package.swift` 将 `Tests` 声明为测试目标 `ATBSwiftLintTests` 的源码路径。
2. 在看板任务页打开待人工确认的提交，点击「重新核验」。实际执行 `swift package --disable-sandbox atb-lintest --filter Plugin`，退出码为 1。最近核验显示测试未通过。
3. 对同一条目重试自动提交。ATB 使用正确标识 `ATBSwiftLintTests.commandPluginFilterRunsSingleProbeWithPrerequisites`。测试命令退出 0，标准输出共 18,774 字符，用例通过行从偏移 18,394 开始。ATB 只用标准输出前 12,000 字符判断执行证据，随后补记零匹配，阻止合回。

现场证据在 `atb-swift-lint` 的 `agent-team-board/runtime/confirms/tasks.json` 及 `agent-team-board/runtime/commits/verification/REQ-20261222-001/1798033375488-32db285a/`。账本 `0001.json` 保留命令输出和退出码，`0002.json` 是补记的零匹配结论。

## 预期行为

### 正常流程

- **EXPECT-01 重新核验按清单选择 SwiftPM 测试目标并刷新最近核验。** 用户点击「重新核验」后，在项目根运行 `swift package --disable-sandbox atb-lintest --filter ATBSwiftLintTests`。收到退出码 0 及用例执行记录时，将最近核验的测试结论写为通过。重新核验只检查提交与测试，保留确认状态及提交现场。
- **EXPECT-02 合回前验证和合回后复验使用完整输出确认登记用例。** 同步收口或看板后台重试时，Swift 命令退出 0 且完整输出含登记方法的通过记录，即使该记录只在前 12,000 字符之后，两个阶段均认可该用例的执行证据。若其余检查通过，条目正常合回，验证账本仍记录完整原始输出。

### 异常流程

- **EXPECT-03 真正缺少登记用例的执行证据时继续拦截。** Swift 命令即便退出 0，若完整输出只有轮次汇总或仅含其他方法，也不能确认登记用例执行。合回前保留未合回的状态并提示执行证据缺失。已有命令失败、超时和取消口径照旧。

### 界面展示

待人工确认详情仍在提交检查结果附近展示「最近核验」，下方保留「重新核验」按钮。开始时按钮禁用并提示正在核验。尚无结果时提示还未核验。完成后恢复操作并显示通过或失败，失败时可以查看命令及诊断，再次核验。演示覆盖目标推断错误、长输出误报、修复后的通过和仍应拦截的零匹配。

[打开可交互演示](./ui-demo.html)
