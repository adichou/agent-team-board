# 测试用例 — REQ-20260930-002 beta 推送签名能力预检与签名错误指引增强

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 测试文件（2026-11-03 页面收编退役）：`scripts/tests/blackbox/build/build-beta-page.test.mjs`——顶层旧测试 `req-20260930-002.test.mjs` 退役，逐条映射见 scripts/tests/lib/retired-top-tests-page-batch.json。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| C1a | parsePbxprojTargets 补解析所选 target 的 `CODE_SIGN_ENTITLEMENTS`（Release 配置优先），locateApp 一并透出 | P0 | 待跑 |
| C1b | entitlements 解析（XML plist 最小取值）：数组（iCloud 多容器）、单字符串（aps-environment）、bool；映射到能力类（iCloud 容器 / App Groups / Push / Associated Domains / Sign in with Apple 等） | P0 | 待跑 |
| C1c | 无能力类 entitlements / 无 CODE_SIGN_ENTITLEMENTS → 声明为空（预检直通） | P0 | 待跑 |
| C2a | 能力对账（纯函数）：声明 iCloud 容器而 App ID 未启用 → missing 含容器名；App ID 能力齐全 → 通过；ICLOUD 已启用 → 不误报 | P0 | 待跑 |
| C2b | 一键修复白名单：ICLOUD / PUSH_NOTIFICATIONS / ASSOCIATED_DOMAINS / SIRIKIT / WALLET 可修复；APP_GROUPS / SIGN_IN_WITH_APPLE 等标记需人工 | P0 | 待跑 |
| C3a | runBetaPush 预检失败：entitlements 声明 iCloud 容器 + App ID 未启用 → build 前失败（push/build 零调用、不执行 archive），错误含容器名与两条处理路径（Xcode Signing & Capabilities / developer.apple.com Identifiers），capabilityCheck 落账 | P0 | 待跑 |
| C3b | App ID 能力就位 → 预检通过流程继续（build/upload 正常调用），capabilityCheck=passed | P0 | 待跑 |
| C3c | ASC API 不可达（查询抛错 / 凭据不可用）→ 降级为警告不阻塞（流程继续），capabilityCheck=degraded 含警告句 | P0 | 待跑 |
| C3d | 适配器未实现 checkSigningCapabilities（既有模拟适配器）→ 跳过预检不报错（零回归） | P0 | 待跑 |
| C4a | 签名错误指引四种模式匹配：doesn't include capability/entitlements、No profiles for 'X' were found、No signing certificate … found、requires … iCloudContainerEnvironment；非签名错误不误加 | P0 | 待跑 |
| C4b | 指引不吞不改写原始错误：apple.build 失败 result.guide 注入、pushBetaBuild 抛错带 guide，runBetaPush 落 v.beta.error（message 保留原文、guide 独立），betaView 透出 errorGuide/errorDetail | P0 | 待跑 |
| C5a | 一键修复确认门槛：未带显式确认（confirm≠true）→ 拒绝执行且不发生任何 ASC 写调用 | P0 | 待跑 |
| C5b | 一键修复（白名单能力，经确认）：POST /v1/bundleIdCapabilities 请求形状正确（capabilityType + bundleId 关系）、仅白名单内能力；修复后自动重跑预检，通过则自动续跑推送 | P0 | 待跑 |
| C5c | iCloud 容器项如实告知不可自动修复：启用 ICLOUD 能力后容器注册与关联仍需人工（needsManual 明确提示），不自动续跑 | P0 | 待跑 |
| C5d | APP_GROUPS 等不在枚举内的能力 → 不 POST、unfixable 指引网页操作 | P0 | 待跑 |
| C5e | ASC API 拒绝（HTTP 403 等）→ failed 如实回报不误报成功；凭据只读/不可用 → 如实报错 | P1 | 待跑 |
| C6a | 前端：预检失败渲染缺失清单与「一键修复」入口（确认弹窗后提交）；guide 首屏 + 原始错误可展开（details）；降级警告展示 | P1 | 待跑 |
| C6b | i18n 中英同步：新增词条登记 EN / EN_DYNAMIC | P0 | 待跑 |
