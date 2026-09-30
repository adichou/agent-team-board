# 设计 — REQ-20260930-001 beta 推送 export 阶段缺省自动生成 ExportOptions（显式文件优先）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

beta（TestFlight）推送链路中，`pushBetaBuild`（beta-flow.mjs）只取项目根 `ExportOptions.plist`；
缺失时 `xcodebuild -exportArchive` 收到空文件并报『export 失败：需要 exportOptionsPlist』。该文件
本质是命令行导出 ipa 的接口要求（`-exportOptionsPlist` 必选参数），内容可从工程与分发场景推导，
不应要求使用方长期维护。

## 方案

（技术选型、接口设计、影响面）

数据流：显式文件判定与缺省推导在 beta-flow `pushBetaBuild`，plist 落盘在使用方隔离层
release-apple 真实适配器 `build`（构建临时目录在那里创建）。

- **签名信息解析（release-apple.mjs `parsePbxprojTargets`）**：在既有两遍只读解析上补取
  `DEVELOPMENT_TEAM` / `CODE_SIGN_STYLE`（与 PRODUCT_BUNDLE_IDENTIFIER 同一 Release 优先
  配置）；`locateApp` 一并透出 `developmentTeam` / `signingStyle`（新增字段，向后兼容）。
- **缺省求值（release-apple.mjs `deriveDefaultExportOptions`，导出函数）**：按 scheme 匹配
  target（回退 app target 优先），产出五键：`method` / `signingStyle` / `teamID` /
  `uploadSymbols=true` / `destination=export`；`signingStyle` 取 pbxproj `CODE_SIGN_STYLE`
  （缺省 automatic），`teamID` 取 `DEVELOPMENT_TEAM`，缺失即抛错（提示补显式
  ExportOptions.plist 或在工程 Signing & Capabilities 配置开发团队——不静默生成错误配置）。
  `method` 默认 `app-store-connect`（Xcode 15.3+ 值），探测 `xcodebuild -version`，主版本
  < 15.3 时回退旧值 `app-store`；探测失败按现代缺省值（export 仍由 xcodebuild 如实执行）。
- **plist 落盘与使用（release-apple.mjs `build`）**：`config.exportOptionsPlist`（显式）存在
  即用、内容透传；否则 `config.exportOptions`（缺省求值结果）序列化为固定五键 XML plist，
  写入构建临时目录（与 xcarchive 同目录，不进使用方项目）后传给
  `xcodebuild -exportArchive`。build 返回值新增 `outDir` 供清理；export 失败消息改为携带
  xcodebuild 真实输出（保留原占位文案兜底）。
- **pushBetaBuild 接线（beta-flow.mjs）**：项目根显式 `ExportOptions.plist` 存在 → 透传路径、
  不生成、不改写；缺失 → `deriveDefaultExportOptions` 求值（报错经 runBetaPush fail() 落
  v.beta.error 如实透出）后注入 build。
- **构建临时目录卫生**：beta 目录命名 `atb-release-xc-beta-<ts>`（仍匹配 `$TMPDIR/atb-release-xc-*`
  口径，与发布流水线产物目录 `atb-release-xc-<ts>` 区分——流水线产物按模块原则留本地追溯，
  不在清理范围）；`pruneBetaBuildDirs`（导出函数，tmpDir 可注入供测试）在每次 beta 构建开始前
  清理更早的失败目录、保留最近一次供排查；上传成功后 `pushBetaBuild` 即时清理本次目录，
  失败目录保留。
- **测试隔离**：`createBetaAdapter({ appleAdapter, ascJwtProvider })` 新增可选注入（不传则行为
  不变），供测试以 build/upload 桩与 JWT 桩隔离真实 xcodebuild 与 ASC 网络，延续「外部系统经
  适配器隔离」原则。

影响面：scripts/lib/release-apple.mjs（解析扩展 + build + 新导出函数）、scripts/lib/beta-flow.mjs
（pushBetaBuild 接线 + 适配器注入参数）、scripts/tests/bug-20260930-002.test.mjs（pbxproj 样本补
DEVELOPMENT_TEAM——真实 pushBetaBuild 路径现在会推导签名信息）；新增
scripts/tests/req-20260930-001.test.mjs。无 UI 文案改动（不涉及 i18n）。

**开源选型（REQ-20260909-015）**：未引入开源库（不创建 licenses.md）。理由：生成内容为固定五键
的 XML plist 字符串，十余行纯函数即可确定性序列化（含最小 XML 转义），引入 plist 解析库的成本
高于自研；pbxproj 解析沿用本仓既有自研只读解析器（BUG-20260930-002，其自研理由见该条目
design.md）。

## 风险与边界

- 手动签名 / Enterprise 分发等特殊场景不猜配置：缺省生成仅覆盖标准自动签名工程，特殊场景仍走
  显式 `ExportOptions.plist` 覆盖入口（报错文案指引导）。
- `signingStyle` 缺失回退 automatic、`method` 探测失败回退现代值均为文档化缺省（非静默错误配置）；
  `DEVELOPMENT_TEAM` 无缺省，缺失即报错。
- 版本探测为每次缺省生成增加一次 `xcodebuild -version` 调用（秒级以内，仅在无显式文件时发生）。
- 清理只作用于 `atb-release-xc-beta-*` 目录，不动流水线构建产物；并发多版本 beta 推送极端情况下
  保留策略以 mtime 最新为准（单实例常规使用无影响）。
