# 设计 — REQ-20260930-002 beta 推送签名能力预检与签名错误指引增强

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

使用方现场（cam-media-man BLD-20260930-001）：entitlements 声明 iCloud 容器而 App ID 未启用
iCloud，问题拖到 export 阶段才以 xcodebuild 原文暴露，无操作指引。签名配置类问题所需信息
（工程 entitlements、App ID 能力清单）两边都可查，应在 build 前只读对账。

## 方案

**接入点**：版本计划内测推送（`beta-flow.mjs` runBetaPush）——凭据检查 / locate 之后、
pushBetaBuild（build）之前插一步签名能力预检；发布八阶段流水线不动（需求场景为 beta 推送链路）。

**模块分工**（复用既有分层：pbxproj / plist 解析在 release-apple，ASC 调用在 beta-flow）：

1. **entitlements 声明解析**（`release-apple.mjs`，与 locate 同一 pbxproj 解析口径）：
   - `parsePbxprojTargets` 补取所选 target 的 `CODE_SIGN_ENTITLEMENTS`（Release 配置优先，
     与 DEVELOPMENT_TEAM 同一口径），`locateApp` 透出；
   - `parseEntitlementsCapabilities(text)`：XML plist 最小取值（`<key>` 后的 `<string>` /
     `<array><string>` / `<true/>` 三形态，约二十行确定性解析），按规则表
     `ENTITLEMENT_CAPABILITY_RULES` 把能力类 entitlements 键映射为 ASC 能力：
     iCloud 容器 / iCloud 服务 → ICLOUD、aps-environment → PUSH_NOTIFICATIONS、
     associated-domains → ASSOCIATED_DOMAINS、siri → SIRIKIT、pass-type-ids → WALLET、
     application-groups → APP_GROUPS、applesignin → SIGN_IN_WITH_APPLE（容器 / 组名 /
     域名等声明的值随行保留，供错误信息引用）。
2. **能力对账**（纯函数 `reconcileCapabilities`）：声明 vs App ID 已启用集合（大小写不敏感）
   → 缺失清单；`ASC_FIXABLE_CAPABILITIES` 白名单标注可否经 API 修复
   （ICLOUD / PUSH_NOTIFICATIONS / ASSOCIATED_DOMAINS / SIRIKIT / WALLET——2026-09-30 现场
   实测枚举口径；APP_GROUPS / SIGN_IN_WITH_APPLE 等不在枚举内 → 需人工）。
3. **ASC 查询**（`beta-flow.mjs` 真实适配器）：`GET /v1/bundleIds?filter[identifier]=` 定位
   App ID → `GET /v1/bundleIds/{id}/bundleIdCapabilities` 取已启用能力（该关系端点不支持
   `limit` 参数，不带分页）；写操作 `POST /v1/bundleIdCapabilities`（body 带 capabilityType +
   bundleId 关系）。ASC 访问经 `createBetaAdapter` 新增可选 `ascHttp` 注入点隔离（生产默认
   包装 ascGet/ascRequest，测试注入桩，与既有 appleAdapter / ascJwtProvider 注入口径一致）。
4. **预检语义**：缺失即在 build 前失败（不浪费 archive），错误信息含缺失能力 / 容器名与两条
   处理路径（Xcode Signing & Capabilities 一键修复；developer.apple.com Identifiers 勾选）；
   预检全程只读对账，不产生 ASC 变更；ASC API 不可达 / 未定位到 App ID → 降级为警告不阻塞
   （capabilityCheck=degraded，风险自担）；适配器未实现该方法（既有模拟适配器）→ 跳过
   （零回归）。
5. **签名错误指引**（`release-apple.mjs` 纯函数 `signingErrorGuide`）：四种 xcodebuild 常见
   签名错误模式匹配（doesn't include … capability/entitlements、No profiles for 'X' were
   found、No signing certificate … found、requires … iCloudContainerEnvironment）→ 中文操作
   指引；真实适配器 build（archive / export 失败）注入 `result.guide`，pushBetaBuild 抛错
   附带，runBetaPush 落 `v.beta.error = { message（原文不动）, guide, detail }`；
   前端首屏显示指引、原始 stderr 在 `<details>` 展开——只追加指引，不吞不改写原文。
6. **一键修复**（经用户显式确认）：服务端 `POST /api/build/version/beta/fix-capabilities`，
   流程函数 `fixBetaCapabilities` 强制 `confirm === true` 门槛（无确认不发生任何账号变更）；
   重新预检取当前缺失 → 仅白名单能力 POST 启用 → 自动重跑预检；通过且无人工项才自动续跑
   推送。iCloud 容器注册与关联（实测无 API）与 APP_GROUPS 等如实标注 needsManual /
   unfixable，指引 Xcode / 网页人工路径；API 拒绝如实回报。落账 `v.beta.capabilityCheck` /
   `v.beta.capabilityFix`，betaView 透出供前端渲染修复入口与结果。
7. **前端**（`web/build.js`）：内测页签渲染预检失败清单（可修复 / 需人工分标）+「一键修复」
   按钮（二次确认弹窗，说明将修改开发者账号）；降级警告行；guide 首屏 + 原始错误
   details。文案同步 i18n.js（EN / EN_DYNAMIC）。

**数据落点**：`v.beta.capabilityCheck` / `v.beta.capabilityFix` / `v.beta.error.guide|detail`
（build-store version.json，runtime 应用数据，随版本计划保留）。

**开源选型（REQ-20260909-015）**：未引入第三方库——pbxproj 解析复用本仓自研两遍解析
（BUG-20260930-002），entitlements plist 取值仅需 string / array / bool 三形态的确定性匹配，
ASC REST 为标准 fetch 封装（ascGet/ascRequest 既有），引入 plist / xcode-proj 类库的成本
与依赖面高于自研，故沿用自研（理由：引入成本高于自研；无合适库——现有 pbxproj 解析已
自研且无包分发需求）。

## 风险与边界

- 预检为只读对账，能力级比对（容器是否已关联无 API 可查）——一键修复启用 ICLOUD 后仍如实
  提示容器需人工关联，不自动续跑，避免假希望；
- ASC API 不可达降级为警告由用户风险自担（保持离线可用性），警告常驻内测页直至下次推送；
- 修复动作只 POST 白名单内能力且必须显式确认，服务端 / 适配器双重校验；
- 既有模拟适配器无 checkSigningCapabilities 方法 → 跳过预检，既有用例零回归；
- 错误指引只追加不改写：message 恒为原始错误，guide 独立存放。
