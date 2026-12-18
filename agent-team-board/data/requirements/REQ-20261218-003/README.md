# REQ-20261218-003 技术栈单文件接入：package-info 统一读写包配置（名称、版本、依赖、lint 配置文件）

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:26.252Z

## 背景

每个项目都有一个“包配置文件”（JS / TS 是 `package.json`，Swift 是 `Package.swift`），里面写着包名、版本、依赖和脚本。ATB 有多处要读它：判断项目引入了哪些依赖、发布时写回版本号、检查依赖是否已发布等。

这些读取现在散在各模块里，而且写死 `package.json`。SwiftPM 和 Java 项目因此读不到任何信息。

本单在每个栈目录提供 `package-info.mjs`，把“包配置文件在哪、怎么读”收成一处。

## 痛点

1. 读依赖、版本、包名的代码分散在 `litenvi-policy.mjs`、`build-dep-versions.mjs`、`deps-consistency.mjs`、`license-catalog.mjs` 等模块，各写一套。
2. 非 `package.json` 项目读不到包配置，相关功能静默跳过。
3. lint 配置文件的位置没有统一来源，后端通用化 lint 指引（REQ-20261218-008）需要它。

## 规格

### 正常流程

- **SPEC-01 文件与方法**：`stack-support/<lang>/package-info.mjs` 导出 `version` 与下列方法（模块导出统一加 i_ 前缀，如 `i_getName`、`i_setVersion`——人工决策 2026-12-18，不往 package.json 声明 exports；下表方法名为经 REQ-20261218-011 静态路由返回的栈对象上的裸名方法，调用方经路由取栈对象使用，不直接导入契约文件），入参为项目根目录：
  | 方法 | 返回 |
  | --- | --- |
  | `getName` | 包名；读不到返回空 |
  | `getVersion` | 版本号字符串；读不到返回空 |
  | `setVersion` | 把版本号写回包配置文件，保留文件原有格式；写入失败返回原因 |
  | `getLitenviDependency` | 本栈 litenvi 库的依赖名（JS / TS 为 `litenvi-node`，Swift 为 `litenvi-swift`） |
  | `getLintDependency` | 本栈 lint 库的依赖名（JS / TS 为 `eslint`，Swift 为 `swiftlint`） |
  | `getLintConfigFile` | 项目实际使用的 lint 配置文件的根目录相对路径；没有返回空 |
- **SPEC-02 JS / TS 的默认行为**：从项目根目录找 `package.json` 并解析。`getLintConfigFile` 依次查找 `eslint.config.mjs`、`eslint.config.js`、`eslint.config.cjs`，返回第一个存在的。
- **SPEC-03 Swift 的默认行为**：从项目根目录找 `Package.swift`，沿用现有 `swift-mode.mjs` 的清单扫描方式读取包名与 litenvi 声明；没有脚本表与 lint 配置文件，相关方法返回空。
- **SPEC-04 现有读取方改为调用 package-info**：`litenvi-policy.mjs`（是否引入 litenvi、是否就是 litenvi 库）、`build-dep-versions.mjs`、`deps-consistency.mjs`、`license-catalog.mjs` 读取依赖、版本、包名时统一调用，不再各自解析 `package.json`。JS 与 TS 项目的行为与现状一致。

### 异常流程

- **SPEC-05 包配置缺失或损坏**：所有读取方法按“未声明”处理并返回空，不抛错。原因由调用方按各自口径说明。
- **SPEC-06 写回失败**：`setVersion` 返回失败原因，调用方不得在失败后继续后续步骤。

### 界面设计

#### 界面展示

本单不涉及界面改动，不提供 ui-demo.html。

## 验收标准

- [ ] JS / TS 项目：六个方法返回值符合 SPEC-01 / SPEC-02
- [ ] lint 配置文件为 `eslint.config.js` 的项目，`getLintConfigFile` 返回该文件名
- [ ] SwiftPM 项目：`getName`、`getLitenviDependency`、`getLintDependency` 符合 SPEC-03，其余返回空
- [ ] `package.json` 缺失或内容不是合法 JSON 时各方法返回空且不抛错（SPEC-05）
- [ ] `setVersion` 写回后 `package.json` 仍是合法 JSON，缩进与键顺序不变
- [ ] 依赖、版本、包名的现有调用方用例全部通过（回归，SPEC-04）

## 边界与分工

- 依赖 [REQ-20261218-002](../REQ-20261218-002/README.md) 的栈目录骨架与启动门禁。
- **开发复工前提（REQ-20261218-011 修订，2026-12-18）**：本单在 [REQ-20261218-011](../REQ-20261218-011/README.md)（栈目录改为静态路由，取消动态加载）合回后进行——届时契约导出 i_ 前缀口径、静态路由装配与启动门禁必选方法表已就位，本单的 package-info 文件在路由文件登记（一行静态导入与一个 case / 栈文件类型）即纳入门禁与验收；此前不要为迁就旧加载器改回裸名。
- 发布流程（写回版本号、依赖检查、版本查重、打包）改用 package-info 由 [REQ-20261218-007](../REQ-20261218-007/README.md) 承担，本单不改发布流程。
- lint 指引通用化由 [REQ-20261218-008](../REQ-20261218-008/README.md) 承担，本单只提供 `getLintConfigFile`。
- 内置只支持 `package.json` 与 `Package.swift` 两种包配置文件；其他格式（Maven、Go 等）暂不支持。
