# 测试用例 — REQ-20261221-005 公共接口清单与一致性规则：新建 arch 目录，用 lint 保证清单、路由导出、栈对象三者一致

> v2 分析轮（run-20261221-213710-9425）：本单全部红灯用例在此登记，实现合入前应失败（断言红灯）、合入后转绿。护栏用例写在测试文件里但不登记红灯。

> 修订记录（run-20261221-223108-1abd，开发轮 run-20261221-1323 交回分析后）：SC-02 预期 1 原用 `Array.isArray` 判断清单 `methods[语言]`，要求值为数组，与同用例预期 2、SC-03 及 README SPEC-01 的「方法名 → 布尔」对象口径互斥，任何清单都无法同时满足（开发轮实测：对象口径清单下仅预期 1 落红，SC-01 / SC-03 全绿）。按已确认的对象口径把预期 1 修订为「该语言键存在」判断（`methods?.[语言] !== undefined`），其余断言与 SC-01 / SC-03 不变，引用块 path / method 未变（仍为原登记）。修订后实测：按对象口径清单草稿 SC-01 ～ SC-03 全绿；移走清单后三例全红（红灯语义不变：`arch/` 清单缺失时断言失败）。红灯登记清单（19 条）与规格映射不变。

## 用例统计

总数：登记红灯 19 条（SC-01 ～ SC-11、SC-13 ～ SC-20），另有护栏与未覆盖登记（见下）。文件与方法：

| 文件（分区） | 用例 | 状态 |
| --- | --- | --- |
| `scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs`（bin/commands） | SC-01 ～ SC-10 + 护栏「完好仓库零漂移」 | SC-01 ～ SC-10 红灯；护栏不登记 |
| `scripts/tests/bin/commands/stack-gate-retire-req-20261221-005.test.mjs`（bin/commands） | SC-11 | 红灯 |
| `scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs`（bin/commands） | SC-13、SC-16 ～ SC-20 | 红灯 |
| `scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs`（bin/commands，既有文件修订） | SC-14 ～ SC-15（修订 `testGuideDescribesStackDirStructure` / `testGuideMandatoryRules`） | 修订后为本单红灯，随本单合回转绿 |

规格维度与用例编号：SPEC-01 → SC-01 ～ SC-03；SPEC-02 → SC-04 ～ SC-08；SPEC-03 → SC-09 ～ SC-11（UC-1 未覆盖）；SPEC-04 → SC-13 ～ SC-15；SPEC-05 → SC-16 ～ SC-17；SPEC-06 → SC-18 ～ SC-20。

分区与入口记录（按 Node 测试入口与分区约定）：三个新文件都在 bin 分区——`arch-api-manifest` 与 `stack-support-guide-arch` 沿 `stack-support-doc-req-20261216-002` 先例，经模拟 npm pack（`scripts/tests/lib/npm-atb-snapshot.mjs` → litenvi 内置 npm）取得 bin 入口证据，清单 / 指南 / AGENTS 原文经 lite-fs 门面读仓库工作区（仓库根在 exclude 清单，透传真实盘）；lint 探针经 ESLint 官方入口（`new ESLint({ cwd: 仓库根 })` + `lintText`）按本仓真实配置检查，lint 结果来自真实检查。`stack-gate-retire` 读取 `scripts/atb.mjs` 仓库工作区原文（bin 分区的既定先例同 `stack-support-dist`：经模拟 npm pack 装配 lite 门面后读取仓库原文断言）。「命令照常可用」的行为不变面由既有 `code-parser-req-20261218-004` SC-01（经 mock-agent 驱动真实 atb CLI，loop prompt 退出码 0）护栏承接，本单不重复建用例。不涉及 UI 分区（本单无界面）。

