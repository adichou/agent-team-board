# 设计 — REQ-20261218-003 技术栈单文件接入：package-info 统一读写包配置（名称、版本、依赖、lint 配置文件）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

ATB 读包配置（包名、版本、依赖）的代码散在多个模块且写死 `package.json`，SwiftPM 项目读不到任何信息。本单在每个栈目录（`scripts/lib/stack-support/<lang>/`，骨架见 REQ-20261218-002）提供 `package-info.mjs` 统一读写。

分析与决策经过：

- 分析轮（run-20261218-033600-5d4e，人工作答续跑第 2 轮）已按作答修订：新增 `getDependencies` 依赖声明读取方法；`getLitenviDependency` / `getLintDependency` 定性为栈常量（不读清单）；Swift `setVersion` 明确不支持写回；迁移范围收窄为「项目根清单读取」；红灯用例落点定为路线 B——本单不登记红灯用例，契约用例随消费方条目（REQ-20261218-007 / 008）登记。
- 开发轮实现后因「栈契约裸名导出与 lint 入口面规则的声明面口径」停车待人工决策；人工作答（hold-answers.md，2026-12-18，q1 / q2 / q3）定下整个技术栈接入系列的统一口径：**栈目录契约文件的模块导出名一律加 i_ 前缀（含接口版本导出 `i_version`），不往 `package.json` 声明 exports、不改 lint 规则、不加豁免；调用方与用例经加载器返回的栈对象使用栈能力（栈对象上方法名保留裸名），不直接导入契约文件取用 i_ 导出**。
- 本单已按该决策退回分析（run-20261218-093250-aa12）：本轮只同步修订 README、design、test-cases 里的方法名与调用方式；模块实现已在工作区（js 146 行 / swift 231 行 / ts 15 行再导出，含 litenvi-policy 与 deps-consistency 的调用方迁移），但仍按旧的裸名直连写法，复工时按新口径改名并重做迁移。

## 方案

**接口（README「文件与方法」「导出与调用方式」规格为准）**：每个栈目录导出 `i_version: 1` 与七个 i_ 前缀方法：`i_getName`、`i_getVersion`、`i_getDependencies`、`i_setVersion`、`i_getLitenviDependency`、`i_getLintDependency`、`i_getLintConfigFile`。JS / TS 同契约（ts 逐个具名再导出 js 实现，两目录导出名一致），实现要点：

- 清单读取用 `litenvi-node/lite-fs.mjs`（与 litenvi-policy 等现有模块同一门面；测试经内存卷播种，不穿透磁盘）。
- `i_getName` / `i_getVersion` / `i_getDependencies`：读根目录 `package.json` 并 `JSON.parse`；失败（缺失、权限、非法 JSON）一律按未声明返回空，不抛错。`i_getDependencies` 按受控四分组顺序（沿用 `build-dep-versions.mjs` 的 `DEP_GROUPS` 口径）遍历拼 `[{ name, spec, group }]`。
- `i_setVersion`：对清单原文做「version 值定点替换」（正则定位 `"version"` 键的字符串值，其余字节不动），不做「解析 → 重排 → 序列化」——只有这样才能保证缩进与键顺序逐字不变；写入失败（含注入的文件故障）捕获后返回 `{ ok: false, reason }`，原文件不动；清单没有 version 字段按失败处理。
- `i_getLintConfigFile`：按 `eslint.config.mjs` → `eslint.config.js` → `eslint.config.cjs` 顺序探测，返回第一个存在的根目录相对路径。
- Swift 实现：复用 `swift-mode.mjs` 的剥注释扫描思路（不 import 它的内部函数，把单趟扫描复制最小口径并在注释标注来源）；`i_getName` 取 `Package( name: "..." )`；`i_getDependencies` 逐个 `.package` 声明提取名字与约束（url 末段去 `.git`、path 取目录名；`from` / 范围 / `exact` / `path` 四种形态的 `spec` 记法见 README 规格）；`i_setVersion` 恒返回 `{ ok: false, reason: 'SwiftPM 清单不支持写回' }`。
- 现场已实现的 `i_hasManifest`（包内协作：项目根是否存在 `package.json`）是 i_ 前缀的内部协作者导出，命名合规；它不是七个契约方法之一。deps-consistency 对它的取用方式随「经加载器」口径在复工时调整（栈对象是否暴露等价能力由统一改名条目定稿，待确认）。

**调用方迁移（「现有读取方改为调用 package-info」规格）**：调用方式统一为**经加载器**——`litenvi-policy.mjs`（`f_manifestDeclaresTypeScript` / `f_litenviEnabledFromManifest` / `f_detectStacks` 的根清单读取）与 `deps-consistency.mjs` 的根清单存在性判断，都经加载器取得的栈对象调用裸名方法，不直接 import 契约文件取用 i_ 导出（人工决策 q3①）。锁文件与 `node_modules` 读取不动。加载器栈对象的具体形态（如何按语言取到 package-info 的方法）由「栈目录契约统一改 i_ 前缀」条目定稿，复工实现以该单合回后的加载器 API 为准（当前加载器只返回 `{ stackDir, languages }`，栈对象形态待确认）。现场按旧口径直连的迁移代码（`import { getDependencies ... } from './stack-support/js/package-info.mjs'` 与 `import { i_hasManifest } ...`）复工时按本口径重做。

