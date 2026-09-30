# 测试报告 — REQ-20260930-002 beta 推送签名能力预检与签名错误指引增强

- 时间：2026-09-30T05:29:35.520Z
- 执行者：zcode-batch-095-3
- 测试框架：node:test
- 覆盖率：18%（口径沿用本批次兄弟条目——数值为用例条数，18/18 通过）

## 总结

beta 推送签名能力预检（build 前只读对账 entitlements vs ASC bundleIdCapabilities，失败含容器名与两条处理路径，ASC 不可达降级警告）+ 签名错误中文指引（四种 xcodebuild 模式，原文不改写、guide 首屏/details 展开）+ 一键修复（confirm 门槛、白名单 POST、重跑预检、iCloud 容器等如实标注人工）；18 例全过，全量 npm test 389 文件零回归

## 明细

### 覆盖情况（验收标准 ↔ 用例）

| 验收标准 | 用例 | 结果 |
| ---- | ---- | ---- |
| entitlements 声明 iCloud 容器而 App ID 未启用：beta 推送 build 前失败，错误含容器名与两条路径，全程不执行 archive | C3a（push/build 零调用；错误含 `iCloud.aldistudio.cam-media-man-mobile` / Signing & Capabilities / developer.apple.com Identifiers） | 通过 |
| App ID 能力就位后同工程预检通过，流程继续 | C3b（push 正常执行，capabilityCheck=passed） | 通过 |
| ASC API 不可达时预检降级为警告（流程继续），不阻塞 | C3c + C2c（网络错误 / 凭据不可用两种降级） | 通过 |
| export/archive 真实签名错误首屏中文指引、原始 stderr 可在详情查看 | C4a（四种模式）+ C4b（真实 xcodebuild 桩 → build 注入 guide → pushBetaBuild 抛错附带 → v.beta.error 落账 → betaView 透出 errorGuide/errorDetail；C6a 前端 details 展开） | 通过 |
| 错误指引不吞掉、不改写原始错误（只追加指引） | C4b（message 恒为原文；guide/detail 独立字段） | 通过 |
| 一键修复：API 可修复能力经确认后启用并自动续跑；iCloud 容器等不可修复项明确人工路径；无确认不发生账号变更 | C5a（confirm 门槛，零 ASC 写调用）+ C5b（POST 形状 / 白名单过滤 / 重跑预检 / autoContinue）+ C5c（ICLOUD 容器 needsManual 不自动续跑）+ C5d（APP_GROUPS 指引网页）+ C5e（HTTP 403 如实回报） | 通过 |
| 测试覆盖：entitlements 解析 / 能力对账 / 错误模式 / 一键修复门槛与白名单 | C1a~C1c、C2a~C2c、C4a、C5a~C5e | 通过 |
| 既有用例不回归 | 全量 npm test 389 文件 0 失败（含 req-20260929-004 / req-20260930-001 / bug-20260930-002/003 / release-* / i18n-*） | 通过 |
| 中英文同步（BUG-20260912-001） | C6b（EN 12 条 + EN_DYNAMIC 4 条 + 条目锚点；i18n-dict/coverage/runtime 全绿） | 通过 |

### 关键实现锚点

- `scripts/lib/release-apple.mjs`：`ENTITLEMENT_CAPABILITY_RULES` / `parseEntitlementsCapabilities` / `reconcileCapabilities` / `ASC_FIXABLE_CAPABILITIES` / `signingErrorGuide`；`parsePbxprojTargets` 补 `CODE_SIGN_ENTITLEMENTS`（Release 优先）；真实 `build` 失败注入 `guide`（原文不改写）。
- `scripts/lib/beta-flow.mjs`：`runBetaPush` build 前预检（失败含两条处理路径；降级警告；旧适配器跳过零回归）；`fail()` 保留 guide/detail；`createBetaAdapter` 增 `ascHttp` 注入 + `checkSigningCapabilities`（bundleIdCapabilities 端点不带 limit）/ `enableBundleCapabilities`（白名单 POST）；`fixBetaCapabilities`（confirm 门槛 / 重跑预检 / needsManual 如实告知 / autoContinue）。
- `scripts/server.mjs`：`POST /api/build/version/beta/fix-capabilities`（confirm 透传；autoContinue 时自动续跑推送）。
- `scripts/web/build.js`：修复区 + 确认弹窗 + 指引首屏 + 原始错误 details + 降级警告行；`scripts/web/i18n.js` 同步 EN / EN_DYNAMIC。

### 说明

- 未引入第三方库（开源选型自研理由见 design.md）；licenses.md 不适用。
- 发布八阶段流水线（release-apple runApplePipeline）未改动——需求场景与验收均针对 beta 推送链路；签名错误指引经真实适配器 build 注入，两条链路共用。
