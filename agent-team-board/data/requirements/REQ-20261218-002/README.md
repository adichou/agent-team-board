# REQ-20261218-002 技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:25.858Z

> **REQ-20261218-011 修订注记（2026-12-18，人工决策「栈目录改为静态路由，取消动态加载」）**：本条目已合入的动态加载器与登记表被 REQ-20261218-011 取代——栈目录契约与骨架导出统一 i_ 前缀（识别函数为 `i_getLanguages` / `i_getLanguage` 等），package.json exports 段移除，`registry.mjs` 与 `load-stack-support.mjs` 删除，启动门禁改为按静态路由表逐项核对，测试不得直接导入栈目录模块。下方 SPEC-01 / SPEC-04 / SPEC-05 / SPEC-06 / SPEC-09 与验收标准已按该口径修订；SPEC-02 / SPEC-03 / SPEC-07 / SPEC-08 不变。

## 背景

ATB 要支持不同技术栈的项目。现在各语言之间不同的地方（用例怎么登记、测试怎么跑、覆盖率怎么取）散落在十几个模块里，每处都自己按文件扩展名或清单文件名判断语言。接入指南（`skills/references/stack-support.md`）记录的后果是：漏改任何一处都不报错，只会静默按 JS 处理或静默跳过。

目标结构：每门语言一个目录，目录里的几个文件说明这门语言的全部差异。以后新增语言只需新增一个目录。

```
scripts/lib/stack-support/
├── lang-router.mjs       # 判断项目是什么技术栈
├── js/                   # package-info / code-parser / lintest-info / release-info
├── ts/
└── swift/
```

本单是这套结构的第一步：只搭骨架和路由，各目录里的文件由后续条目补（见「边界与分工」）。

## 痛点

1. 技术栈识别只在 `scripts/lib/litenvi-policy.mjs` 有一份，其他模块各自按扩展名或清单文件名判断，口径不一致。
2. 没有任何机制检查“一个栈目录写全了没有、写对了没有”，写错要到运行时才暴露，而且多数是静默出错。
3. 栈目录以外的地方以后仍可能新增按扩展名分流的代码，没有规则拦。

## 规格

### 正常流程

- **SPEC-01 语言路由**：`lang-router.mjs` 提供语言识别函数（REQ-20261218-011 起模块导出统一 i_ 前缀：`i_getLanguage(projectRoot)` / `i_getLanguages(projectRoot)`，调用方为生产代码，测试经 CLI 输出观察识别结果），返回当前项目的主技术栈语言名（`js` / `ts` / `swift`），未识别时返回空。另提供 `i_getLanguages(projectRoot)` 返回全部命中的语言。
- **SPEC-02 识别规则**（与现行 `litenvi-policy.mjs` 的识别结果一致）：
  - 根目录有 `package.json` 且未声明 `typescript` 依赖 → `js`
  - 根目录有 `package.json` 且声明了 `typescript` 依赖 → `ts`（同时 `js` 也命中）
  - 根目录有 `Package.swift` 或 `.xcodeproj` / `.xcworkspace` → `swift`
  - 混合项目（如同时有 `package.json` 与 `Package.swift`）全部命中；`getLanguage` 返回的主栈按 `swift` → `ts` → `js` 的顺序取第一个命中的
  - 清单文件读取或解析失败按“未声明”处理，不抛错