用例影响（规格影响既有用例的反查清单，按 v2 约定先列明再直接修订）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261218-010 SC-02 指南按新结构先讲栈目录要新增哪些文件 | `scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` → `testGuideDescribesStackDirStructure` | SPEC-04（新增步骤删门禁两步、改「在 arch/ 清单里登记」） | 预期 3 原断言指南出现 `f_STACK_ROUTE_LANGUAGES`，SPEC-04 合入后指南不再有该清单，断言必翻红 | 修订：该断言改为断言「`arch/`」与「清单里登记」可检索；其余断言（静态导入 / 一个 case / i_ 前缀 / 裸名 / 新增哪些文件 / 历史参考）不受 SPEC-04 影响、保留 | `node --test scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` |
| REQ-20261218-010 SC-03 指南写明栈文件契约必读规则 | 同上 → `testGuideMandatoryRules` | SPEC-04（门禁描述改「由 lint 在开发期检查」） | 预期 ② 原断言指南出现「启动门禁」「静态核对」，SPEC-04 合入后指南不再这样描述 | 修订：预期 ② 改为断言「由 lint 在开发期检查」与「arch/」可检索；预期 ①③④⑤ 不受影响、保留 | 同上 |
| REQ-20261218-004 SC-01 三栈 code-parser 经静态路由通过启动门禁 | `scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs` → `testCodeParserStackFilesRegistered` | SPEC-03（门禁删除） | 断言为「loop prompt 退出码 0 且不含『内置栈目录不合规』」——删门禁后两断言仍成立（输出天然不含该报错） | 不修订（核查依据：断言只认通过路径与报错缺席，删除门禁不改变两者；用例名与注释里的门禁措辞由开发实施时顺手刷新，不影响行为） | `node --test scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs` |
| api-docs / skill-reorg 两处「启动门禁」字样 | `api-docs-req-20261201-006.test.mjs`、`skill-reorg-req-20261211-010.test.mjs` | 无 | 均为注释措辞（发布门禁 / 技能核对语境），与栈启动门禁无关，断言不涉及门禁符号 | 不修订（核查依据：逐条核对断言，不含 `f_ensureStackSupport` 等符号，也不读 `scripts/atb.mjs` 门禁段落） | 不适用 |
| SC-PACK-01 打包 skills 文档全文无单号 | `scripts/tests/config/package.test.mjs` → `test_打包skills文档全文无单号且扫描覆盖发布清单` | SPEC-04 / SPEC-06（指南与两份技能新增文字） | 新增文字若带完整条目编号会在该既有门禁翻红 | 不修订；约束传导给实施：指南与两份 SKILL.md 的新增文字不写完整条目编号，单号只留在本仓条目文档 | 由 npm test 前置 lint 与该守护用例承接 |

### 未覆盖范围

- UC-1 「内置栈目录被改坏时命令仍能正常启动」的行为断言（SPEC-03）：静态路由下命令入口执行的是真实仓库源码，测试不得改坏真实栈文件；模拟安装副本经内置 npm 链接回真实仓库，无法隔离改写（REQ-20261218-004 / REQ-20261218-011 对门禁失败路径的既有豁免口径）。删门禁由 SC-11 的符号零出现覆盖（调用点以引用符号的形式存在，符号零出现即三处调用点一并删除）；「命令照常可用」的行为不变面由 code-parser-req-20261218-004 SC-01（loop prompt 退出码 0）护栏承接；改坏栈目录的人工核验按 README SPEC-03 验收标准手工做一次。本项不需新增规格或另立单（结论：不处理——不可自动注入属既有豁免口径，覆盖与承接见上，人工按验收标准手工核验一次即可）。
- 「人为改坏真实仓库的清单文件 / 契约文件再跑 npm run lint」的验收操作不可自动化（测试不得写真实仓库源码），清单侧的多写 / 漏写由代码侧差集探针镜像覆盖（SC-05 ～ SC-08 与清单侧改动走同一套比对），人工验收时按 README 验收标准手工做一次。
- `arch/` 的 npm 分发不在规格内（见 README「明确不做」），包快照用例不对其断言。

## 场景登记

