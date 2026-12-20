# 测试用例 — REQ-20261218-004 技术栈单文件接入：code-parser 统一用例源码解析，围栏名由 ATB 按语言拼接

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本文件为开发复工轮（REQ-20261218-011 静态路由合回后）的登记：上一轮基于动态加载器的 7 条红灯用例随 `loadStackSupport` 注入面取消一并作废（处置见 REQ-20261218-011 test-cases.md 处置表与本条目 README SPEC-03 修订），本实现轮按当前规格重新登记。

## 用例统计

本实现轮新登记 **3 条用例**（开发轮新增、写出即绿）：SC-02 / SC-03 两条登记块曾按人工答复（confirm-answers.md q1）暂时移出本文件，开发复工已在上报前按 design.md「开发轮登记块暂存」节原文补回，三条现全部随文档登记；复用上一轮已落地的 **3 条用例文件**（标题与方法未变，本轮复核全部通过）与 **1 条护栏用例**（当前即绿、不计红灯）。规格维度分布：

| 规格 | 用例编号 | 数量 | 测试文件与方法 |
| ---- | ---- | ---- | ---- |
| SPEC-01 三栈 code-parser 经静态路由的合同与解析 | SC-01 | 1 | bin/commands/code-parser-req-20261218-004.test.mjs · testCodeParserStackFilesRegistered |
| SPEC-01（SC-02 / SC-03 开发新增登记） | SC-02 ～ SC-03 | 2 | bin/commands/code-parser-req-20261218-004.test.mjs · testTsRegisteredRefResolvesViaRouter / testTsUnregisteredCaseListedByDryRun |
| SPEC-02 / SPEC-04 ts 围栏卡片 | SC-05 | 1（复用） | ui/requirements/case-ref-ts-req-20261218-004.test.mjs · testTsFenceRendersCaseCard |
| SPEC-05 / SPEC-06 TS 用例保护（含旧 js 围栏兼容路径） | SC-07（SC-06-2 复用） | 1（复用） | ui/requirements/ts-case-protection-req-20261218-004.test.mjs · testTsConfirmedCaseModificationBlocked |
| SPEC-07 块级错误隔离 | SC-06 | 1（复用） | ui/requirements/case-ref-ts-req-20261218-004.test.mjs · testTsFenceMissingMethodShowsBlockError |
| SPEC-03 扩展名冲突（静态核对） | 豁免专用用例（通过路径随 SC-01 守护） | 0 | 见 SPEC-03 条目内的豁免行与理由 |

**断言入口（REQ-20261218-011 修订口径）**：栈目录契约文件与 lang-router 统一 i_ 前缀、静态路由分发后，均不是对外入口面——测试不得直接导入或调用其 i_ 导出（`atb/no-out-of-level-access`）。本组用例全部经 CLI / 界面可观测入口断言：bin 文件在 lite 内存世界经模拟 Agent 走真实 `atb loop prompt`（启动门禁）与 `atb report --dry-run`（登记检查）；ui 文件经 `i_openReqBoard` 真实启动 `atb serve` 并导航首页（卡片渲染、块级错误）或以真实 `atb claim` / `atb report` 走完整上报流（TS 用例保护）。

**交回分析轮处置（run-20261218-120702-6bdf，2026-12-18）**：本条目由开发轮（run-20261218-1217）交回分析，原因是两处用例修订触碰「已确认用例保护」且无分析处置。本轮在工作区逐条评估开发留下的修订稿，结论如下：

