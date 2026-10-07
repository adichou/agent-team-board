# REQ-20260930-001 beta 推送 export 阶段缺省自动生成 ExportOptions（显式文件优先）

- 状态：submitted（待人工接受）
- 创建：2026-09-30T02:57:57.301Z

## 描述

### 背景

beta（TestFlight）推送链路中，`pushBetaBuild` 仅取项目根 `ExportOptions.plist`（beta-flow.mjs，存在即用），缺失时向 `xcodebuild -exportArchive` 传空文件并如实报错『export 失败：需要 exportOptionsPlist（含签名与分发方式）』。使用方项目 cam-media-man（BLD-20260930-001）已手工补文件兜底，但该文件并非需要长期维护的资产——它是命令行导出 ipa 的接口要求（`-exportOptionsPlist` 为 `xcodebuild -exportArchive` 必选参数），内容可从工程与分发场景完全推导；Xcode GUI 向导与 fastlane 均为工具内部生成，不要求用户手工维护。

### 需求

- `exportOptionsPlist` 缺失时，由插件从 locate 阶段已解析的工程信息自动生成缺省 ExportOptions，写入构建临时目录（与 xcarchive 同目录，不进项目仓库）后使用：
  - `method = app-store-connect`（TestFlight/App Store 分发；Xcode 15.3+ 值，旧值 `app-store` 的兼容在实现时评估是否需要探测 xcodebuild 版本）；
  - `signingStyle` 取 pbxproj `CODE_SIGN_STYLE`（缺省 automatic）；
  - `teamID` 取所选 target 的 `DEVELOPMENT_TEAM`；
  - `uploadSymbols = true`、`destination = export`；
- 项目根显式 `ExportOptions.plist` 存在时**仍优先**使用，自动生成仅作兜底——手动签名 profile、Enterprise 分发等特殊场景保持显式覆盖入口；
- 自动生成的文件只在构建临时目录，随临时目录生命周期清理，不在使用方项目产生任何新文件。

## 验收标准

- [ ] 无项目根 `ExportOptions.plist` 的标准自动签名工程，beta 推送可走通 export 阶段（产出 ipa），不再报『需要 exportOptionsPlist』；
- [ ] 项目根存在显式 `ExportOptions.plist` 时行为不变（优先使用，内容透传）；
- [ ] 自动生成内容包含 method / signingStyle / teamID / uploadSymbols / destination，且 teamID、signingStyle 与所选 target 的 pbxproj 配置一致；
- [ ] locate 无法解析出 DEVELOPMENT_TEAM / CODE_SIGN_STYLE 时有明确报错（提示补显式文件或工程签名配置），不静默生成错误配置；
- [ ] 构建临时目录（`$TMPDIR/atb-release-xc-*`）卫生：上传成功后清理本次构建临时目录；失败的构建目录保留最近一次供排查，更早的失败目录清理；
- [ ] 测试覆盖：缺省生成路径、显式覆盖路径、team 缺失报错路径；既有 release-apple / beta-flow 用例不回归。

### 实施注意（2026-09-30 cam-media-man 现场实证）

- 声明了 iCloud entitlements（`ubiquity-container-identifiers` 等具体容器）的工程，**Xcode 云端自动管理的分发 profile（"iOS Team Store Provisioning Profile"）对 ubiquity 一律给团队通配 `TEAMID.*`，与 entitlements 字面校验必不匹配**——automatic 云端签名路线对此类工程不可用；缺省自动生成需检测到 iCloud entitlements 时提示走手动签名（需 Apple Distribution 证书 + 手动 App Store profile，可经 Profiles API 辅助创建）；
- App ID 的 iCloud capability 存在 `ICLOUD_VERSION` 模式（XCODE_5 兼容 / XCODE_6 现代）：**XCODE_5 模式下 profile 的 ubiquity 恒为通配**（无论容器关联），必须 XCODE_6——经 API 启用 ICLOUD 时勿默认传 XCODE_5（2026-09-30 现场踩坑：API 启用时按文档模板传 XCODE_5 导致持续签名失败，切换 XCODE_6 后 profile 立即带具体容器）；
- 带 iCloud 的 app-store 导出必须显式提供 `iCloudContainerEnvironment`（TestFlight 用 Production）。