- SCEN-1 清单与代码一致时 lint 零诊断、开发流程无感（对应：SPEC-02 SC-04）
- SCEN-2 有人多导出 / 多装配一个接口，lint 报 error 并点名差异项（对应：SPEC-02 SC-05）
- SCEN-3 有人漏导出 / 漏装配必选方法，lint 报 error 并点名缺失项（对应：SPEC-02 SC-06）
- SCEN-4 栈文件版本号被改坏，lint 报错（原门禁检查迁入）（对应：SPEC-03 SC-09）
- SCEN-5 两个语言声明同一扩展名，lint 报冲突（原门禁检查迁入）（对应：SPEC-03 SC-10）
- SCEN-6 用户把本地安装的 ATB 栈目录改坏，命令照常启动、不再被入口拦截（处置：UC-1）
- SCEN-7 新语言接入者读指南，按「加栈文件 + 路由登记 + arch 清单登记」操作，不再找门禁两张表（对应：SPEC-04 SC-13）
- SCEN-8 后续条目想新增公共接口，四份文档都写明必须先在分析阶段提出（对应：SPEC-06 SC-18）

## 具体用例

### SPEC-01 公共接口清单文件（arch/stack-public-api.json）

> 规格原文：新建 `arch/` 目录，作为架构控制配置的目录：目录下都是 JSON 纯数据文件，每个文件定义一类架构控制点，不含任何代码和依赖。公共接口清单是其中一份文件，文件名定为 `stack-public-api.json`（即 `arch/stack-public-api.json`），逐项列出：门面 `lang-router.mjs` 的全部导出函数名（顶层 `exports` 字符串数组）；每种语言下每个分组的分组名与全部方法名（顶层 `groups` 对象，键为分组名即栈文件类型名，每组 `methods` 按语言、再按「方法名 → 布尔」列出，方法名是栈对象上的裸名，`version` 常量不是方法、不入清单）；每个分组在哪些语言下必须提供（每组 `requiredIn` 字符串数组）、哪些方法必选（布尔值，true 为必选、false 为可选）。清单内容与 `lang-router.mjs` 现状完全一致。

##### SC-01 清单文件存在且导出清单与门面实际导出一致

- 对应规格：SPEC-01；实际文件/方法：`scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` → `testManifestExistsAndMatchesFacadeExports`。
- 输入：仓库工作区的 `arch/stack-public-api.json`（经 lite-fs 门面读取）与 `lang-router.mjs` 实际源码（espree 静态解析提取具名导出，不 import 生产 i_ 导出）。
- 预期 1：清单存在且为合法 JSON 对象（当前 `arch/` 未创建，红灯所在）；预期 2：清单 `exports` 排序后与门面实际导出（8 个）深度相等，多、少、名字对不上都点名。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testManifestExistsAndMatchesFacadeExports"
}
```

##### SC-02 每种语言的分组与方法覆盖实际装配

- 对应规格：SPEC-01；实际文件/方法：同文件 → `testManifestGroupsMatchAssembledStacks`。
- 输入：清单 `groups`（每组 `methods` 按语言、再按「方法名 → 布尔」对象列出，与 README SPEC-01 口径一致）；语言与分组从真实栈目录推导（语言目录、各语言下的契约文件名），方法名从 `i_stackOf` 的 switch 装配字面量静态提取（`version` 常量剔除）。
- 预期 1：每种语言的分组集合与栈目录实际一致——清单里 `methods[语言]` 键存在即视为该语言登记此分组（对象口径，修订记录见用例统计）；预期 2：每组每语言的方法名集合与实际装配一致；预期 3：每组 `requiredIn` 与实际提供该组的语言一致。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testManifestGroupsMatchAssembledStacks"
}
```

##### SC-03 必选标记与现行必选方法表一致

