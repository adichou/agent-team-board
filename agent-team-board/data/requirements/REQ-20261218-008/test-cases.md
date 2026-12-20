# 测试用例 — REQ-20261218-008 lint 规则指引按技术栈通用化，不再写死 JS

> 分析轮（litenvi v2）：先在这里列出用例并跑红，再实现代码跑绿。用例驱动真实 atb CLI（模拟 Agent 经宿主终端执行）在 lite 内存世界运行，观测 `atb refine next` 领取回执的提示词原文——用例不直接导入栈目录契约文件（[REQ-20261218-011](../REQ-20261218-011/README.md) 起契约导出统一 i_ 前缀，栈能力经 lang-router 静态路由取用），一律经命令行入口断言。
>
> 2026-12-18 二次分析（开发交回分析后按静态路由口径修订）：上游 002 已合入、003 已实现待合回，本单文档按静态路由口径改写；四个红灯用例的断言入口（CLI 回执）与预期不变，引用块原样保留，无新增登记。

## 用例统计

- 总数 7：红灯登记 4（SC-01 ～ SC-04，本单新行为）+ 护栏 3（SC-05 ～ SC-07，当前实现已满足，守护回归口径，不登记红灯、不写 code-ref）。
- 测试文件：`scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs`。
- 规格维度：SPEC-01（SC-02、SC-04）、SPEC-02（SC-01、SC-02）、SPEC-03（复用 SC-01，豁免专用用例）、SPEC-04（SC-03、SC-04）、SPEC-05（复用 SC-03，豁免专用用例）。
- 上游状态（2026-12-18 复核）：[REQ-20261218-002](../REQ-20261218-002/README.md) 已合入主分支 fix-timer（语言路由随 [REQ-20261218-011](../REQ-20261218-011/README.md) 改为静态路由，识别导出 i_ 前缀）；[REQ-20261218-003](../REQ-20261218-003/README.md)（package-info）已实现、待合回。003 合回前本单红灯保持红灯，属预期；红灯断言只经 `atb refine next` 领取回执观察，不依赖上游内部接口形态。
- 红灯现状（2026-12-18 二次分析在工作区实测）：命令 `node --test scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs`，7 例：SC-01 ～ SC-04 断言失败红灯（`failureType: testCodeFailure`，非加载错误），SC-05 ～ SC-07 绿；`npm run lint` 0 错误 0 警告。四个红灯引用块为领取时已有登记（与领取记录逐字一致，上一轮 refine done 已核验红灯），本轮按静态路由口径复核后原样保留、无新增登记——静态路由改写只调整文档口径，命令行可观测行为与断言不变。
- 护栏用例（在测试文件中，不登记 code-ref）：SC-05 `testJsMjsHintStaysVerbatim`（mjs 配置逐字回归）、SC-06 `testSwiftOnlyProjectOmitsHint`（纯 Swift 附 .swiftlint.yml 不加指路行）、SC-07 `testUnrecognizedStackOmitsHint`（未识别技术栈不加指路行）。

### 受影响既有用例处置表

已按被改入口反查全部调用 `i_jsRuleInstructions` 提示词的测试文件：仅下表 SC-LITENVI-04 一处断言这两句话，其余命中（如 `eslint.config.mjs` 出现在代码检视分类用例）均为把该文件名当测试数据，不受本单影响。

