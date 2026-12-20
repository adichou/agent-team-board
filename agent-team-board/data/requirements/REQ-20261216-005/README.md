# REQ-20261216-005 设置模块的 V2 模式，针对 swift PM 项目还要求引入 lint 规则库 atb-swift-lint

- 状态：submitted（待人工接受）
- 创建：2026-12-16T01:13:16.197Z

## 背景

用户登记本单（2026-12-16）：设置模块已有 ATB V1 / V2 模式开关（REQ-20261214-004），切换到 V2 而项目清单还没声明依赖时，看板会自动创建一条「引入 litenvi 测试基建」代办需求，内容按检测到的技术栈写明要补齐的依赖。目前 Node 栈写明的是 litenvi-node 与 lint 规则库 atb-eslint-plugin 两件；Swift 栈只写明了 litenvi-swift，没有把 Swift 侧的 lint 规则库 atb-swift-lint 列进去。本单要求：针对 Swift PM 项目，V2 模式的依赖要求还要包含 atb-swift-lint。

现状事实（以代码为准，2026-12-16 核对）：

- 方向判定与草稿生成集中在 `scripts/lib/litenvi-policy.mjs` 的 `i_litenviRequirementResult`：保存模式时以「保存后的生效模式」对照「清单实际」，需要引入（add）或移除（remove）时带出 `litenviResult.requirementDraft`，看板前端经公开通道 `POST /api/new` 自动创建对应需求条目，条目正文即草稿内容。
- 草稿按检测到的技术栈拼接：Node 栈为「litenvi-node 与 atb-eslint-plugin」（引入方向注明按 npm 最新正式版本）；Swift 栈只有「litenvi-swift（litenvi Swift 测试门面）」一句，引入与移除两个方向都没有提 atb-swift-lint。
- atb-swift-lint 是 Swift 侧的 ATB lint 规则库（SwiftPM 包，真实清单形态见 BUG-20261215-017、REQ-20261215-002 的用例现场），与 Node 侧 atb-eslint-plugin 对应；V2 模式的验证口径「lint 静态扫描 + 本单关联用例」在 Swift 项目上依赖它。
- 设置页「任务流程」面板的「V1 / V2 模式说明」折叠里，V2 原理段同样只写了「Swift 为 litenvi-swift，经 SwiftPM 引入」（中文原文在 `scripts/web/app.js`，英文翻译在 `scripts/web/i18n.js`）。

## 痛点

- **Swift 项目的 V2 依赖清单不完整**：用户按现行代办文字补齐依赖后，Swift PM 项目装好了 litenvi-swift 却没有装 lint 规则库 atb-swift-lint——V2 要求的「lint 静态扫描 + 本单关联用例」在 Swift 项目上少一件基建，问题要到分析 / 开发任务真正跑 lint 时才暴露。
- **说明文案与真实要求不一致**：设置页说明讲 V2 要求时对 Node 写全了两件依赖，对 Swift 只写了一件；用户按说明核对项目依赖会被误导（以为装了 litenvi-swift 就齐了）。

## 规格

术语与边界（全文通用）：

- **Swift PM 项目**：项目根检测到 `Package.swift`（或 `.xcodeproj` / `.xcworkspace`）即视为含 Swift 技术栈，判定沿现行口径（`f_detectStacks`），本单不改。
- **清单是否声明 litenvi**：仍只看 litenvi 家族依赖（Node 看 litenvi-node，Swift 看 Package.swift 的 litenvi-swift SwiftPM 声明），atb-swift-lint 不参与方向判定——「声明了 litenvi-swift 但缺 atb-swift-lint」与 Node 侧「声明了 litenvi-node 但缺 atb-eslint-plugin」同属现行判定边界，本单不扩大（见异常流程）。
- **本单只改文字内容，不改判定与流程**：模式判定、保存流程、代办创建通道、创建反馈与失败重试全部沿用 REQ-20261214-004 既有行为；Node 栈文案不变。

### 正常流程