- 对应规格：SPEC-01；实际文件/方法：同文件 → `testManifestRequiredFlagsMatchCurrentGateTable`。
- 输入：清单各组 `methods` 的布尔标记；对照现行启动门禁必选方法表的现状快照（lintest-info 6、package-info 7、release-info 2、code-parser 3，写在用例常量里）。
- 预期 1：每语言每组标 true 的方法与现状表完全一致（信息从表搬进清单，不多不少）；预期 2：全部标记为布尔值；预期 3：四类分组都在清单里登记。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testManifestRequiredFlagsMatchCurrentGateTable"
}
```

### SPEC-02 一致性 lint 规则（清单、导出、栈对象三者比对）

> 规格原文：新增一条本地 lint 规则（放在 `scripts/lint/atb-local-plugin.mjs`，规则名 `atb-local/stack-api-manifest-consistency`），经根配置 `eslint.config.mjs` 以 error 级接线到 `scripts/lib/stack-support/` 目录（`lang-router.mjs` 与各语言契约文件都在检查范围内——扩展名比对需要读到各语言 `code-parser` 的声明），核对三处完全一致：清单；`lang-router.mjs` 的实际导出；`i_stackOf(语言)` 对清单里每种语言实际返回的分组与方法。多一项、少一项、名字对不上都报错，并指出是哪一项、在哪一处多出来或缺失；清单与代码一致时零诊断。

##### SC-04 一致性规则以 error 级接线到栈目录

- 对应规格：SPEC-02；实际文件/方法：同文件 → `testConsistencyRuleWiredAtError`。
- 输入：根配置 `eslint.config.mjs` 真实产出（import 后过滤接线块）。
- 预期 1：接线块恰好一个；预期 2：级别为 error；预期 3：检查范围覆盖 `scripts/lib/stack-support/`（当前零接线块，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleWiredAtError"
}
```

##### SC-05 多导出一个函数被一致性规则报错

- 对应规格：SPEC-02；实际文件/方法：同文件 → `testConsistencyRuleReportsExtraFacadeExport`。
- 输入：真实 `lang-router.mjs` 源码在末尾追加一个导出 `i_probeExtraExport`（探针文本，不落盘；真实形状——本单真实源码的最小改动），挂 `scripts/lib/stack-support/lang-router.mjs` 路径经真实引擎检查。
- 预期：`atb-local/stack-api-manifest-consistency` 报 error 且消息点名 `i_probeExtraExport`（当前规则未实现零诊断，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleReportsExtraFacadeExport"
}
```

##### SC-06 少导出一个函数被一致性规则报错

- 对应规格：SPEC-02；实际文件/方法：同文件 → `testConsistencyRuleReportsMissingFacadeExport`。
- 输入：真实源码摘掉 `i_manifestLanguageWarning` 的 `export` 关键字（探针文本，不落盘）。
- 预期：规则报 error 且消息点名 `i_manifestLanguageWarning`（红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleReportsMissingFacadeExport"
}
```

##### SC-07 多装配一个方法被一致性规则报错

- 对应规格：SPEC-02；实际文件/方法：同文件 → `testConsistencyRuleReportsExtraAssembledMethod`。
- 输入：真实源码 js 的 lintest-info 组里追加装配键 `probeExtraMethod: i_version`（探针文本，不落盘）。
- 预期：规则报 error 且消息点名 `probeExtraMethod` 及所在语言与分组（红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleReportsExtraAssembledMethod"
}
```

##### SC-08 少装配必选方法被一致性规则报错

- 对应规格：SPEC-02（并覆盖 SPEC-03 的「清单标为必选的方法每种语言都要有」）；实际文件/方法：同文件 → `testConsistencyRuleReportsMissingRequiredMethod`。
- 输入：真实源码 js 的 lintest-info 组里删掉必选方法 `testOne: i_testOne`（探针文本，不落盘）。
- 预期：规则报 error 且消息点名 `testOne`（红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleReportsMissingRequiredMethod"
}
```

### SPEC-03 删除启动门禁，三项检查并入 lint 规则

> 规格原文：删除启动门禁。`scripts/atb.mjs` 的 `f_ensureStackSupport` 及其调用点（`refine next`、`loop prompt`、`serve` 三处）、必选方法表 `f_REQUIRED_STACK_METHODS`、语言清单 `f_STACK_ROUTE_LANGUAGES` 一并删除。门禁原来做的三项检查搬进 SPEC-02 的 lint 规则：每个分组的版本号必须是 1（读代码里各分组的 `version` 常量，版本期望不来自清单）；清单里标为必选的分组和方法每种语言都要有；`code-parser` 声明的扩展名在不同语言之间不能重复。「必选」的信息从清单里读，不再另写一张表。`lang-router.mjs` 的 `f_ROUTE_LANGUAGES` 与 `i_stackLanguages`、`i_stackLanguagePattern` 有业务用途（code-ref 围栏正则与前端白名单的语言清单来源），本单保留不动。

