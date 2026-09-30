# BUG-20260930-002 beta locate/build 链路无法定位真实 Xcode 工程：pbxproj 发现与解析三重缺陷

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T01:59:26.536Z

## 现象

使用方项目 cam-media-man 的 BLD-20260930-001 beta 推送在 locate 阶段报『未在工程中定位到任何 target（Bundle ID 解析失败）』（凭据单 BUG-20260930-001 修复前置后新暴露）。三层根因（全部在真实 Xcode 工程上实测确认）：1) beta-flow.mjs runBetaPush 以 config:{} 调 locateApp，release-apple.mjs locateApp 只在 projectRoot 根拼 project.pbxproj，不发现 *.xcodeproj/ 子目录，pbx 路径必然不存在；2) 解析正则期望 /\* Begin PBXNativeTarget \*/，而真实 pbxproj 格式为 /\* Begin PBXNativeTarget section \*/，0 命中（cam-media-man 工程实测）；3) PRODUCT_BUNDLE_IDENTIFIER 位于 XCBuildConfiguration 段而非 PBXNativeTarget 块内，块内提取必然为空。另 build 阶段 pushBetaBuild 传 projectPath:'.' 给 xcodebuild -project，无法定位工程（应为 .xcodeproj 路径）。该链路此前仅经模拟适配器验证，未在真实工程跑通过。

## 复现步骤

1.

## 期望行为