**开源选型（REQ-20260909-015）**：本单为仓库内自研收口，无新增第三方依赖，不创建 licenses.md。

## 风险与边界

- **红灯用例落点维持路线 B（分析轮 q1 人工作答定案，2026-12-18 决策不改变它）**：本单不登记红灯用例，`refine done` 以 `--no-red-tests` 声明交人工核对；模块契约用例（设计见条目 test-cases.md「未覆盖范围」11 例）随首个消费方接线单（REQ-20261218-007 / REQ-20261218-008）登记并跑红跑绿。i_ 前缀决策消除的是生产侧导出面报错（实测 39 条 no-wrong-access-level / no-unused-exports，人工 q1 作答确认随改名与迁移消除），不改变测试侧的分区可行性：契约文件不入 exports（q2 作答）→ export 分区不可用；`scripts/tests/lib/` 不是测试分区（入口核验规则只认 bin / export / ui / config，第一轮实测报「不在测试分区」）；bin 分区需要对每例驱动 atb 命令而契约方法没有命令面，与断言无关的命令启动属凑检。README 规格清单按分析轮作答不设唯一编号（规避映射核验强制 code-ref 引用），人工已接受此路线对「规格唯一编号」合同的偏离。
- **开发复工条件（人工决策 q3③）**：「栈目录契约统一改 i_ 前缀」条目（人工登记，单号待确认）合回主分支后再实施——届时加载器才按 i_ 前缀的必选方法表校验、本单关联用例才能跑绿；在此之前不要为迁就旧加载器改回裸名。
- `ts/package-info.mjs` 若直接 re-export `js/package-info.mjs`，契约测试仍应分别覆盖两目录（防止后续只改一份）。
- Swift 约束形态按本单 README「JS / TS 的默认行为」规格的记法约定执行；真实清单中 `branch` / `revision` 形态本期按「记原文」处理，不单独定记法（未覆盖，后续按需补）。

## 复工实施记录（run-20261218-1216，2026-12-18）

复工前提已满足：REQ-20261218-011（栈目录改为静态路由）已合回主分支 fix-timer。本节记录本轮实施的定案与现场，取代上文「方案」「风险与边界」中标注「待确认」的旧口径：

1. **同步合并**：领取复工时系统把 fix-timer 同步进条目工作区，两处内容冲突由本单解决并暂存——条目 README 取本单修订版规格（七个 i_ 方法）并把「导出与调用方式」「复工前提」表述同步到静态路由口径；`litenvi-policy.mjs` 以 011 后的结构为基重落调用方迁移。
2. **契约导出改 i_ 前缀**：js / ts / swift 三份 `package-info.mjs` 的模块导出全部改为 i_ 前缀（`i_version` + 七个 i_ 方法；js / ts 另含包内协作者 `i_hasManifest`），实现逻辑与上一轮现场一致、行为不变；ts 仍逐个具名再导出 js 实现，两目录导出名一致。
3. **路由接入（定案：栈对象暴露裸名 hasManifest）**：`lang-router.mjs` 静态导入三份契约文件，`i_stackOf` 各 case 增 `'package-info'` 组（version + 裸名契约方法）；js / ts 组另含 `hasManifest`（deps-consistency 的根清单存在性经此取用，不直接 import 契约文件——上文「栈对象是否暴露等价能力待统一改名条目定稿」在此定案）。原 `swift-mode.mjs` 已被 REQ-20261218-005 搬入 swift 栈目录 `lintest-info.mjs`，swift 实现的来源注释同步改指新位置。
4. **启动门禁**：`atb.mjs` 必选方法表按同一机制补 `'package-info'` 一项——002 SPEC-05 已确认的六个方法 + `getDependencies`（003 分析轮人工作答 q1 纳入契约，002 确认表成文在前），即当前契约七方法全量必选。
5. **调用方迁移**：`litenvi-policy.mjs`（`f_litenviEnabledFromManifest` 经 `i_stackOf('js' / 'swift')` 取 package-info 栈对象读包名与依赖；`fs` 直读移除）与 `deps-consistency.mjs`（根清单存在性经 `i_stackOf('js')['package-info'].hasManifest`）都不再 import 契约文件；TypeScript 依赖识别的根清单读取已随 011 移入 lang-router 语言识别内部（`f_manifestDeclaresTypeScript`，识别规则不变），按 README 修订口径不在本单重复迁移。
6. **现状口径保持（关联确认用例 SC-02-04）**：损坏 / 不可读的 `package.json` 短路整个 litenvi 引入判定（不再看 Swift 声明）——REQ-20261218-002 的确认用例锁定该行为，迁移保持断言不变。package-info 对损坏按未声明返回空，代码以「清单存在但包名与依赖皆空」为该口径的可观察形态；边界：合法但既无包名也无依赖声明的退化清单（npm 包要求 name，无既有用例覆盖）同样按未引入处理，与损坏同口径。
7. **用例落点维持路线 B**：开发轮未新增用例（无新增登记与统计变化）；验证 = `npm run lint` 0 错 0 警 + 本单关联既有用例复跑 54 例 0 失败（清单见 test-cases.md「现有读取方改为调用 package-info」节）；契约用例设计留「未覆盖范围」随消费方条目（REQ-20261218-007 / 008）落码。
8. **开源选型**：无新增第三方依赖，不创建 licenses.md（沿用上文口径）。