##### SC-09 版本号改坏被一致性规则报错

- 对应规格：SPEC-03；实际文件/方法：`arch-api-manifest-req-20261221-005.test.mjs` → `testConsistencyRuleReportsVersionDrift`。
- 输入：真实源码 js 的 lintest-info 组里把 `version: i_version` 改成 `version: 2`（探针文本，不落盘；真实形状——版本常量就在装配字面量里）。
- 预期：规则报 error 且消息指出版本应为 1（当前无此检查，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleReportsVersionDrift"
}
```

##### SC-10 两个语言声明同一扩展名被一致性规则报错

- 对应规格：SPEC-03；实际文件/方法：同文件 → `testConsistencyRuleReportsExtensionConflict`。
- 输入：真实 `js/code-parser.mjs` 源码的 `i_extensions` 返回值追加 `.ts`（探针文本，不落盘，挂 `scripts/lib/stack-support/js/code-parser.mjs` 路径检查；`.ts` 与 ts 栈实际声明冲突）。
- 预期：规则报 error 且消息点名 `.ts` 与冲突的两个栈（当前无此检查，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs",
  "method": "testConsistencyRuleReportsExtensionConflict"
}
```

##### SC-11 命令入口不再含启动门禁符号

- 对应规格：SPEC-03；实际文件/方法：`scripts/tests/bin/commands/stack-gate-retire-req-20261221-005.test.mjs` → `testGateSymbolsRemovedFromCliEntry`。
- 输入：`scripts/atb.mjs` 仓库工作区原文（lite-fs 门面读取）。
- 预期：`f_ensureStackSupport`、`f_REQUIRED_STACK_METHODS`、`f_STACK_ROUTE_LANGUAGES` 三个符号零出现（定义与调用点一并删除；当前都在，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-gate-retire-req-20261221-005.test.mjs",
  "method": "testGateSymbolsRemovedFromCliEntry"
}
```

（SC-12 编号未使用：「坏栈目录不再拦命令启动」的行为断言不可注入，登记为未覆盖范围 UC-1，见用例统计。）

### SPEC-04 接入指南第一节同步修订

> 规格原文：技术栈接入指南 `skills/references/stack-support.md` 第一节同步修订：新增语言或分组的步骤里，与启动门禁有关的两步（追加门禁语言清单、登记必选方法表）删除，改为「在 `arch/` 清单里登记」；文中对启动门禁的描述改为「由 lint 在开发期检查」。指南随 npm 包分发，新增文字不得出现完整条目编号（打包 skills 文档全文无单号的既有门禁照常适用）。

##### SC-13 指南新增步骤改为 arch 清单登记、检查描述改为 lint 开发期承担

- 对应规格：SPEC-04；实际文件/方法：`scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs` → `testGuideReplacesGateStepsWithArchRegistration`。
- 输入：分发包内的指南交付原文（模拟 npm pack）。
- 预期 1：`f_STACK_ROUTE_LANGUAGES`、`f_REQUIRED_STACK_METHODS`、`f_ensureStackSupport` 三个符号零出现（当前指南第一节引用前两个符号，红灯所在）；预期 2：「由 lint 在开发期检查」与「在 `arch/` 清单里登记」可检索（当前缺失）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs",
  "method": "testGuideReplacesGateStepsWithArchRegistration"
}
```

##### SC-14 修订既有指南结构守护：新增方式按 arch 清单口径可检索

- 对应规格：SPEC-04；实际文件/方法：`scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` → `testGuideDescribesStackDirStructure`（REQ-20261218-010 既有用例，本单修订其预期 3）。
- 输入：仓库工作区的指南全文。
- 预期 3（修订后）：「`arch/`」与「清单里登记」可检索（原断言 `f_STACK_ROUTE_LANGUAGES` 随 SPEC-04 删除步骤一并退役）；其余预期不变（当前 arch 提法缺失，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs",
  "method": "testGuideDescribesStackDirStructure"
}
```

##### SC-15 修订既有契约必读规则守护：核对时机改为 lint 开发期

- 对应规格：SPEC-04；实际文件/方法：同文件 → `testGuideMandatoryRules`（本单修订其预期 ②）。
- 输入：仓库工作区的指南全文。
- 预期 ②（修订后）：「由 lint 在开发期检查」与「arch/」可检索（原「启动门禁」「静态核对」断言随 SPEC-04 退役）；预期 ①③④⑤ 不变（当前新提法缺失，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs",
  "method": "testGuideMandatoryRules"
}
```

