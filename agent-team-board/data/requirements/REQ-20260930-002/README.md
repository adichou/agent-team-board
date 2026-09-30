# REQ-20260930-002 beta 推送签名能力预检与签名错误指引增强

- 状态：submitted（待人工接受）
- 创建：2026-09-30T04:30:13.527Z

## 描述

使用方现场（cam-media-man BLD-20260930-001）：工程 entitlements 声明 iCloud 容器，但 App ID 未启用 iCloud 能力，直到 export 阶段（archive 已跑完数分钟）才报 xcodebuild 原文（Provisioning profile ... doesn't include the iCloud capability），提示无任何操作指引，用户无法自行定位。两项改进：1) build 前预检对账——locate 已解析 pbxproj，补解析 CODE_SIGN_ENTITLEMENTS 的能力类 entitlements（iCloud/App Groups/Push 等），经 ASC API bundleIdCapabilities 查询 App ID 实际能力（该 API 已验证可用），缺失即在构建前失败，错误信息直接给出缺失能力、容器名与两条处理路径（Xcode Signing & Capabilities 一键修复 / developer.apple.com Identifiers 勾选）；2) 签名错误翻译——export/archive 失败时对常见签名错误模式（doesn't include the X capability/entitlements、No profiles were found、No signing certificate 等）匹配并附加中文操作指引，不再裸贴 xcodebuild stderr。

## 验收标准

- [ ] （待补充）