- **SPEC-01 Swift PM 项目切 V2：引入代办写明 litenvi-swift 与 atb-swift-lint**：仅含 Swift 技术栈的项目（有 Package.swift、未声明 litenvi-swift）在设置页切到 V2 保存时，自动创建的「引入 litenvi 测试基建」需求内容写明：Swift 栈在 Package.swift 中以 SwiftPM 引入 litenvi-swift（litenvi Swift 测试门面）与 atb-swift-lint（ATB Swift lint 规则库）——两件依赖、同一句 SwiftPM 口径；草稿经 POST /api/new 落成条目后，条目 README 描述里同样能看到这两个名字。
- **SPEC-02 Swift 项目切 V1：移除代办同步写明两件**：已声明 litenvi-swift 的 Swift 项目切到 V1 保存时，自动创建的「移除 litenvi 测试基建」需求内容写明：从 Package.swift 移除 litenvi-swift 与 atb-swift-lint 的 SwiftPM 声明——移除方向与引入方向对称，不能只删 litenvi-swift 留下孤儿 lint 库。
- **SPEC-03 混合栈项目草稿两栈四件齐全**：同时有 package.json 与 Package.swift 的项目保存模式需要代办时，草稿内容同时写明 Node 两件（litenvi-node、atb-eslint-plugin）与 Swift 两件（litenvi-swift、atb-swift-lint）；保存响应 `litenviResult.requirementDraft` 即带出该内容，前端据草稿创建条目。
- **SPEC-04 设置页 V2 说明写明 Swift 栈 lint 规则库（中英文同步）**：设置页「任务流程」面板「V1 / V2 模式说明」折叠的 V2 原理段，Swift 栈写法从「Swift 为 litenvi-swift，经 SwiftPM 引入」改为「Swift 为 litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入」；`scripts/web/i18n.js` 中以该中文原文为键的英文翻译同步改为「Swift: litenvi-swift and atb-swift-lint via SwiftPM」（界面文案改动中英文同步并跑 i18n 相关测试，BUG-20260912-001）。分区布局、控件与状态反馈不变。

### 异常流程

- 清单声明了 litenvi-swift 但缺 atb-swift-lint：方向判定仍为「一致」、保存 V2 不创建代办——判定只对照 litenvi 家族依赖，与 Node 侧现行口径一致；由此造成的 lint 规则库缺失不在本单解决（如需「缺 lint 库也触发代办」属新判定行为，另立条目）。
- 代办创建失败、清单损坏等异常：全部沿用 REQ-20261214-004 既有行为（失败反馈 + 重试创建、清单损坏按未声明处理），本单不新增异常分支。

### 界面设计

范围：设置页「任务流程」面板「V1 / V2 模式说明」折叠内 V2 原理段一句话文案（中文原文 + 英文翻译），分区结构、控件、生效标注、保存反馈与代办反馈全部沿用 REQ-20261214-004 设计（`.litenvi-mode-settings` 分区、三个单选、`#lvEffective`、`details.settings-fold`、`#lvSave` / `#lvStatus`、`#lvCreate`），不新增控件。改后中文文案全文：

> V2（litenvi 测试驱动）的原理：AI 分析直接产出可执行红灯用例，AI 开发按已确认用例实现，验证以 lint 静态扫描加本单关联用例为准；要求项目已引入对应技术栈的 litenvi 家族依赖与 lint 规则库（Node 为 litenvi-node 与 atb-eslint-plugin，经 npm 安装；Swift 为 litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入）。未识别到 Node / Swift 技术栈的项目不在看板内自行安装依赖，按技能文件指引处理并明确报告。

#### 界面展示

下面的交互演示模拟「任务流程」面板中的「V1 / V2 模式」分区（改后文案）：可展开「V1 / V2 模式说明」核对 Swift 栈两件依赖的写法，并切换 Swift 单栈 / 混合栈项目演示切 V2、V1 保存后自动创建的代办内容（两栈四件齐全）。

交互演示：[ui-demo.html](./ui-demo.html)（单文件、内联样式与脚本、无外网依赖；数据为演示态，不代表真实看板）。

### 验收条件

- [ ] SPEC-01：仅 Package.swift（未声明 litenvi-swift）的项目保存 V2，自动创建「引入 litenvi 测试基建」需求，内容含 litenvi-swift 与 atb-swift-lint（SwiftPM 口径），创建的条目 README 描述同样含两件。
- [ ] SPEC-02：已声明 litenvi-swift 的项目保存 V1，自动创建「移除 litenvi 测试基建」需求，内容含「移除」与 litenvi-swift、atb-swift-lint。
- [ ] SPEC-03：混合栈项目保存 V2，保存响应 requirementDraft 同时含 litenvi-node、atb-eslint-plugin、litenvi-swift、atb-swift-lint。
- [ ] SPEC-04：设置页说明折叠 V2 段含「litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入」；scripts/web/i18n.js 对应英文翻译同步含 atb-swift-lint。
- [ ] 不变量：Node 栈文案、方向判定口径、一致零创建、打开设置页零创建均不变（REQ-20261214-004 的 SC-06～SC-10 既有用例保持通过）。