| 用例（条目 · 编号） | 文件 · 方法 | 影响 | 处置与依据 |
| ---- | ---- | ---- | ---- |
| REQ-20261031-001 · SC-LITENVI-04 | `scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs` › `testLitenviDisabledCompatibility` | 其世界只有 package.json、没有任何 `eslint.config.*`；本单实现后 JS 项目取不到 lint 配置（经静态路由 package-info 的 `getLintConfigFile` 返回空）将不再注入指路行，原断言「JS 项目应注入规范指路行」会失败 | **修订保留**（上一分析轮完成，本轮复核有效）：在 withManifest 分支补种 `eslint.config.mjs`，用例意图（未引入 litenvi 时指向项目自身配置）与断言均不变；修订后该文件 5 例全部通过 |
| REQ-20261216-008 · SC-04 | `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` | 无——反查命中属把 `eslint.config.mjs` 当测试数据，不受提示词装配改动影响 | **不受影响**：工作区副本停在旧基线时 SC-04 曾失败，原因是其夹具照抄本仓清单而本仓已声明 typescript；主分支已由 BUG-20261217-007 修复夹具（未声明场景显式剥除 typescript），工作区同步 fix-timer 后该失败不再存在，非本单改动、不代为修订 |

## 具体用例

### SPEC-01 按栈取配置文件（经静态路由）

**SPEC-01 按栈取配置文件（经静态路由）**：装配 lint 规则指引时，先经语言路由取当前主技术栈语言名（`i_getLanguage`，[REQ-20261218-002](../REQ-20261218-002/README.md)；[REQ-20261218-011](../REQ-20261218-011/README.md) 起为静态路由 i_ 导出，调用方为生产代码），再经静态路由 `i_stackOf(语言名)` 返回的栈对象取 `package-info` 组的裸名方法 `getLintConfigFile`（[REQ-20261218-003](../REQ-20261218-003/README.md)），得到项目实际使用的 lint 配置文件的根目录相对路径。调用方与用例不直接导入栈目录契约文件取用 i_ 导出（契约导出统一 i_ 前缀、栈对象方法名保持裸名，REQ-20261218-011 口径）。混合项目按主栈判定（主栈顺序 swift → ts → js），主栈取不到 lint 配置时不回落其他栈。

#### 正常流程

##### SC-02 TypeScript 项目提示语言显示名与配置按栈取值

- 对应规格：SPEC-01 / SPEC-02。
- 输入：package.json 声明 typescript 且项目里有 `eslint.config.mjs` 的 v2 项目世界。
- 操作：【Agent】`atb refine next` 领取 AI 分析。
- 预期：回执写「TypeScript 项目规范（任务创建时快照）」，检测规则一句指向 `eslint.config.mjs`，不再出现「JS 项目规范」。实现前红灯：语言显示名写死 JS。
- 实际文件/方法：`scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` › `testTsHintUsesStackDisplayName`。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testTsHintUsesStackDisplayName"
}
```

#### 异常流程

##### SC-04 主栈 Swift 的混合项目不加指路行

- 对应规格：SPEC-01 / SPEC-04。
- 输入：package.json 声明 typescript 且附 Package.swift（主栈 Swift）、项目里有 `eslint.config.mjs` 的混合栈世界。
- 操作：【Agent】`atb refine next`。
- 预期：技术栈标注含 Swift；回执不含「项目规范（任务创建时快照）」指路行——主栈 Swift 不提供 lint 配置时不回落 JS / TS。实现前红灯：现状只看 package.json，仍输出 JS 两句话。
- 实际文件/方法：`scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` › `testSwiftMainStackMixedProjectOmitsHint`。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testSwiftMainStackMixedProjectOmitsHint"
}
```

### SPEC-02 提示词内容

**SPEC-02 提示词内容**：取到配置文件时，提示词加入两句话——「<语言显示名> 项目规范（任务创建时快照）：检测规则以项目 <配置文件名>（atb-eslint-plugin createConfig 工厂接线）为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。」语言显示名 js → JS、ts → TypeScript。措辞沿用现有文案，只把写死部分（语言显示名与配置文件名）换成按栈取值；工厂接线括注逐字保留，不做实际接线检测（人工作答 q1：即使项目未接入 atb-eslint-plugin 也保留，接线说明是否准确留给后续条目）。JS 项目配置文件为 `eslint.config.mjs` 时，提示词文字与实现前完全一致（回归）。

#### 正常流程

##### SC-01 JS 项目指向实际配置 eslint.config.js

