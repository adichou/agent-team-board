# 测试报告 — BUG-20260930-002 beta locate/build 链路无法定位真实 Xcode 工程：pbxproj 发现与解析三重缺陷

- 时间：2026-09-30T02:21:28.914Z
- 执行者：zcode-batch-093-1
- 测试框架：node:assert/strict + 真实格式 pbxproj 样本 + PATH 命令捕获桩
- 覆盖率：90%

## 总结

修复 beta locate/build 四层缺陷：新增 findXcodeProject（projDir 内发现 *.xcodeproj，显式路径直接用，找不到返回 null 不降级）与 parsePbxprojTargets（真实 pbxproj 两遍只读解析：PBXNativeTarget section 标记 + XCConfigurationList→XCBuildConfiguration 关联链，Release 优先，附带 SDKROOT）；locateApp 改发现+新解析，推送目标只取 app target（多 app 时按 SDKROOT 只取 iOS——macOS/watch 不误选）并回传 project 路径；runBetaPush 透传工程路径且 app 优先选取，pushBetaBuild 的 xcodebuild -project 传 .xcodeproj（原写死 '.'）。新增 bug-20260930-002.test.mjs 6 例先红后绿；cam-media-man 真实工程只读复核 locate 返回 cam-media-man-mobile / aldistudio.cam-media-man-mobile；npm test 386 文件全绿，无界面文案改动。

## 明细

（可粘贴命令输出、失败用例说明等）
