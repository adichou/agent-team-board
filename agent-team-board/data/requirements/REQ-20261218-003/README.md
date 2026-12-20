# REQ-20261218-003 技术栈单文件接入：package-info 统一读写包配置（名称、版本、依赖、lint 配置文件）

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:26.252Z

## 背景

每个项目都有一个“包配置文件”（JS / TS 是 `package.json`，Swift 是 `Package.swift`），里面写着包名、版本、依赖和脚本。ATB 有多处要读它：判断项目引入了哪些依赖、发布时写回版本号、检查依赖是否已发布等。

这些读取现在散在各模块里，而且写死 `package.json`。SwiftPM 和 Java 项目因此读不到任何信息。

本单在每个栈目录提供 `package-info.mjs`，把“包配置文件在哪、怎么读”收成一处。

## 痛点

1. 读依赖、版本、包名的代码分散在 `litenvi-policy.mjs`、`deps-consistency.mjs` 等模块，各写一套。
2. 非 `package.json` 项目读不到包配置，相关功能静默跳过。
3. lint 配置文件的位置没有统一来源，后端通用化 lint 指引（REQ-20261218-008）需要它。

## 规格

### 正常流程

- **文件与方法（package-info 模块契约）**：`stack-support/<lang>/package-info.mjs` 导出 `i_version`（为 `1`，与 REQ-20261218-002 的接口版本口径一致）与下列七个方法，入参为项目根目录；文件读写经 `litenvi-node/lite-fs.mjs` 门面（与现有 lib 模块同一环境边界，测试用内存卷播种）。模块导出统一加 i_ 前缀（人工决策 2026-12-18，REQ-20261218-011 起口径落地），下表方法名为经 REQ-20261218-011 静态路由返回的栈对象上的裸名方法，调用方经路由取栈对象使用，不直接导入契约文件：
  | 方法 | 返回 |
  | --- | --- |
  | `i_getName` | 包名；清单读不到或损坏返回空字符串 |
  | `i_getVersion` | 版本号字符串；读不到或损坏返回空字符串 |
  | `i_getDependencies` | 依赖声明清单 `[{ name, spec, group }]`；JS / TS 遍历受控四分组（dependencies → devDependencies → optionalDependencies → peerDependencies，组内按声明顺序），`spec` 取清单原值；Swift 读 `Package.swift` 的 `.package` 声明，`group` 统一为 `dependencies`；清单读不到或损坏返回空数组（分析轮人工作答 q1 新增方法） |
  | `i_setVersion` | 把版本号写回包配置文件，保留文件原有格式；成功返回 `{ ok: true }`，写入失败返回 `{ ok: false, reason: 原因 }` |
  | `i_getLitenviDependency` | 本栈 litenvi 库的依赖名（JS / TS 为 `litenvi-node`，Swift 为 `litenvi-swift`）——栈常量，不读清单（分析轮 q2 作答） |
  | `i_getLintDependency` | 本栈 lint 库的依赖名（JS / TS 为 `eslint`，Swift 为 `swiftlint`）——栈常量，不读清单（分析轮 q2 作答） |
  | `i_getLintConfigFile` | 项目实际使用的 lint 配置文件的根目录相对路径；没有返回空字符串 |
- **导出与调用方式（i_ 前缀统一口径，人工决策 2026-12-18）**：栈目录契约文件的模块导出名一律加 i_ 前缀（含接口版本导出 `i_version`），不往 `package.json` 声明 exports、不改 lint 规则、不加任何豁免——这是整个技术栈接入系列的统一口径，不把包内部的栈契约文件对外公开成入口面。栈能力由调用方与用例**经 lang-router 静态路由**使用（REQ-20261218-011，动态加载已取消）：路由返回的栈对象上方法名保留裸名（`getName` 等），调用方与用例不直接 import 契约文件取用 i_ 导出。启动门禁按静态路由表核对每个栈文件组的 version 与必选方法（REQ-20261218-011 已按 i_ 前缀口径就位）；本单把 package-info 接入路由文件（一行静态导入与一个 case / 栈文件类型）并按同一机制在必选方法表补 package-info 一项。
- **JS / TS 的默认行为**：js 与 ts 目录各自提供 `package-info.mjs`，两者同契约（同一份 `package.json` 事实源，ts 逐个具名再导出 js 实现的同一批 i_ 导出，两目录导出名一致）。从项目根目录找 `package.json` 并解析。`i_getLintConfigFile` 依次查找 `eslint.config.mjs`、`eslint.config.js`、`eslint.config.cjs`，返回第一个存在的。Swift 的依赖约束 `spec` 按声明形态记录：`from: "X"` 记 `from X`、`"X"..<"Y"` 范围记 `X..<Y`、`exact: "X"` 记 `X`、`.package(path:)` 本地依赖 `spec` 记空字符串；依赖名取 url 的末段（去掉 `.git` 后缀）或 path 声明的目录名；只认 `.package` 声明实参范围内的名字，注释里的同名文本不参与（沿用原 `swift-mode.mjs`、REQ-20261218-005 起在 swift 栈目录 `lintest-info.mjs` 的剥注释口径）。
- **Swift 的默认行为**：从项目根目录找 `Package.swift`，沿用原 `swift-mode.mjs`（REQ-20261218-005 起在 swift 栈目录 `lintest-info.mjs`）的清单扫描方式读取包名与 `.package` 依赖声明；SwiftPM 清单没有版本字段，`i_getVersion` 恒返回空；没有脚本表与 lint 配置文件，相关方法返回空；`i_setVersion` 明确返回 `{ ok: false, reason: 'SwiftPM 清单不支持写回' }`，不实现任何版本来源（Package.swift 是 Swift 源码文件，现有扫描没有写回能力，保格式写回无可靠方案——分析轮 q2 作答）。
- **现有读取方改为调用 package-info（按分析轮 q1 作答修订口径；调用方式按 2026-12-18 人工决策）**：只迁移「项目根清单读取」——`litenvi-policy.mjs`（是否引入 litenvi、是否就是 litenvi 库）与 `deps-consistency.mjs` 的根 `package.json` 存在性判断改经 package-info 使用栈能力，调用统一走「导出与调用方式」口径（经 lang-router 静态路由取得栈对象，不直接 import 契约文件），JS 与 TS 项目行为与现状一致；`deps-consistency.mjs` 的 `package-lock.json` 与 `node_modules` 已装包清单读取保留在本地，不经 package-info。TypeScript 依赖识别的根清单读取已随 REQ-20261218-011 移入 lang-router 的语言识别内部（识别规则不变），不在本单重复迁移。更正原清单两处事实错误：`build-dep-versions.mjs` 是纯函数（清单由调用方传入，发布流程读 main 清单归 REQ-20261218-007），`license-catalog.mjs` 是静态许可目录（不读包清单）——两者不在本单迁移范围。