- 对应规格：SPEC-01 / SPEC-02。
- 输入：仅 package.json（未声明 typescript）、项目里有 `eslint.config.js` 的 v2 项目世界。
- 操作：【Agent】`atb refine next`。
- 预期：回执含「JS 项目规范（任务创建时快照）」指路行，检测规则一句写明以项目 `eslint.config.js` 为准（括注保留），不再指向 `eslint.config.mjs`。实现前红灯：配置名写死 `.mjs`，指向不存在的文件。
- 实际文件/方法：`scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` › `testJsHintPointsToActualConfigFile`。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testJsHintPointsToActualConfigFile"
}
```

回归口径由护栏 SC-05（`testJsMjsHintStaysVerbatim`，当前即绿，未登记 code-ref）守护。

### SPEC-03 调用方

**SPEC-03 调用方**：`litenvi-policy.mjs` 拼装提示词处改用通用方法（方法名不再带 `js` 字样，如 `i_lintRuleInstructions`），v1 与 v2 两条装配分支同样生效；栈能力取用收在通用方法内部（SPEC-01 的静态路由口径），调用方只改导入与调用名。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testJsHintPointsToActualConfigFile"
}
```

豁免专用用例：方法改名属内部接线，无独立用户可见行为，提示词输出由 SC-01 / SC-02 经同一装配路径（v1 与 v2 分支共用 `i_litenviInstructions`）覆盖。

### SPEC-04 没有 lint 配置

**SPEC-04 没有 lint 配置**：主栈的 `package-info` 取不到 lint 配置文件时不加这两句话，不报错——Swift 栈的 `getLintConfigFile` 固定返回空（Swift 栈不同时提供 lint 模板，提示指向一个 ATB 不会运行的检查没有意义，即使项目里存在 `.swiftlint.yml` 等实际配置也不显示——人工作答 q2）；JS / TS 项目里 `eslint.config.mjs` → `.js` → `.cjs` 都找不到时 `getLintConfigFile` 返回空字符串，同样不加。同一栈存在多个候选配置文件时，按栈的固定查找顺序取第一个存在的，不解析 lint 命令的 `--config`。

#### 异常流程

##### SC-03 无 lint 配置的 JS 项目不加指路行

- 对应规格：SPEC-04。
- 输入：仅 package.json（未声明 typescript）、无任何 `eslint.config.*` 的 v2 项目世界。
- 操作：【Agent】`atb refine next`。
- 预期：领取成功不报错；回执不含「项目规范（任务创建时快照）」指路行。实现前红灯：只要 package.json 存在就输出指向不存在配置的两句话。
- 实际文件/方法：`scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` › `testJsProjectWithoutConfigOmitsHint`。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testJsProjectWithoutConfigOmitsHint"
}
```

Swift 口径由护栏 SC-06（`testSwiftOnlyProjectOmitsHint`，当前即绿，未登记 code-ref）守护。

### SPEC-05 未识别技术栈

**SPEC-05 未识别技术栈**：`i_getLanguage` 返回空时不加这两句话，不报错（未登记语言经 `i_stackOf` 返回空对象，同按未识别处理，REQ-20261218-011 口径）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testJsProjectWithoutConfigOmitsHint"
}
```

豁免专用用例：未识别技术栈时现状已不加指路行，无可用红灯断言；同一装配入口与异常分支（取不到配置即返回空）由 SC-03 / SC-04 覆盖。

## 未覆盖范围

- `atb loop prompt` 开发调度提示词：与 `atb refine next` 走同一 `i_litenviInstructions` 装配，本单用 refine 回执入口验证；两条分支文字一致的回归由 REQ-20261031-001 既有用例承担。
- Swift 栈未来若提供 lint 配置与模板（上游 [REQ-20261218-003](../REQ-20261218-003/README.md)「Swift 的默认行为」现定为 `getLintConfigFile` 返回空），届时需重新分析本单口径。
