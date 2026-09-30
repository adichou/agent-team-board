# REQ-20260930-002 beta 推送签名能力预检与签名错误指引增强

- 状态：submitted（待人工接受）
- 创建：2026-09-30T04:30:13.527Z

## 描述

### 背景

使用方现场（cam-media-man BLD-20260930-001）：工程 entitlements 声明 iCloud 容器，但 App ID 未启用 iCloud 能力。问题直到 **export 阶段**（archive 已跑完数分钟）才暴露，且报错是 xcodebuild 原文直出（`Provisioning profile "..." doesn't include the iCloud capability`），无任何操作指引，使用者无法自行定位该去开发者账号配什么。签名配置类问题完全可以在构建前检出——所需信息（工程 entitlements、App ID 能力清单）两边都是可查的。

### 需求

**1. build 前签名能力预检（新增流水线步骤，env-credentials 之后、build 之前）**

- locate 阶段已解析 pbxproj，补解析所选 target 的 `CODE_SIGN_ENTITLEMENTS` 文件，提取能力类 entitlements（iCloud 容器 / App Groups / Push / Associated Domains / Sign in with Apple 等）；
- 经 ASC API `bundleIdCapabilities` 查询 App ID 实际已启用能力（该 API 已在 2026-09-30 现场验证可用；注意此端点不支持 `limit` 参数）；
- 对账不一致即在 **构建开始前** 失败（不浪费数分钟 archive），错误信息包含：缺失的能力/容器名（如 `iCloud.aldistudio.cam-media-man-mobile`）、以及两条处理路径：
  - Xcode → target → Signing & Capabilities（自动签名一键修复，会自动注册容器）；
  - developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → 选中 App ID 开启能力并勾选容器；
- 预检失败不产生任何 ASC 侧变更（只读对账）；ASC API 不可达时降级为警告不阻塞（保持离线可用性）。

**2. 签名错误翻译指引（export/archive 失败的兜底）**

- 对 xcodebuild 常见签名错误模式匹配并附加中文操作指引，不裸贴 stderr：
  - `doesn't include the X capability` / `doesn't include the ... entitlements` → 指引开启对应能力（同上两条路径）；
  - `No profiles for 'X' were found` → 检查自动签名/Team/开发者账号 membership；
  - `No signing certificate ... found` → 证书安装与信任指引（security find-identity 排查）；
  - `requires ... iCloudContainerEnvironment`（ExportOptions 缺 iCloud 环境值）→ 说明需在 ExportOptions 指定 Production/Development；
- 原始错误保留在错误详情/日志（可展开），指引作为首屏信息。

**3. 缺失能力的一键修复（预检失败的修复动作，经用户确认执行）**

- 预检发现 App ID 缺失能力时，除指引外提供**一键修复**：对 ASC API `bundleIdCapabilities` 支持的能力（2026-09-30 实测 POST 启用 ICLOUD 返回 201；枚举含 ICLOUD / PUSH_NOTIFICATIONS / ASSOCIATED_DOMAINS / SIRIKIT / WALLET 等），经用户在 Status Board 确认后自动 POST 启用，修复后自动重跑预检，通过则继续流程；
- API 覆盖不到的部分**如实告知不可自动修复**，避免假希望：
  - iCloud 容器注册与关联（实测无 API：`cloudContainers` 端点 404）——须 Xcode Signing & Capabilities 一键修复或网页 Identifiers 勾选；
  - APP_GROUPS 等不在 `bundleIdCapabilities` 枚举内的能力——指引网页操作；
- **不默认静默修改开发者账号**：修复动作必须经用户显式确认（看板 UI 确认按钮；凭据只读权限或 API 拒绝时如实报错）。

## 验收标准

- [ ] entitlements 声明 iCloud 容器而 App ID 未启用 iCloud 时：beta 推送在 build 前失败，错误信息含容器名与两条处理路径，全程不执行 archive；
- [ ] App ID 能力配置就位后同工程预检通过，流程继续；
- [ ] ASC API 不可达时预检降级为警告（流程继续，风险自担），不阻塞推送；
- [ ] export/archive 阶段真实签名错误首屏显示中文指引，原始 stderr 可在详情中查看；
- [ ] 错误指引不吞掉、不改写原始错误信息（只追加指引）；
- [ ] 一键修复：API 可修复能力经确认后启用成功并自动续跑预检；iCloud 容器关联等 API 不可修复项明确提示需人工路径；无用户确认不发生任何账号变更；
- [ ] 测试覆盖：entitlements 解析（plist 数组/多容器）、能力对账（缺失/齐全/API 失败降级）、错误模式匹配（四种模式）、一键修复确认门槛与 API 白名单；既有用例不回归。

