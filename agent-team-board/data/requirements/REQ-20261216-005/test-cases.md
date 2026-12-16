# 测试用例 — REQ-20261216-005 设置模块的 V2 模式，针对 swift PM 项目还要求引入 lint 规则库 atb-swift-lint

## 用例统计

- 总数：4 个可执行用例（全部为本单新行为的红灯用例，实现前应失败；护栏断言并入各用例，不单独登记）。
- 规格维度与用例：
  - SPEC-01 Swift PM 项目切 V2：引入代办写明 litenvi-swift 与 atb-swift-lint：SC-01。
  - SPEC-02 Swift 项目切 V1：移除代办同步写明两件：SC-02。
  - SPEC-03 混合栈项目草稿两栈四件齐全：SC-03。
  - SPEC-04 设置页 V2 说明写明 Swift 栈 lint 规则库（中英文同步）：SC-04。
- 涉及文件与方法：
  - `scripts/tests/ui/setting/swift-lint-draft-req-20261216-005.test.mjs`：`test_SC_01_Swift项目切V2引入代办写明atbSwiftLint`（SC-01）、`test_SC_02_Swift项目切V1移除代办写明atbSwiftLint`（SC-02）、`test_SC_03_混合栈保存V2草稿四件依赖齐全`（SC-03）、`test_SC_04_设置页V2说明写明Swift栈lint规则库`（SC-04）。
- 入口与分区：UI 分区（`uiTest.startup` 为 `atb serve`，首页 `/`）。四个用例均经 `scripts/tests/lib/lite-board.mjs`（`i_openBoard` / `i_openSettings`，见 `scripts/tests/lib/setting_util.mjs`）打开真实看板与设置页：SC-01 / SC-02 从设置页「任务流程」面板真实控件触发保存与代办创建；SC-03 经任务页同一 HTTP 通道（`POST /api/tasks/settings`）触发；SC-04 从页面说明折叠读取用户可见文案。独立观测面：内存卷 `<板根>/data/requirements/` 条目目录（含创建条目的 README.md）、`runtime/status/<单号>.json`、`runtime/tasks/settings.json`（模式落盘）与 `fixture.requests` 请求账本（创建请求体）。
- 单号生成口径：代办需求的生产单号按运行当天日期与按日计数器生成，SC-01 / SC-02 先从页面反馈捕获真实单号再断言落盘事实，不硬断言具体编号。
- 用例影响及变更说明（保留 / 修改 / 新增 / 删除）：
  - 新增 4 个红灯用例（上表 SC-01～SC-04，一一对应具名方法）。
  - 保留（既有用例核查）：本单为文字内容加法，不改模式判定、保存流程与创建通道。受影响入口反查：草稿生成入口 `i_litenviRequirementResult`（`scripts/lib/litenvi-policy.mjs`）仅有一个调用点 `scripts/server.mjs`（POST /api/tasks/settings 保存响应）；设置页说明文案仅出现在 `scripts/web/app.js`（中文原文）与 `scripts/web/i18n.js`（英文值）。据此核对既有用例：`ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs` 的 SC-06～SC-10 断言全部为 `includes` 点名依赖（litenvi-node、atb-eslint-plugin、litenvi-swift、「移除」「最新」），其中 SC-10（混合栈）断言的三件依赖是本单 SC-03 断言的子集，草稿新增 atb-swift-lint 字样后仍成立；Node 栈文案（SC-06 / SC-07 断言对象）、方向判定与一致零创建（SC-08）不在本单改动范围。`ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs` 的 SC-02 对说明折叠只断言事实词「只补条目文档」「红灯用例」「atb-eslint-plugin」，Swift 文案变化不影响。结论：既有用例全部保留、无需修订。
  - 英文翻译（i18n）：SPEC-04 的英文同步属实现要求（界面文案中英文同步，BUG-20260912-001；收口跑 i18n 相关测试），测试装配语言固定 zh-CN，不单独造英文红灯用例——SC-04 的可执行断言覆盖中文界面事实词（见未覆盖范围 UC-02）。