1. **REQ-20261216-002 守护用例 SC-03 / SC-12（成立，维持修订稿）**。修订依据：本单 SPEC-02 / SPEC-05 收口后，六处围栏正则统一向语言路由取清单、前端白名单改为服务端注入 + 本地 java 豁免、case-source 的 `LANG_EXTS` 扩展名表删除（扩展名真相收进各栈 code-parser 的 `i_extensions`，经 lang-router 静态路由提供），指南 `skills/references/stack-support.md` 第③层接入清单已同步改写。原断言意图是「接入清单如实列全当前架构的触点、引用的符号真实存在」；修订只把断言对象从收口前架构（`LANG_EXTS`、前后端各写一份）换成收口后架构（经路由取得、前端注入），六处文件清单、登记与全量清单、SC-12 其余全部符号抽核均未放松。当前结果：修订断言与改写后的指南逐条吻合，两文件 14 例全绿（本轮实跑复核）。
2. **本单旧 SC-01～SC-04 重写（成立，维持重写稿）**。修订依据：REQ-20261218-011 静态路由合回后，栈目录契约文件统一 i_ 前缀、`loadStackSupport` 注入面随动态加载器删除，旧用例的断言入口（测试直引栈模块、注入伪造栈目录）已不存在，且测试直引 i_ 导出被访问级别规则禁止（`atb/no-out-of-level-access`）。重写把断言入口换为 CLI 可观测入口并保持原断言意图：合同成员齐备由启动门禁观测（SC-01，承接旧 SC-01 的合同断言与旧 SC-04 的扩展名意图，SPEC-03 失败路径按豁免登记）；locate / listMethods 经路由生效由 `report --dry-run` 的登记 / 未登记对照观测（SC-02 / SC-03，对应旧 SC-02 唯一命中与旧 SC-03 用例清单语义的 TS 部分）；JS 与 Swift 的 locate / listMethods 语义按「行为与现状一致」由既有回归守护（swift-stack、req-detail-testcase、ts-cases）。已知覆盖变化：旧 SC-02「同名多处返回不唯一原因」的单元级断言随直调入口取消，暂无自动化观测（三栈 code-parser 的错误样式实现保留，`ui-demo.html` 提供「方法不唯一」演示场景），如实记录、不为此虚构红灯。
3. **护栏用例登记修正（本轮修订）**：SC-06-2 原稿把护栏用例 `testLegacyJsJavaFencesStillWork` 同时写成 code-ref 引用块，与「护栏用例不登记、不写进条目用例」口径冲突（护栏节已声明其不登记）。本轮删除该引用块；SPEC-06 映射仍由 SC-06-2 的 SC-07 引用承载，护栏用例保持不登记、当前即绿。

**既有用例回归守护（不修订、不删除）**：页面 js/java/swift 卡片渲染与错误隔离由 `req-detail-testcase.test.mjs` 守护；TS 经旧 js 围栏解析由 `ts-cases-req-20261216-009.test.mjs` 守护；Swift 定位 / 扩展名不符 / 方法清单登记由 `swift-stack-req-20261215-002.test.mjs` 守护；lang-router 识别口径由 `lang-router-req-20261218-002.test.mjs` 守护；清单不声明 exports 由 `config/package.test.mjs` 守护。

**执行命令**：

```bash
node --test scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs
node --test scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs
node --test scripts/tests/ui/requirements/ts-case-protection-req-20261218-004.test.mjs
npx eslint scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs scripts/tests/ui/requirements/ts-case-protection-req-20261218-004.test.mjs --max-warnings 0
```

## 具体用例

### SPEC-01 文件与方法

**SPEC-01 文件与方法**：`stack-support/<lang>/code-parser.mjs` 导出 `version` 与（模块导出统一加 i_ 前缀，如 `i_locate`、`i_listMethods`、`i_extensions`——人工决策 2026-12-18，不往 package.json 声明 exports；下列名为经 REQ-20261218-011 静态路由返回的栈对象上的裸名方法，调用方经路由取栈对象使用，不直接导入契约文件）：`locate(source, method)` 在测试文件源码里找到指定测试方法，返回其所在行与原文；找不到或不唯一时返回原因。`listMethods(source)` 列出源码里全部测试方法名。`extensions` 为本栈测试文件的扩展名列表（JS：`.js` `.mjs` `.cjs`；TS：`.ts` `.mts` `.cts`；Swift：`.swift`）。

