# REQ-20260930-001 beta 推送 export 阶段缺省自动生成 ExportOptions（显式文件优先）

- 状态：submitted（待人工接受）
- 创建：2026-09-30T02:57:57.301Z

## 描述

现状：pushBetaBuild 仅取项目根 ExportOptions.plist，缺失时 export 阶段如实报错（使用方 cam-media-man 已手工补文件兜底）。该文件内容可从工程与分发场景推导：method 对 TestFlight 固定为 app-store-connect（Xcode 15.3+）、signingStyle/teamID 取 pbxproj 的 CODE_SIGN_STYLE/DEVELOPMENT_TEAM、uploadSymbols=true。需求：exportOptionsPlist 缺失时由插件自动生成临时 ExportOptions 到构建临时目录并使用，项目根显式文件存在时仍优先（覆盖手动签名/Enterprise 等特殊场景）。对齐业界惯例（Xcode GUI/fastlane 均为工具内部生成，不要求用户手工维护）。

## 验收标准

- [ ] （待补充）
