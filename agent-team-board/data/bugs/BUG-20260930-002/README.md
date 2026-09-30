# BUG-20260930-002 beta locate/build 链路无法定位真实 Xcode 工程：pbxproj 发现与解析三重缺陷

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260929-004（beta-flow.mjs 引入 beta 推送链路，locate 以 `config:{}` 调用且 build 传 `projectPath:'.'`）+ REQ-20260910-029（release-apple.mjs 引入 locateApp 的 pbxproj 最小化解析，正则与真实格式不符）
- 创建：2026-09-30T01:59:26.536Z

## 现象

使用方项目 cam-media-man 的 BLD-20260930-001 beta 推送在 locate 阶段报『未在工程中定位到任何 target（Bundle ID 解析失败）：无法推送 TestFlight，请确认工程为 Apple 应用工程』。凭据问题（BUG-20260930-001 的临时绕过）解决后新暴露。工程为标准 Xcode 工程（`cam-media-man.xcodeproj/project.pbxproj` 存在，含 10 处 PRODUCT_BUNDLE_IDENTIFIER）。

## 复现步骤

1. 任一标准 Xcode 工程仓库（`.xcodeproj/` 子目录含 `project.pbxproj`，与 atb 看板同仓库根）；
2. 在 Status Board「版本记录」对版本执行 beta（TestFlight）推送；
3. locate 阶段即报『未在工程中定位到任何 target（Bundle ID 解析失败）』。

## 期望行为

- `locateApp` 能在 projectRoot 下自动发现 `*.xcodeproj/project.pbxproj`（`config.projectPath` 显式指向 `.xcodeproj` 时优先使用）；
- target 名与 Bundle ID 解析符合真实 pbxproj 格式（`/* Begin PBXNativeTarget section */`；PRODUCT_BUNDLE_IDENTIFIER 按 XCBuildConfiguration → buildConfigurationList 关联到 target）；
- `pushBetaBuild` 把定位到的 `.xcodeproj` 路径传给 `xcodebuild -project`。

## 验收标准

- 对 cam-media-man 工程运行 beta 推送，locate 阶段解析出 app target（如 `cam-media-man-mobile`，bundle id `aldistudio.cam-media-man-mobile`），不再报『未定位到任何 target』；
- 解析结果正确区分 app / 测试扩展等 target，多 target 时按 app 优先规则选取；
- `scripts/tests/release-apple.test.mjs`（或 beta-flow 对应测试）新增真实格式 pbxproj 样本用例并通过；既有用例不回归。