##### SC-01 三栈 code-parser 经静态路由通过启动门禁

对应规格：SPEC-01（三栈合同齐备：version 为 1、locate / listMethods / extensions 齐全）/ SPEC-03 通过路径（门禁跨语言比对 extensions 无冲突后命令正常）。
准备：lite 内存项目世界；操作：模拟 Agent 经真实 `atb loop prompt` 生成调度提示词（启动门禁在装配前按静态路由表逐语言逐栈文件组核对）；预期：退出码 0 且输出不含「内置栈目录不合规」——三栈 code-parser 全部合规。合同成员缺失或版本不符时门禁即非 0 退出（失败路径不可注入测试，见 SPEC-03 豁免说明）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs",
  "method": "testCodeParserStackFilesRegistered"
}
```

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

JS 与 Swift 栈的 locate / listMethods 语义不新增专用用例：本单要求「行为与现状一致」，由既有回归守护——Swift 定位、扩展名不符报错与方法清单登记见 `swift-stack-req-20261215-002.test.mjs`（9 例），JS 卡片切片见 `req-detail-testcase.test.mjs`（10 例），TS 经旧 js 围栏解析见 `ts-cases-req-20261216-009.test.mjs`（5 例）；三栈合同成员齐备由 SC-01 的门禁断言统一承载。

### SPEC-02 围栏名由 ATB 拼接

**SPEC-02 围栏名由 ATB 拼接**：围栏名固定为 `code-ref-<语言名>`，语言名取自栈目录。六处围栏正则与前端白名单改为向栈目录取语言清单，不再各写一份。

##### SC-05 ts 围栏渲染为引用卡片

对应规格：SPEC-02（前端白名单按栈语言清单识别 `code-ref-ts`，清单经 `/api/testing/case-languages` 注入）。
准备：条目 test-cases.md 含一个 code-ref-ts 围栏（指向 .ts 文件的具名回调），项目根含对应 .ts 测试文件；操作：打开看板「测试用例」页签；预期：围栏渲染为引用卡片，头部含文件路径与方法名与语言标注 TS，正文展示服务端解析的方法切片（含紧邻注释与具名回调原文）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs",
  "method": "testTsFenceRendersCaseCard"
}
```

### SPEC-03 扩展名不重复

**SPEC-03 扩展名不重复**（REQ-20261218-011 修订为静态核对）：不同栈的 `extensions` 不能重复声明同一扩展名，重复即报错并指出冲突的两个栈——原「加载时检查」随动态加载取消，改由启动门禁按静态路由表逐项核对（三个栈的 extensions 都在路由装配的栈对象上，门禁跨语言比对），冲突在命令入口即暴露。

豁免专用用例：门禁失败路径（缺方法、版本不符、扩展名冲突）在静态路由下无法从测试注入——契约文件在真实仓库内、静态导入不可替换，伪造坏栈目录的注入面随动态加载取消（REQ-20261218-011 同口径处置 UC-02）；冲突比对随每次命令入口执行，通过路径由 SC-01（`loop prompt` 成功且无「内置栈目录不合规」输出）与既有命令用例全量回归守护，失败报错信息点名两个冲突栈的实现由改动现场与评审核对，不虚构红灯。

引用登记说明：按规格映射核验通道要求复用 SC-01 登记，不作为本规格失败路径的行为验证。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs",
  "method": "testCodeParserStackFilesRegistered"
}
```

### SPEC-04 TS 使用自己的围栏

**SPEC-04 TS 使用自己的围栏**：`.ts` 等文件登记在 `code-ref-ts` 下。页面入口与解析分派与 SPEC-02 共用 SC-05 同一用例，条目内另行登记引用以满足逐条映射。

##### SC-05 ts 围栏渲染为引用卡片（与 SPEC-02 共用）

对应规格：SPEC-04（`.ts` 文件登记在 code-ref-ts 下并可查看源码）/ SPEC-02。
说明：与 SC-05 同例——ts 围栏渲染并展示 TS 解析切片，即证明 TS 文件经自己的围栏登记与解析；`.ts` 扩展名按 TS 栈 extensions 分派的 CLI 佐证见 SC-02。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs",
  "method": "testTsFenceRendersCaseCard"
}
```