### 异常流程

- **包配置缺失或损坏**：「缺失或损坏按未声明返回空」只适用于真正读清单的方法（`i_getName` / `i_getVersion` / `i_getDependencies` / `i_getLintConfigFile`），读取与解析失败不抛错、返回空；`i_getLitenviDependency` / `i_getLintDependency` 是栈常量，不因清单缺失或损坏返回空（分析轮 q2 作答——litenvi-policy 的指引文字依赖这些固定名）。
- **写回失败**：`i_setVersion` 失败返回 `{ ok: false, reason: 原因 }`，原文件内容保持不变（不落半截状态）；清单没有 version 字段视为无法定点写回，同样按失败返回原因，不重构整个文件；调用方不得在失败后继续后续步骤。

### 界面设计

#### 界面展示

本单不涉及界面改动，不提供 ui-demo.html。

## 验收标准

- [ ] JS / TS 项目：`i_version` 与七个 i_ 方法的返回值符合「文件与方法」「JS / TS 的默认行为」两条规格
- [ ] lint 配置文件为 `eslint.config.js` 的项目，`i_getLintConfigFile` 返回该文件名；三种配置并存取 `eslint.config.mjs`
- [ ] SwiftPM 项目：`i_getName`、`i_getDependencies`、`i_getLitenviDependency`、`i_getLintDependency` 符合「Swift 的默认行为」规格，`i_getVersion`、`i_getLintConfigFile` 返回空，`i_setVersion` 返回不支持写回
- [ ] `package.json` / `Package.swift` 缺失或损坏时读清单方法返回空、栈常量方法返回固定名、不抛错（「包配置缺失或损坏」规格）
- [ ] `i_setVersion` 写回后 `package.json` 仍是合法 JSON，缩进与键顺序不变；写回失败时原文件不动（「写回失败」规格）
- [ ] 依赖、版本、包名的现有调用方用例全部通过（回归，「现有读取方改为调用 package-info」规格）
- [ ] 三个契约文件的模块导出名全部为 i_ 前缀（含 `i_version`），调用方与用例没有直接 import 契约文件取用 i_ 导出的写法（「导出与调用方式」规格；实际改名随开发复工实施）

## 边界与分工

- 依赖 [REQ-20261218-002](../REQ-20261218-002/README.md) 的栈目录骨架与启动门禁。
- **开发复工前提（REQ-20261218-011 修订，2026-12-18）**：本单在 [REQ-20261218-011](../REQ-20261218-011/README.md)（栈目录改为静态路由，取消动态加载）合回后进行——届时契约导出 i_ 前缀口径、静态路由装配与启动门禁必选方法表已就位，本单的 package-info 文件在路由文件登记（一行静态导入与一个 case / 栈文件类型）即纳入门禁与验收；此前不要为迁就旧加载器改回裸名。REQ-20261218-011 已合回主分支（2026-12-18），本单按该口径复工。
- 发布流程（写回版本号、依赖检查、版本查重、打包）改用 package-info 由 [REQ-20261218-007](../REQ-20261218-007/README.md) 承担，本单不改发布流程。
- lint 指引通用化由 [REQ-20261218-008](../REQ-20261218-008/README.md) 承担，本单只提供 `i_getLintConfigFile`。
- 内置只支持 `package.json` 与 `Package.swift` 两种包配置文件；其他格式（Maven、Go 等）暂不支持。
