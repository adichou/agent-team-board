# 测试用例 — REQ-20261218-003 技术栈单文件接入：package-info 统一读写包配置（名称、版本、依赖、lint 配置文件）

## 用例统计

- **总数：本轮（run-20261218-093250-aa12，按 2026-12-18 人工作答退回分析的修订轮）登记红灯用例 0 条，按 `refine done --no-red-tests` 声明交人工核对。** 落点方案维持分析轮（run-20261218-033600-5d4e，人工作答 q1）定下的路线 B：本单不登记红灯用例，模块契约用例随首个消费方接线单（REQ-20261218-007 / REQ-20261218-008）登记并跑红跑绿，以消费方条目的用例作为本模块契约的真实验收。
- **开发轮（run-20261218-1216）未新增用例，登记数维持 0**：开发按路线 B 只做实现与调用方迁移，验证走 lint 静态扫描（0 错 0 警）与本单关联既有用例复跑（结果见「现有读取方改为调用 package-info」节）；本单没有登记任何新用例，故无新增登记与统计变化。契约用例仍按「未覆盖范围」设计随消费方条目落码。
- **不登记的原因（沿用分析轮第 1 轮的实测结论；2026-12-18 的 i_ 前缀决策不改变它）**：本单新行为全部在 `scripts/lib/stack-support/<lang>/package-info.mjs` 模块 API 上，没有 CLI / 页面可见入口；仓库入口核验规则（`atb/no-undeclared-entry-in-test`，经 `atb-eslint-plugin` 工厂默认启用）只认 bin / export / ui / config 四个分区——用例文件放 `scripts/tests/lib/` 直接报「不在测试分区」；export 分区不可用：契约文件不往 `package.json` 声明 exports（人工决策 q2：主分支现有 exports 段由「栈目录契约统一改 i_ 前缀」条目移除，本单不加）；bin 分区要求每例真实驱动 `atb` 命令而契约方法没有命令面，与断言无关的命令启动是测试写作参考文档明令禁止的凑检行为。分析轮第 1 轮已实写 11 例直接 import 的契约用例验证过这条路径：ESLint 报「测试文件不在测试分区」错误 1 条 + `atb/no-unmocked-litenvi-in-test`（t_mock 缺 t_unmock 清理）错误 11 条，无法满足 lint 0 错误门槛，样例文件已删除、设计保留在下文「未覆盖范围」供消费方条目落码。i_ 前缀决策消除的是**生产侧**导出面报错（工作区实测 39 条 no-wrong-access-level / no-unused-exports，人工 q1 作答确认随改名与调用方迁移消除），不改变测试侧的分区可行性。
- **本轮文档修订（方法名改 i_ 前缀、调用方式改经加载器）不新增行为，无新红灯面**：改名是导出命名口径变化，调用方式是取用路径变化（直连 import → 经加载器栈对象），README 规格本身约定 JS 与 TS 项目行为与现状一致；红灯用例的落点（消费方条目）与设计（下文 SC-01～11，已按 i_ 名与加载器口径更新）随之修订，不需在本单补登记。
- **既有用例影响（现有读取方迁移的回归核查）：无受影响用例。** 核查依据：迁移只把 `litenvi-policy.mjs` 与 `deps-consistency.mjs` 对根 `package.json` 的直读改为经 package-info 使用栈能力，JS / TS 行为与现状一致（README「现有读取方改为调用 package-info」规格）；调用 `litenvi-policy` 判定的既有用例（`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 等）断言的是提示词文字与判定结果，不是读取方式，迁移前后断言不变；`deps-consistency` 的既有用例断言锁文件与 `node_modules` 一致性结果，该部分读取明确保留本地，不受影响；REQ-20261218-002 的加载器既有用例（`scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs`）校验的是加载校验行为本身，其必选方法表按 i_ 前缀的适配由「栈目录契约统一改 i_ 前缀」条目承担，本单不触碰加载器。发布流程读 main 清单的路径归 REQ-20261218-007，本单不触碰。

## 具体用例

> 说明：README 规格清单按分析轮人工作答（q1 路线 B）不设唯一编号，本节按规格名称分组；各规格本轮均无登记用例，设计好的契约用例见「未覆盖范围」，随消费方条目登记。

### 文件与方法（package-info 模块契约）

无本轮登记用例。契约用例设计见「未覆盖范围」第 1～7 项（SC-01～07，含 i_version 与七个 i_ 方法的契约值），随 REQ-20261218-007 / REQ-20261218-008 登记。

### 导出与调用方式（i_ 前缀统一口径）

无本轮登记用例。导出名与取用路径的验证面并入「未覆盖范围」各例的装配口径（经加载器取得栈对象、不直接 import 契约文件）；加载器必选方法表按 i_ 前缀校验的守护属「栈目录契约统一改 i_ 前缀」条目范围，不在本单登记。

### JS / TS 的默认行为

无本轮登记用例。js / ts 同契约与 Swift 约束记法的验证面在「未覆盖范围」第 2、3、8、11 项，随消费方条目登记。

### Swift 的默认行为

无本轮登记用例。Swift 读取、常量与不支持写回的验证面在「未覆盖范围」第 8～10 项，随消费方条目登记。

### 现有读取方改为调用 package-info

无本轮登记用例：迁移后行为与现状一致（规格本身如此约定），属回归守护——现有调用方用例（技术栈标注、提示词装配、依赖一致性、生效模式）在开发复工阶段随本单关联范围复跑；影响核查见「用例统计」。**复工回归结果（run-20261218-1216，2026-12-18）**：迁移完成后复跑本单关联既有用例全部通过——`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`（技术栈标注）、`scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`（语言路由与启动门禁，含 SC-02-04 损坏清单短路口径）、`scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs`（依赖一致性）、`scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`（栈目录文档命令）、`scripts/tests/ui/setting/litenvi-mode-{settings,requirement,prompt}-req-20261214-004.test.mjs`（生效模式与代办判定）与 `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`，合计 54 例 0 失败；损坏清单 + Swift 声明并存的判定口径保持不变（损坏的 Node 清单短路整个引入判定，见 design 实施记录）。

### 包配置缺失或损坏

无本轮登记用例。清单缺失 / 损坏时读取方法返回空、栈常量不变的验证面在「未覆盖范围」第 4、5、10 项，随消费方条目登记。

### 写回失败

无本轮登记用例。写回保格式（SC-06）与写故障反馈（SC-07）已设计（见「未覆盖范围」第 6、7 项），随消费方条目登记。

## 未覆盖范围

以下用例已完成设计（输入与预期已定稿），按分析轮人工作答（q1 路线 B）不在本单登记，随首个消费方接线单（REQ-20261218-007 / REQ-20261218-008）落码并跑红跑绿。方法名按 2026-12-18 人工作答（i_ 前缀统一口径）书写；断言经加载器取得的栈对象裸名方法（`getName` 等）观察，不直接 import 契约文件取用 i_ 导出：

1. **SC-01 JS 读取包名、版本与栈常量**：内存卷播种 `package.json`（demo-app / 1.2.3）与 `eslint.config.mjs`。预期接口版本导出 `i_version === 1`；`getName` = demo-app；`getVersion` = 1.2.3；`getLitenviDependency` = litenvi-node；`getLintDependency` = eslint；`getLintConfigFile` = eslint.config.mjs。
2. **SC-02 lint 配置文件优先级**：三种配置并存取 `eslint.config.mjs`；只有 js + cjs 取 `eslint.config.js`；只有 cjs 取 `eslint.config.cjs`；一个没有返回空。
3. **SC-03 getDependencies 受控四分组**：四分组各带依赖的清单，预期按 dependencies → devDependencies → optionalDependencies → peerDependencies 顺序、组内按声明顺序返回 `[{ name, spec, group }]`，`spec` 取清单原值（含 `^` 范围形态）。
4. **SC-04 清单缺失**：无 `package.json` 的项目根：读清单方法返回空（getDependencies 空数组），`getLitenviDependency` / `getLintDependency` 仍返回 litenvi-node / eslint，不抛错。
5. **SC-05 清单损坏**：`package.json` 为非法 JSON：同 SC-04 口径（读方法空、常量不变、不抛错）。
6. **SC-06 setVersion 保格式**：两空格缩进、固定键顺序、尾随换行的清单上 `setVersion(root, '2.0.0')`：返回 `{ ok: true }`；重读文件原文恰为「仅 version 值替换」的文本（逐字比对）。
7. **SC-07 setVersion 失败反馈**：lite-fs 对清单路径注入 EACCES 写故障（`fs.t_inject`，finally 取消注入）：返回 `{ ok: false }` 且 reason 非空字符串；原文件内容不变。
8. **SC-08 Swift 读取**：真实形状清单（噪声在前、注释里埋 ghost-dep 陷阱、from / 范围 / exact / path 四种声明）：`getName` = demo-kit；`getVersion` = 空；`getDependencies` 按声明顺序返回四条（`from 1.0.0` / `1.2.0..<2.0.0` / `3.1.4` / path 记空 spec，group 统一 dependencies）；ghost-dep 不出现；`getLitenviDependency` = litenvi-swift、`getLintDependency` = swiftlint、`getLintConfigFile` = 空。
9. **SC-09 Swift setVersion 不支持写回**：返回恰为 `{ ok: false, reason: 'SwiftPM 清单不支持写回' }`；`Package.swift` 原文逐字不变。
10. **SC-10 Swift 清单缺失 / 括号不配对**：两种根上 `getName` 空、`getDependencies` 空数组，栈常量仍为 litenvi-swift / swiftlint，不抛错。
11. **SC-11 ts 目录同契约**：同一项目根上 ts 与 js 模块（两目录各自的 i_ 导出，导出名一致）的 `getName` / `getVersion` / `getDependencies` / `getLintConfigFile` 同值，接口版本同为 1，栈常量同为 litenvi-node / eslint。

共通装配口径（供消费方条目落码时沿用；栈对象形态已由 REQ-20261218-011 定稿）：lite-fs 内存卷（`t_mock({ exclude: [仓库根, litenvi 库目录] })`，每个用例的生命周期内配对 `t_unmock` 清理——`atb/no-unmocked-litenvi-in-test` 强制）播种项目根；栈能力经 `lang-router.mjs` 的静态路由取得——`i_stackOf(language)` 返回按栈文件类型分组的栈对象（`['package-info']` 组含 version 与裸名方法 `getName` / `getVersion` / `getDependencies` / `setVersion` / `getLitenviDependency` / `getLintDependency` / `getLintConfigFile`，js / ts 另含包内协作 `hasManifest`），统一原则：调用方与用例经路由返回的栈对象使用裸名方法，不直接 import 契约文件取用 i_ 导出（静态路由下测试也不得访问生产侧 i_ 导出，`atb/no-out-of-level-access` 强制），断言只走栈对象或 CLI 可观测入口。这些用例落码的分区与入口随消费方条目的真实入口定，不在本单硬凑。
