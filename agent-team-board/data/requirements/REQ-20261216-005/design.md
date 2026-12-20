# 设计 — REQ-20261216-005 设置模块的 V2 模式，针对 swift PM 项目还要求引入 lint 规则库 atb-swift-lint

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

Swift PM 项目的 V2 模式依赖清单不完整：切模式自动创建的「引入 / 移除 litenvi 测试基建」代办与设置页说明文案里，Swift 栈只写了 litenvi-swift，漏掉了 lint 规则库 atb-swift-lint。用户按现有文字补依赖后，V2 要求的「lint 静态扫描 + 本单关联用例」在 Swift 项目上缺一件基建。本单只补文字内容，不改判定与流程。

## 方案

（技术选型、接口设计、影响面）

**实施要点（开发阶段补充，2026-12-16）**：全部为文字内容加法，共改 3 个文件、两处文案面，不动任何判定与流程代码。

1. **代办草稿两方向补齐 atb-swift-lint**（`scripts/lib/litenvi-policy.mjs` 的 `i_litenviRequirementResult`）：
   - 引入方向（生效 V2、清单未声明）：Swift 栈一句从「引入 litenvi-swift（litenvi Swift 测试门面）」扩为「引入 litenvi-swift（litenvi Swift 测试门面）与 atb-swift-lint（ATB Swift lint 规则库）」，保持同一句 SwiftPM 口径。
   - 移除方向（生效 V1、清单仍声明）：Swift 栈一句从「移除 litenvi-swift 的 SwiftPM 声明」扩为「移除 litenvi-swift 与 atb-swift-lint 的 SwiftPM 声明」，与引入方向对称。
   - 方向判定（`i_effectiveLitenviEnabled` 对照清单声明）、混合栈拼装、无栈兜底文案、零创建行为全部不变；函数头注释同步补 atb-swift-lint。
2. **设置页 V2 说明文案中英同步**（SPEC-04）：
   - 中文原文在 `scripts/web/app.js`「V1 / V2 模式说明」折叠：Swift 栈写法改为「Swift 为 litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入」（与 README 界面设计节的改后全文一致）。
   - `scripts/web/i18n.js` 以该中文原文为键的条目同步改键（键即中文原文）并把英文值改为「Swift: litenvi-swift and atb-swift-lint via SwiftPM」。键值一起改是因为中文原文变了，旧键不再命中。

**影响面**：代办草稿只经 `scripts/server.mjs` 的 POST /api/tasks/settings 保存响应带出、前端据草稿 POST /api/new 创建条目，两处均在 REQ-20261214-004 既有通道上，本单不改。Node 栈两件依赖文案、混合栈四件拼装顺序不变；既有用例（REQ-20261214-004 的 SC-06～SC-10 等 10 个）实测全部保持通过。

**开源选型（REQ-20260909-015）**：本单未引入任何开源库（纯文案改动，无新增依赖），不创建 licenses.md。

## 风险与边界

- 判定边界不扩大：atb-swift-lint 不参与方向判定，「声明了 litenvi-swift 但缺 atb-swift-lint」仍视为一致、零创建（README 异常流程写明，如需新判定行为另立条目）。
- 草稿文字变长不改变创建通道行为：草稿经既有 POST /api/new 落成条目，失败重试沿 REQ-20261214-004 既有行为。
- 界面仅改一句话文案，分区布局、控件与状态反馈不变。