### SPEC-05 现有调用方改为调用 code-parser

**SPEC-05 现有调用方改为调用 code-parser**：`case-source.mjs` 的方法解析、`case-protection.mjs` 的已确认用例保护、`test-baseline.mjs` 的基线目录改为调用 `locate` / `listMethods` / `extensions`。JS 与 Swift 的行为与现状一致；TS 的已确认用例从此受保护。

##### SC-07 TS 已确认用例被改动后上报被拦

对应规格：SPEC-05（TS 用例保护生效，不再静默不拦截）。
准备：已计划条目以旧 js 围栏登记 .ts 具名用例，认领建立基线后在工作区改动该 .ts 用例正文；操作：真实 `atb report`（测试运行命令经 TAP 替身回放，ATB 真实解析）；预期：上报非 0 退出，反馈写明已确认用例被改动并给出恢复重报或交回分析出路（现状缺陷形态：TS 解析失败按「无法按用例区分」静默放行、退出码 0）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-case-protection-req-20261218-004.test.mjs",
  "method": "testTsConfirmedCaseModificationBlocked"
}
```

### SPEC-06 兼容已有登记

**SPEC-06 兼容已有登记**：现有条目里指向 `.ts` 文件的 `code-ref-js` 引用块继续有效，按 TS 解析，不要求迁移。SC-07 的场景正是旧 `code-ref-js` 围栏指向 .ts 文件的兼容路径（登记、解析、保护全链路），登记为 SPEC-06 的用例引用；页面渲染兼容另由护栏用例与既有回归守护，实现后必须保持绿。

##### SC-06-2 旧 js 围栏兼容路径经 TS 用例保护场景覆盖

对应规格：SPEC-06（旧 js 围栏指向 .ts 继续有效，按 TS 解析）。
说明：SC-07 的前置（旧 js 围栏登记 .ts 用例 → 认领 → 改动 .ts 用例被拦）即兼容路径本身，「继续有效」由该用例走通全链路佐证；页面渲染兼容由护栏 `testLegacyJsJavaFencesStillWork`（旧 js 围栏指向 .ts 仍渲染可运行卡片并按 TS 解析切片）与既有 `ts-cases-req-20261216-009.test.mjs`、`req-detail-testcase.test.mjs` 回归守护。护栏用例按口径不登记引用块（见上方处置第 3 条与「护栏用例」节）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-case-protection-req-20261218-004.test.mjs",
  "method": "testTsConfirmedCaseModificationBlocked"
}
```

### SPEC-07 方法找不到或不唯一

**SPEC-07 方法找不到或不唯一**：`locate` 返回原因，看板显示块级错误卡片，不影响同页其他用例卡。解析层样式见 SC-02，页面隔离见 SC-06。

##### SC-06 ts 围栏方法缺失块级报错

对应规格：SPEC-07（错误只影响当前块，同页其他卡片不受影响）。
准备：test-cases.md 同页含一个指向不存在方法的 ts 围栏与一个正常 js 围栏；操作：打开测试用例页签；预期：ts 块位置显示「未找到方法」块级错误并点名方法，js 卡片照常渲染可运行。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs",
  "method": "testTsFenceMissingMethodShowsBlockError"
}
```

## 护栏用例（不登记、不计红灯）

- `case-ref-ts-req-20261218-004.test.mjs · testLegacyJsJavaFencesStillWork`：旧 `code-ref-js` 围栏指向 .ts 文件仍渲染可运行卡片并按 TS 解析切片（SPEC-06）；`code-ref-java` 保留展示卡片、无运行按钮（栈清单暂无 Java parser 时的既有展示路径）；未登记后缀（python）按普通代码块渲染。当前即绿，实现后必须保持绿。