## 场景登记

- SCEN-01 同一份草稿经两条通道到达用户——保存响应 requirementDraft（接口面）与 POST /api/new 落成的条目 README（持久化面）都写明两件 Swift 依赖：SC-01 同时断言创建请求体与落盘条目 README（对应：SPEC-01 SC-01）。
- SCEN-02 移除方向与引入方向对称：切 V1 的草稿必须同时点名 litenvi-swift 与 atb-swift-lint，避免只删测试门面留下孤儿 lint 库：SC-02（对应：SPEC-02 SC-02）。
- SCEN-03 混合栈拼装两行齐全：Node 行（litenvi-node 与 atb-eslint-plugin）与 Swift 行（litenvi-swift 与 atb-swift-lint）同时出现在一份草稿（对应：SPEC-03 SC-03）。

## 未覆盖范围

- UC-01 「声明了 litenvi-swift 但缺 atb-swift-lint → 保存 V2 仍零创建」：现行判定边界（方向判定只对照 litenvi 家族依赖，与 Node 侧口径一致），规格异常流程已写明本单不扩大、不设用例锁死该边界；若后续要求「缺 lint 库也触发代办」属新判定行为，另立条目。（结论：不处理——边界行为已在规格写明，本单不改判定）
- UC-02 i18n 英文翻译的逐字断言：界面语言随浏览器 locale 装配（测试装配固定 zh-CN），英文面由 `scripts/web/i18n.js` 中文键同步机制与既有 i18n 测试守护；SC-04 覆盖中文界面事实词。（结论：不处理——同步机制已覆盖，收口跑 i18n 测试）
- UC-03 任务提示词与技术栈文件（`i_litenviInstructions`、atb-refine / atb-dev 技能）的依赖点名：提示词只给技能文件路径、不点名依赖清单，本单不改提示词装配与技能内容。（结论：不处理——无行为变化）

## 具体用例

### SPEC-01 Swift PM 项目切 V2：引入代办写明 litenvi-swift 与 atb-swift-lint

Swift PM 项目切 V2：引入代办写明 litenvi-swift 与 atb-swift-lint：仅含 Swift 技术栈的项目（有 Package.swift、未声明 litenvi-swift）在设置页切到 V2 保存时，自动创建的「引入 litenvi 测试基建」需求内容写明：Swift 栈在 Package.swift 中以 SwiftPM 引入 litenvi-swift（litenvi Swift 测试门面）与 atb-swift-lint（ATB Swift lint 规则库）——两件依赖、同一句 SwiftPM 口径；草稿经 POST /api/new 落成条目后，条目 README 描述里同样能看到这两个名字。

##### SC-01 Swift 项目切 V2：创建请求与落盘条目都写明两件依赖（场景 SCEN-01）

前置数据：内存卷仅播种 Package.swift（未声明 litenvi-swift），需求目录基线为空。
真实入口：设置页「任务流程」面板点选 V2 → 点 #lvSave → 等分区成功反馈并捕获真实单号。
预期：恰一次 POST /api/new（type=req，内容含 litenvi-swift、atb-swift-lint 与 SwiftPM 口径）；以捕获单号读取创建条目的 README.md，描述同样含 atb-swift-lint；状态文件为 submitted；settings.json litenvi.enabled=true。当前红灯原因：现行 Swift 栈草稿只写 litenvi-swift，断言 atb-swift-lint 失败。

```code-ref-js
{"path":"scripts/tests/ui/setting/swift-lint-draft-req-20261216-005.test.mjs","method":"test_SC_01_Swift项目切V2引入代办写明atbSwiftLint"}
```

### SPEC-02 Swift 项目切 V1：移除代办同步写明两件