- **SPEC-03 现有调用方改走路由**：`litenvi-policy.mjs` 的技术栈识别改为调用语言路由（REQ-20261218-011 起为 i_ 前缀的 `i_getLanguages`），输出给 Agent 的技术栈标注文字不变。
- **SPEC-04 接口版本号**：栈目录内每个栈文件导出 `version`（本期为 `1`；REQ-20261218-011 起模块导出名为 `i_version`）。启动门禁按静态路由表逐项核对，不为 `1` 就报错，错误信息指出是哪个语言、哪个栈文件类型与实际版本（原 `loadStackSupport` 动态校验随动态加载取消，REQ-20261218-011）。
- **SPEC-05 启动门禁（REQ-20261218-011 修订为静态核对）**：`atb serve` 启动与 `atb refine next` / `atb loop prompt` 等命令入口保留启动门禁；动态加载与语言登记表取消（`registry.mjs`、`load-stack-support.mjs` 删除）后，门禁改为按路由文件静态路由表逐项核对每个语言栈对象的每个栈文件组——`version` 为 `1` 且必选方法齐全，任一缺失即非 0 退出并指出语言、栈文件类型与方法名。必选方法表（本期已确认）：`package-info` → `getName` / `getVersion` / `setVersion` / `getLitenviDependency` / `getLintDependency` / `getLintConfigFile`；`code-parser` → `locate` / `listMethods` / `extensions`；`lintest-info` → `testOne` / `testFile` / `testAll` / `lintestAll` / `lintestAllWithCoverage` / `parseResults`（`lint` 可选）；其余栈文件类型的必选方法在后续接入条目登记时按同一机制补充。静态路由下坏栈目录不可注入测试，失败路径由开发改动现场即时暴露（REQ-20261218-011 未覆盖范围 UC-02）。
- **SPEC-06 契约齐全性核对（REQ-20261218-011 修订为静态核对）**：栈目录契约文件的齐全性改由静态路由表承载——路由文件静态导入全部契约文件并按栈文件类型装配栈对象，门禁与评审按路由表逐项核对导出；「新语言登记进表即纳入验收」的登记表机制随 `registry.mjs` 取消，改为「新语言在路由文件增加一行静态导入与一个 case 即纳入验收」。
- **SPEC-07 边界 lint 规则**：新增 lint 规则 `atb-local/no-stack-detection-outside-stack-support`，在本仓库本地实现（不经 atb-eslint-plugin 提供、不新增插件条目），以项目内 plugin 对象注入并接线进 `eslint.config.mjs`。守的边界：`scripts/lib/` 内、`scripts/lib/stack-support/` 以外不允许出现按测试文件扩展名（`.swift` / `.ts` / `.tsx` / `.mts` / `.cts`）或栈清单文件名（`Package.swift` / `.xcodeproj` / `.xcworkspace`）判断技术栈的代码；`package.json` 文件名与 `.mjs` / `.js` 扩展名不属拦截面（清单读取与 ATB 自身 JS 形态有大量与技术栈识别无关的合法用途，识别统一收敛到 lang-router）。现有违规在规则 options 的豁免清单（`allowedFiles`）登记，由后续条目逐个消除。

### 异常流程

- **SPEC-08 未识别**：语言路由（REQ-20261218-011 起为 `i_getLanguage`）返回空，调用方按现状提示“未识别到支持的技术栈”并走 V1 模式，不报错。
- **SPEC-09 栈目录不合规**：启动即失败并指出文件和原因，不允许带着不合规的栈目录运行（REQ-20261218-011 起由静态门禁承担，失败路径不可注入测试，见 REQ-20261218-011 未覆盖范围 UC-02）。

### 界面设计

#### 界面展示

本单不涉及界面改动，不提供 ui-demo.html。

## 验收标准

- [ ] 纯 JS 项目、TS 项目、SwiftPM 项目、混合项目四种夹具下，语言路由识别结果符合 SPEC-02（REQ-20261218-011 起经 CLI 技术栈标注核验）
- [ ] `atb refine next` 与 `atb loop prompt` 输出的技术栈标注文字与实现前一致（回归）
- [ ] 栈文件 `version` 写错时启动门禁报错并指出语言、栈文件类型与实际版本（SPEC-04；REQ-20261218-011 静态核对口径，失败路径由改动现场暴露）
- [ ] 必选方法缺失时启动门禁报错并指出语言、栈文件类型与方法名（SPEC-05）；目录名一致性与语言重复校验随动态加载取消（REQ-20261218-011，登记表与目录扫描不复存在）
- [ ] 静态路由下 `atb loop prompt` 等命令入口正常通过启动门禁（SPEC-05 / SPEC-06，REQ-20261218-011 口径）
- [ ] 混合项目、未识别项目下相关现有用例全部通过（SPEC-02 / SPEC-08）
- [ ] 新 lint 规则对栈目录外的按扩展名 / 清单名分流代码报错，`stack-support` 目录内与豁免清单内的现有代码不报（SPEC-07）

## 边界与分工

- 本单只做骨架：路由、版本号、加载校验、契约测试机制、lint 规则。其中动态加载器 `load-stack-support.mjs`、登记表 `registry.mjs` 与 package.json exports 过渡声明已由 [REQ-20261218-011](../REQ-20261218-011/README.md) 以静态路由取代（2026-12-18 人工决策），后续条目按静态路由口径接入，不再往登记表登记、不声明 exports。
- 各目录里的文件与调用方迁移分别由以下条目承担：
  - package-info：[REQ-20261218-003](../REQ-20261218-003/README.md)
  - code-parser 与围栏收口：[REQ-20261218-004](../REQ-20261218-004/README.md)
  - lintest-info 与测试命令：[REQ-20261218-005](../REQ-20261218-005/README.md)
  - 覆盖率：[REQ-20261218-006](../REQ-20261218-006/README.md)
  - release-info：[REQ-20261218-007](../REQ-20261218-007/README.md)
  - 文档与分发：[REQ-20261218-010](../REQ-20261218-010/README.md)
- 第三方（项目自带）栈目录暂不支持，本单不做。
- 根 `AGENTS.md` 的技术栈对照表说法不在本单改。