### SPEC-05 对外方法命名约定写进头注释与指南

> 规格原文：对外方法的命名约定写进 `lang-router.mjs` 的头注释和技术栈接入指南：对外方法用裸名，同一能力在不同语言下同名。现有接口的改名不在本单（见 REQ-20261221-006）。

##### SC-16 指南写明命名约定（裸名 + 同一能力不同语言同名）

- 对应规格：SPEC-05；实际文件/方法：`stack-support-guide-arch-req-20261221-005.test.mjs` → `testGuideStatesNamingConvention`。
- 输入：分发包内的指南交付原文。
- 预期：指南同时写明「对外方法用裸名」（既有）与「同一能力在不同语言下同名」（当前缺失，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs",
  "method": "testGuideStatesNamingConvention"
}
```

##### SC-17 lang-router 头注释写明命名约定

- 对应规格：SPEC-05；实际文件/方法：同文件 → `testRouterHeadCommentStatesNamingConvention`。
- 输入：仓库工作区 `lang-router.mjs` 源码的文件头注释块（首个 import 之前的注释）。
- 预期：头注释写明「裸名」与「同一能力在不同语言下同名」（当前头注释只有裸名装配描述、没有同名约定，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs",
  "method": "testRouterHeadCommentStatesNamingConvention"
}
```

### SPEC-06 流程约定写进四份文档

> 规格原文：流程约定写进四份文档：技术栈接入指南第七节、`atb-refine` 技能、`atb-dev` 技能、根 `AGENTS.md` 及其英文版 `AGENTS_en.md`。约定内容：新增、修改、删除公共接口，必须在需求的分析阶段提出，并在条目规格里逐项列出要加、要改、要删的接口；开发阶段不得自行增加。两份技能随包分发，新增文字同样不得出现完整条目编号；`AGENTS.md` 与 `AGENTS_en.md` 内容对应一致。

##### SC-18 指南第七节写明接口变更流程约定

- 对应规格：SPEC-06；实际文件/方法：`stack-support-guide-arch-req-20261221-005.test.mjs` → `testGuideStatesInterfaceChangeProcess`。
- 输入：分发包内的指南交付原文（第七节「流程约束」）。
- 预期：「新增、修改、删除公共接口」「分析阶段提出」「规格里逐项列出」「开发阶段不得自行增加」四个要点可检索（当前缺失，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs",
  "method": "testGuideStatesInterfaceChangeProcess"
}
```

##### SC-19 atb-refine 与 atb-dev 两份技能写明接口变更流程约定

- 对应规格：SPEC-06；实际文件/方法：同文件 → `testSkillsStateInterfaceChangeProcess`。
- 输入：分发包内 `skills/atb-refine/SKILL.md` 与 `skills/atb-dev/SKILL.md` 交付原文。
- 预期：两份技能都写明同一约定的要点（新增 / 修改 / 删除公共接口在分析阶段提出、规格里逐项列出、开发阶段不得自行增加；当前缺失，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs",
  "method": "testSkillsStateInterfaceChangeProcess"
}
```

##### SC-20 根 AGENTS.md 与英文版写明接口变更流程约定

- 对应规格：SPEC-06；实际文件/方法：同文件 → `testAgentsDocsStateInterfaceChangeProcess`。
- 输入：仓库工作区根 `AGENTS.md` 与 `AGENTS_en.md`（不入 npm 包，从工作区读取）。
- 预期：中文版约定要点可检索；英文版有对应表述（public interface、analysis stage、spec 等关键词可检索，当前缺失，红灯所在）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs",
  "method": "testAgentsDocsStateInterfaceChangeProcess"
}
```