Swift 项目切 V1：移除代办同步写明两件：已声明 litenvi-swift 的 Swift 项目切到 V1 保存时，自动创建的「移除 litenvi 测试基建」需求内容写明：从 Package.swift 移除 litenvi-swift 与 atb-swift-lint 的 SwiftPM 声明——移除方向与引入方向对称，不能只删 litenvi-swift 留下孤儿 lint 库。

##### SC-02 Swift 项目切 V1：移除代办同步写明 atb-swift-lint（场景 SCEN-02）

前置数据：Package.swift 以 SwiftPM 声明 litenvi-swift（`.package(name: "litenvi-swift", path: …)` 真实写法）。
真实入口：设置页「任务流程」面板点选 V1 → 点 #lvSave → 等分区成功反馈并捕获真实单号。
预期：恰一次 POST /api/new（type=req，内容含「移除」与 litenvi-swift、atb-swift-lint）；状态文件为 submitted；settings.json litenvi.enabled=false。当前红灯原因：现行移除草稿只写 litenvi-swift，断言 atb-swift-lint 失败。

```code-ref-js
{"path":"scripts/tests/ui/setting/swift-lint-draft-req-20261216-005.test.mjs","method":"test_SC_02_Swift项目切V1移除代办写明atbSwiftLint"}
```

### SPEC-03 混合栈项目草稿两栈四件齐全

混合栈项目草稿两栈四件齐全：同时有 package.json 与 Package.swift 的项目保存模式需要代办时，草稿内容同时写明 Node 两件（litenvi-node、atb-eslint-plugin）与 Swift 两件（litenvi-swift、atb-swift-lint）；保存响应 `litenviResult.requirementDraft` 即带出该内容，前端据草稿创建条目。

##### SC-03 混合栈保存 V2：草稿四件依赖齐全（场景 SCEN-03）

前置数据：package.json（未声明 litenvi-node）与 Package.swift（未声明 litenvi-swift）并存。
真实入口：POST /api/tasks/settings 保存 `{litenvi:{enabled:true}}`（任务页同一 HTTP 通道）。
预期：保存响应带出 litenviResult，needsRequirement='add'，requirementDraft 内容同时含 litenvi-node、atb-eslint-plugin、litenvi-swift、atb-swift-lint。当前红灯原因：现行 Swift 行无 atb-swift-lint，末项断言失败。

```code-ref-js
{"path":"scripts/tests/ui/setting/swift-lint-draft-req-20261216-005.test.mjs","method":"test_SC_03_混合栈保存V2草稿四件依赖齐全"}
```

### SPEC-04 设置页 V2 说明写明 Swift 栈 lint 规则库（中英文同步）

设置页 V2 说明写明 Swift 栈 lint 规则库（中英文同步）：设置页「任务流程」面板「V1 / V2 模式说明」折叠的 V2 原理段，Swift 栈写法从「Swift 为 litenvi-swift，经 SwiftPM 引入」改为「Swift 为 litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入」；`scripts/web/i18n.js` 中以该中文原文为键的英文翻译同步改为「Swift: litenvi-swift and atb-swift-lint via SwiftPM」（界面文案改动中英文同步并跑 i18n 相关测试，BUG-20260912-001）。分区布局、控件与状态反馈不变。

##### SC-04 设置页 V2 说明写明 Swift 栈两件依赖

前置数据：默认项目（无清单播种），说明文案为静态内容、不依赖技术栈。
真实入口：设置页「任务流程」面板，读取「V1 / V2 模式说明」折叠的用户可见文案。
预期：折叠保留既有 V2 原理事实词（红灯用例、litenvi-swift），并写明 atb-swift-lint（与 SwiftPM 口径同句）。当前红灯原因：现行文案无 atb-swift-lint，末项断言失败。

```code-ref-js
{"path":"scripts/tests/ui/setting/swift-lint-draft-req-20261216-005.test.mjs","method":"test_SC_04_设置页V2说明写明Swift栈lint规则库"}
```
