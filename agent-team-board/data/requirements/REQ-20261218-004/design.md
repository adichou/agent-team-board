# 设计 — REQ-20261218-004 技术栈单文件接入：code-parser 统一用例源码解析，围栏名由 ATB 按语言拼接

> 由 Agent 在 /dev 开发前补充，人可随时批注。本文是开发复工轮（REQ-20261218-011 合回后）的实施记录；
> 上一轮基于动态加载器的设计随该条目作废，不再留档。

## 背景

条目 `test-cases.md` 的 `code-ref-<语言>` 引用块要把「规格 → 测试方法」落到源码，围栏语言白名单此前在六个模块各抄一份正则（`case-registration`、`refine-verification`、`refine-spec-mapping`、`refine-store`、`cron-tasks`、`worktree-verification`），前端 `case-ref.js` 又是一份；源码解析只认 JS 与 Swift（TS 靠扩展名分派进 JS 入口），已确认用例保护只对 JS 生效，TS 文件解析失败按「无法按用例区分」静默不拦截。

## 方案（按 REQ-20261218-011 静态路由实施）

**开源选型（REQ-20260909-015）**：无新引入开源库（不创建 licenses.md）。源码解析复用既有依赖：espree（MIT）与 typescript（Apache-2.0，REQ-20261216-009 已引入）；Swift 沿用自研结构扫描（code-scan.mjs，本单 Swift 栈文件复用）。自研理由：引用了上述既有库，无新增第三方需求。

**接口设计（全部落在 `scripts/lib/stack-support/` 与既有调用方）**：

1. **栈文件**：`stack-support/{js,ts,swift}/code-parser.mjs`，模块导出统一 i_ 前缀（REQ-20261218-011 口径）：`i_version`（1）、`i_locate(source, method)`、`i_listMethods(source)`、`i_extensions()`；TS 栈另有 `i_cases(source)`（已确认用例保护的逐用例清单）。解析实现沿用上一轮已落地的三栈语义不变（js=espree AST、ts=官方 typescript AST、swift=结构掩码扫描），只改导出名与文件头合同说明；`locate` 唯一命中返回 `{ ok, start, end, caseName, runnable, comments }`，未找到 / 不唯一 / 解析失败返回 `{ ok:false, error }` 不抛异常。
2. **静态路由登记（取代 registry 登记表）**：`lang-router.mjs` 为三栈 code-parser 各加一行静态导入，并在 `i_stackOf` 的对应 case 里装配 `'code-parser'` 组（裸名方法：`version` / `locate` / `listMethods` / `extensions`，ts 另含 `cases`）；同时新增 `i_stackLanguages()`（静态路由语言清单副本）与 `i_stackLanguagePattern()`（围栏正则交替段），作为「向栈目录取语言清单」的唯一事实源。不出现运行时目录扫描、动态 require / import() 或语言登记表。
3. **启动门禁（SPEC-03 静态核对）**：`scripts/atb.mjs` 的 `f_REQUIRED_STACK_METHODS` 增加 `'code-parser': ['locate', 'listMethods', 'extensions']`（方法集即 README SPEC-01 合同）；`f_ensureStackSupport` 在逐语言逐栈文件组核对 version 与必选方法之外，对 code-parser 组跨语言比对 `extensions()`，同一扩展名被两个栈声明即报错并点名两个栈（「扩展名冲突：.x 同时由栈 A 与 B 声明」），随命令入口非 0 退出。失败路径在静态路由下不可注入（同 REQ-20261218-011 UC-02 口径），由改动现场与评审核对。
4. **围栏白名单收口（SPEC-02）**：`case-source.i_codeRefJsBlocks` 与 `case-registration`、`refine-verification`、`refine-spec-mapping`、`refine-store`、`cron-tasks`、`worktree-verification` 的围栏正则统一改从 `lang-router` 取 `i_stackLanguagePattern()`，不再各写一份；前端 `case-ref.js` 白名单经 `/api/testing/case-languages`（`case-routes.mjs` 返回 `i_stackLanguages()`）注入，本地保留 java 豁免（栈清单暂无 Java parser 时 `code-ref-java` 维持现有展示卡片与反馈，不退回普通代码块），注入失败回落 `js/ts/swift + java` 兜底清单，页面不白屏。
5. **调用方切换（SPEC-05）**：`case-source.mjs` 按 lang 经 `i_stackOf(lang)['code-parser']` 解析（扩展名在哪个栈的 `extensions()` 里就按哪个栈解析，围栏 lang 为提示性校验；旧 `code-ref-js` 指向 .ts 按扩展名分派到 TS，SPEC-06 兼容）；`case-protection.mjs` 的用例清单提取按扩展名分派（`.ts/.mts/.cts` 走 TS 栈 `cases`，JS 沿用 espree，行为不变）；swift/ts 登记检查（`case-registration.mjs` 经 `case-source` 的 `i_swiftTestMethods` / `i_tsTestCases`）委托 Swift / TS 栈 `listMethods` / `cases`。基线留存的文件范围按目录判定（`test-baseline.mjs` 原口径），用例级对照的分派在 `case-protection` 完成。
6. **随静态路由同步的合并取舍**：删除本分支旧加载器 `load-stack-support.mjs` 与登记表 `registry.mjs`（连同其 2 行行内豁免）；package.json 不声明 exports；`swift-mode.mjs` / `swift-cases.mjs` / `ts-cases.mjs` 以主分支已合入的栈目录 lintest-info 为准。

**影响面与反查**：围栏提取七处入口的既有用例调用痕迹逐一核对——页面卡片回归由 `req-detail-testcase.test.mjs`（js/java/swift）守护；TS 经旧 js 围栏解析由 `ts-cases-req-20261216-009.test.mjs` 守护；Swift 定位 / 扩展名 / 方法清单语义由 `swift-stack-req-20261215-002.test.mjs` 守护；`lang-router-req-20261218-002.test.mjs`（REQ-20261218-002/011 CLI 口径）与 `config/package.test.mjs`（011 exports 守护）回归不受影响。本单新增用例见 test-cases.md。

## 风险与边界

- Java 源码解析不在本单；`code-ref-java` 仅保留展示，运行能力与 java 豁免的消除由后续 Java parser 条目承担。
- 运行测试命令（含 TS 加载器）由 REQ-20261218-005 承担，本单只管「找到用例」。
- 门禁失败路径（缺方法、扩展名冲突）在静态路由下不可注入测试（REQ-20261218-011 UC-02 同口径），test-cases.md 按豁免登记说明；通过路径由 SC-01 与既有命令用例回归守护。
- 前端语言清单注入失败时回落内置兜底清单：新围栏（ts）卡片缺失即为可见失败信号，不静默。
- `atb-local/no-stack-detection-outside-stack-support` 的 allowedFiles 豁免清单（case-source 等）维持现状，豁免清理不属本单规格，由后续条目统一消除。

## 交回分析轮处置（run-20261218-120702-6bdf，2026-12-18）

开发轮 run-20261218-1217 因守护用例修订触碰「已确认用例保护」且无分析处置交回分析。本轮在工作区逐条评估开发留下的修订稿，处置结论（详细依据与当前结果见 test-cases.md「交回分析轮处置」节）：

- **(a) REQ-20261216-002 守护用例 SC-03 / SC-12：成立，维持修订稿。** 本单收口后扩展名分派收进栈目录 code-parser（经 lang-router 静态路由）、前端白名单改为服务端注入，指南接入清单随之改写；修订只把断言对象换成现行架构，原断言意图（清单如实、符号真实）与检查强度不变。
- **(b) 本单旧 SC-01～04：成立，维持重写稿。** 注入面随 REQ-20261218-011 静态路由取消，测试直引 i_ 导出被 `atb/no-out-of-level-access` 禁止；断言入口改为 `loop prompt` 启动门禁与 `report --dry-run`，JS / Swift 语义按「行为与现状一致」由既有回归守护。旧 SC-02「不唯一」样式的单元级断言暂无自动化观测，如实记录、不虚构红灯。
- **本轮修订**：test-cases.md SC-06-2 删除护栏用例 `testLegacyJsJavaFencesStillWork` 的引用块（护栏用例不登记）；README 界面展示节补 `./ui-demo.html` 链接（演示文件已在位）。业务源码与 lint 规则 / 配置本轮未动。
- **待人工确认**：SC-02 / SC-03 两条开发轮新增登记与本轮领取基线不同文——本轮领取经续接链（run-20261218-093256～104514 四次未完成运行）沿用开发重写前的旧登记清单，核验据此把这两条按「本轮新登记」要求红灯，而实现已存在、用例为绿，红灯不可得；开发上报的登记检查又要求它们保持登记。不删登记绕核验、不造假红灯，已 `refine hold` 提请人工确认处置口径后收尾。**人工已答复（confirm-answers.md，2026-12-18）**：按 q1「登记归属归开发轮」处理——分析轮把两条登记块移出 test-cases.md（原文见下方暂存节），refine done 按领取基线免红灯口径核验并转计划；开发复工在上报前补回登记。q2 认可本节 (a)(b) 两项处置。

## 开发轮登记块暂存（SC-02 / SC-03，随开发上报补回）

经人工答复（confirm-answers.md q1），SC-02 / SC-03 登记归属开发轮，分析轮暂把它们移出 test-cases.md。开发复工在上报前把以下两块**原文**补回 test-cases.md 的 SPEC-01 节（SC-01 块之后、「JS 与 Swift 栈……」说明段之前），并同步用例统计；测试文件与用例本体已在位且为绿，无需改动代码。

##### SC-02 code-ref-ts 登记引用经路由解析定位

对应规格：SPEC-01（TS 栈 locate 经路由生效）/ SPEC-04（`.ts` 扩展名按 TS 栈 extensions 分派）。
准备：已计划夹具条目，test-cases.md 以 `code-ref-ts` 登记 .ts 测试文件的具名用例，项目 scripts/tests 下有同名 .ts 文件（真实 TS 语法：interface + 类型标注）；操作：真实 `atb report --dry-run`；预期：退出码 0 且报告「没有发现未登记用例」——登记键（路径 + 用例名）经 TS 栈 locate 提取命中，证明扩展名分派与用例名提取经路由成功，而不是解析失败被跳过。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs",
  "method": "testTsRegisteredRefResolvesViaRouter"
}
```

##### SC-03 ts 测试文件未登记用例被逐条列出

对应规格：SPEC-01（TS 用例清单解析经路由生效）。
准备：同 SC-02 的世界，但 .ts 文件里有第二个具名用例且未登记；操作：真实 `atb report --dry-run`；预期：非 0 退出并逐条列出未登记用例的文件路径与用例名（若 TS 解析失败会按「无法按用例区分」跳过而报「未发现」，本用例以此区分两种结果）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs",
  "method": "testTsUnregisteredCaseListedByDryRun"
}
```
