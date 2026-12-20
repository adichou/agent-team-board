# REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言

- 状态：submitted（待人工接受）
- 创建：2026-12-18T08:24:44.187Z

## 描述

## 背景

有些 JavaScript 库依赖 TypeScript 工具或提供类型声明。当前 ATB 仅凭 typescript 依赖就会命中 TypeScript，导致使用 .mjs 的项目收到生成 .test.ts 的分析和开发指令。

## 痛点

项目无法在清单中明确声明 ATB 应使用的语言。具体表现：

- 一个用 .mjs 写源码和用例的 Node 项目，只因把 typescript 放进依赖（生成类型声明、类型检查），就会被 ATB 识别成 TypeScript 项目，AI 分析与 AI 开发收到的提示要求生成 .test.ts 文件。
- 自 BUG-20261217-017 起，这种项目新登记的 .mjs 用例还会在 `atb refine done` 被「项目识别为 TypeScript」拒绝，项目只能靠删掉 typescript 依赖才能继续用 ATB。
- ATB 本仓就是这种情况：清单声明 typescript 依赖，全仓用例都是 .mjs（dev 全量测试因此出现 50 例红灯，见 BUG-20261220-001 / BUG-20261220-002）。

希望的结果：项目在 package.json 里写一行声明，ATB 就按声明的语言路由；不写时保持现有自动检测。

## 规格

### 影响通道（先列全，再写规格）

项目语言（js / ts / swift）由语言路由统一识别（`scripts/lib/stack-support/lang-router.mjs` 的 `i_getLanguages`），下游所有读取方都会受显式声明影响。逐通道核对如下：

| 通道 | 现在怎么识别 | 本单后的用户可见结果 |
| --- | --- | --- |
| AI 分析领取 / AI 开发派发的提示词（`scripts/lib/litenvi-policy.mjs` 的 `i_litenviInstructions`、`i_applyLitenviPrompt`） | 经语言路由 | 技术栈标注与「TypeScript 生成约定」按声明给出（SPEC-01 / 02 / 05） |
| 分析回执的用例技术栈门槛（`scripts/lib/refine-verification.mjs` 的 `f_references`，BUG-20261217-017） | 经语言路由 | 声明 js 后 .mjs 用例放行，声明 ts 后拒绝（SPEC-01 / 02）；合回验证用同一函数，随之变化 |
| 分析 / 开发提示里的 lint 规则指引（`scripts/lib/eslint-policy.mjs` 的 `i_getLanguage`） | 经语言路由 | 声明 js 后按 JS 口径给 lint 指引 |
| 条目覆盖率提取（`scripts/lib/case-coverage.mjs` 的 `i_runCoverage`） | 经语言路由（只用「有没有识别出技术栈」这一步；选哪个栈跑由引用文件的扩展名决定） | 显式声明的项目照常识别出技术栈，不判「本栈不支持覆盖率」；.mjs 引用仍按 JS 栈、.ts 引用仍按 TS 栈运行（SPEC-08 / SC-15） |
| 定时任务（`scripts/lib/cron-tasks.mjs` 的 `f_executeRun`） | 经语言路由取 Node 系栈清单，逐栈跑覆盖率 | 声明 js 时只按 JS 栈跑（即使清单声明 typescript 依赖）；声明 ts 时多跑 TS 栈，缺 tsx 且未配置 TypeScript 测试命令时如实记「覆盖率测试未运行」（SPEC-09 / SC-13、SC-14） |
| 发布栈解析（`scripts/lib/build-publish.mjs` 的 `f_releaseStackOf`） | 经语言路由取命中栈，按主栈优先序回退取第一个带发布能力的栈 | 声明 js / ts 的项目都解析出发布栈、走 npm 通道，不出现「当前技术栈未配置发布」；js 与 ts 两栈的打包命令、上架目标、清单读取相同，结果不随声明变化（SPEC-10 / SC-16） |
| 设置页「测试运行器」分区的技术栈识别（`scripts/server.mjs` 的 `f_detectTaskStacks`） | **自己读 package.json，不经语言路由** | 纳入本单：同样先认显式声明，再回落自动检测（SPEC-07 / SC-09 ～ SC-12） |

依赖库调试面板（`scripts/lib/dep-debug.mjs`）的 stacks 只区分 node / swiftpm 两种清单来源，不区分 js 与 ts，不受本单影响。

本轮没有新增或改动的可点击控件；界面只有设置页既有配置项的显隐与「已识别技术栈」提示行的文字随声明变化，见「界面设计」。

本仓自身也是受影响对象：本仓用 .mjs 写全部源码与用例，只因清单声明 typescript 依赖被识别成 TypeScript。人工已确认本仓 package.json 随本单加上声明（SPEC-11），BUG-20261220-001 / BUG-20261220-002（本仓 .mjs 既有用例被门槛拒绝）要等本单合回、本仓声明落地后才能解除。

### 正常流程

### SPEC-01 显式声明 js

前置环境：Node.js 项目根 package.json 写有 `"atb": { "language": "js" }`（dependencies / devDependencies 是否声明 typescript 均可）。用户操作或系统触发：任何读取项目语言的入口——AI 分析领取（`atb refine next`）与回执核验（`atb refine done`）、AI 开发派发提示与上报核验、语言能力路由。预期结果：语言路由只命中 js（不再因 typescript 依赖同时命中 ts），项目按 JS 路由——领取与派发提示的技术栈只标注 Node.js，不出现「TypeScript 生成约定」与 .test.ts 命名提示；本轮新登记的 .js / .mjs / .cjs 用例不再被「项目识别为 TypeScript」拒绝；定时任务只按 JS 栈跑（SPEC-09）。

##### SC-01 显式 js 时领取提示不再带 TypeScript

前置数据：清单声明 litenvi-node 与 typescript 依赖、`atb.language` 为 "js"。操作：模拟 Agent 执行 `atb refine next --by refine-1 --json`。预期：输出不含「TypeScript 生成约定」；技术栈标注不含 TypeScript。独立观测：命令输出全文。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitJsRoutesAsNodeOnly"}
```

##### SC-02 显式 js 时新登记 mjs 用例被 refine done 接受

前置数据：同 SC-01，另有具名红灯样例 scripts/tests/bin/tasks/sample.test.mjs，条目 test-cases.md 用 code-ref-js 引用它。操作：写文档后 `atb refine done`（node --test 在命令边界回答断言失败 TAP，ESLint 用仓库真实配置检查样例）。预期：退出码 0；输出不含样例文件的技术栈不一致报错。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitJsAcceptsMjsCases"}
```

### SPEC-02 显式声明 ts

前置环境：Node.js 项目根 package.json 写有 `"atb": { "language": "ts" }`（未声明 typescript 依赖也可以）。用户操作或系统触发：同 SPEC-01 的各入口。预期结果：语言路由命中 js 与 ts 两个栈（与自动识别到 typescript 依赖时相同——TypeScript 项目同时是 Node.js 项目），项目按 TS 路由——提示的技术栈含 TypeScript 并附「TypeScript 生成约定」（测试用例 .test.ts 命名）；本轮新登记的 .js / .mjs / .cjs 用例被拒绝，错误点名该文件并提示改用 .test.ts；定时任务多跑一路 TS 栈（SPEC-09）。

##### SC-03 显式 ts 时领取提示带 TypeScript 生成约定

前置数据：清单声明 litenvi-node、去掉 typescript 依赖、`atb.language` 为 "ts"。操作：`atb refine next`。预期：输出含「TypeScript 生成约定」；技术栈标注含 TypeScript。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitTsRoutesAsTypeScript"}
```

##### SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test.ts

前置数据：同 SC-03 并登记 .mjs 样例引用。操作：`atb refine done`。预期：退出码非 0；错误点名 sample.test.mjs；错误含 .test.ts。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitTsRejectsMjsCases"}
```

### SPEC-03 无声明时沿用自动检测

前置环境：package.json 没有 atb 字段，或 atb 里没有 language。用户操作或系统触发：同 SPEC-01 的各入口。预期结果：与改动前完全一致——根目录有 package.json 识别为 JS，清单声明 typescript 依赖时同时识别为 TS，有 Package.swift / .xcodeproj / .xcworkspace 时识别为 Swift。

##### SC-00 无声明时沿用自动检测

豁免专用用例：无声明沿用既有自动检测，属护栏行为，不登记新红灯用例；现有用例 scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs 与 scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs 已锁定「清单声明 typescript 即识别为 TS」的自动检测结果，开发后应保持绿灯；无声明的项目设置页提示行不写来源片段（SPEC-07）、定时任务仍按自动识别的栈逐栈跑（SPEC-09），同属护栏。

### 异常流程

### SPEC-04 非法声明提示字段路径与允许值

前置环境：package.json 的 atb 不是对象，或 atb.language 不是 "js" / "ts"（大小写不同的写法、空串、数字、数组、对象都算非法）。用户操作或系统触发：`atb refine next`。预期结果：领取输出含一句提示，点名字段路径 atb.language 并写出允许值 js、ts（形如「允许值：js、ts」）；语言识别按「无声明」回落到原有自动检测，领取照常进行。提示只在 `atb refine next` 的领取输出里给出一次；`atb refine done` 回执侧对非法声明同样回落自动检测，不拒绝完成、也不重复提示（人工已确认）。设置页技术栈识别对非法声明同样回落自动检测、不报错、不写来源提示（SPEC-07）。

##### SC-05 语言值非法时领取提示字段路径与允许值

前置数据：清单声明 typescript 依赖，`atb.language` 为 "python"。操作：`atb refine next`。预期：输出含 atb.language；同一句提示写出允许值 js、ts。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testInvalidLanguageValueIsReported"}
```

##### SC-06 atb 不是对象时领取提示字段路径与允许值

前置数据：atb 为字符串 "js"。操作：`atb refine next`。预期：输出含 atb 或 atb.language；同一句提示写出允许值 js、ts。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testNonObjectAtbIsReported"}
```

### 其他约束

### SPEC-05 显式声明不影响 Swift 识别

前置环境：package.json 写有 `"atb": { "language": "js" }`，项目根另有 Package.swift（或 .xcodeproj / .xcworkspace）。用户操作或系统触发：`atb refine next`。预期结果：技术栈标注同时含 Node.js 与 Swift，不含 TypeScript，也不出现「TypeScript 生成约定」——声明只决定 Node.js 侧用 js 还是 ts。

##### SC-07 显式 js 不影响 Swift 识别

前置数据：`atb.language` 为 "js" 且保留 typescript 依赖，项目根另有 Package.swift。操作：`atb refine next`。预期：技术栈标注含 Swift；输出不含「TypeScript 生成约定」。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitJsKeepsSwift"}
```

### SPEC-06 文档化两种声明写法

前置环境：随仓库分发的技术栈接入指南 skills/references/stack-support.md。用户操作或系统触发：读取该指南（`atb refine next` 等命令入口会把它刷新到看板运行时技能目录 agent-team-board/runtime/skills/references/）。预期结果：指南同时写明 `"language": "js"` 与 `"language": "ts"` 两种写法，并说明不写时的自动检测规则。

##### SC-08 技术栈接入指南写明两种显式声明写法

前置数据：无 atb 声明，项目根带仓库 skills 目录。操作：`atb refine next`（命令入口先刷新运行时技能）后读取 agent-team-board/runtime/skills/references/stack-support.md。预期：文件已刷新；同时含 "language": "js" 与 "language": "ts"。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testStackSupportGuideDocumentsDeclaration"}
```

### SPEC-07 设置页技术栈识别认显式声明并写明来源

前置环境：Node.js 项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }`，人工在看板打开设置页「任务流程」。用户操作或系统触发：页面读取任务设置（`GET /api/tasks/settings`，`scripts/server.mjs` 的 `f_detectTaskStacks` 现算返回 stacks）。预期结果：识别结果先看显式声明——声明 js 时 stacks 为 `["node"]`（即使声明了 typescript 依赖也不含 typescript），声明 ts 时为 `["node", "typescript"]`（即使没有 typescript 依赖）；Swift 工程文件的识别不变。设置页「测试运行器」分区按 stacks 显隐：声明 js 时不显示「TypeScript 测试命令」，提示行「已识别技术栈」只写 Node；声明 ts 时显示该命令，提示含 TypeScript。识别结果来自显式声明时，提示行在技术栈清单后追加固定片段「（来自 package.json 显式声明）」，英文界面显示「(declared in package.json)」——片段作为一条静态词条登记进 scripts/web/i18n.js，中英文同步。没有声明或声明非法时，沿用原来的「按 typescript 依赖识别」，提示行不写来源片段。

##### SC-09 显式 js 时设置读取不再识别 typescript

前置数据：/mock/project/package.json 声明 typescript 依赖、`atb.language` 为 "js"。操作：`GET /api/tasks/settings`。预期：状态 200；stacks 为 ["node"]。独立观测：接口响应。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitJsSettingsStacksOmitTypeScript"}
```

##### SC-10 显式 ts 时设置读取识别 typescript

前置数据：清单无 typescript 依赖、`atb.language` 为 "ts"。操作：`GET /api/tasks/settings`。预期：状态 200；stacks 为 ["node", "typescript"]。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitTsSettingsStacksIncludeTypeScript"}
```

##### SC-11 显式 js 时设置页不显示 TypeScript 测试命令

前置数据：同 SC-09。操作：打开设置页「任务流程」。预期：「测试运行器」分区可见；`#trtTsTestCommand` 不渲染；`#trtStackHint` 含「已识别技术栈」与 Node，不含 TypeScript。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitJsSettingsPageHidesTsCommand"}
```

##### SC-12 显式 ts 时设置页显示 TypeScript 测试命令

前置数据：同 SC-10。操作：打开设置页「任务流程」。预期：「测试运行器」分区可见；`#trtTsTestCommand` 可见；`#trtStackHint` 含「已识别技术栈」与 TypeScript。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitTsSettingsPageShowsTsCommand"}
```

##### SC-17 显式 js 时设置页提示行写明来自显式声明

前置数据：同 SC-09。操作：打开设置页「任务流程」。预期：`#trtStackHint` 含「已识别技术栈」与「来自 package.json 显式声明」，不含 TypeScript。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitJsSettingsHintNamesDeclarationSource"}
```

##### SC-18 显式 ts 时设置页提示行写明来自显式声明

前置数据：同 SC-10。操作：打开设置页「任务流程」。预期：`#trtStackHint` 含 TypeScript 与「来自 package.json 显式声明」。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitTsSettingsHintNamesDeclarationSource"}
```

##### SC-19 来源提示的中英文案在界面词典同步

前置数据：同 SC-09。操作：打开设置页「任务流程」后读取页面加载的界面词典（scripts/web/i18n.js 的静态英文词典）。预期：词典有词条「（来自 package.json 显式声明）」，译文与中文不同并写明 package.json。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testDeclarationSourceHintHasEnglishEntry"}
```

### SPEC-08 条目覆盖率提取随声明项目照常识别

前置环境：项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }`，条目 test-cases.md 登记了用例引用。用户操作或系统触发：在条目详情生成覆盖率（`POST /api/testing/case-coverage`）。预期结果：显式声明的项目被识别出技术栈，不判「本栈不支持覆盖率」；每个引用按被引文件的扩展名选栈运行（.mjs / .js 引用走 JS 栈，.ts 引用走 TS 栈），与声明无关；覆盖率表提取、报告生成与不声明时一致。说明：这一处只把路由结果用于「有没有识别出技术栈」这道门，路由结果变化后用户可见结果不变，专用用例是回归守护（实现前后都应为绿）。

##### SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈

前置数据：/mock/project/package.json 声明 typescript 与 tsx 依赖、`atb.language` 为 "js"，条目只登记一个 code-ref-js 引用（scripts/tests/demo.test.mjs 的 passCase）；node 覆盖率调用在命令边界装配为通过输出（TAP + 覆盖率表）。操作：`POST /api/testing/case-coverage`。预期：状态 200、coverage.ok 为 true；node 命令账本恰一次覆盖率调用，实参含被引 .mjs 文件且不带 tsx；coverage-report.md 落盘并保留覆盖率表。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs", "method": "testCoverageExtractionFollowsDeclaredProject"}
```

### SPEC-09 定时任务按声明的语言逐栈跑覆盖率

前置环境：项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }`，看板有一条启用的定时任务。用户操作或系统触发：任务页点「立即运行」（或定时到期自动运行），`scripts/lib/cron-tasks.mjs` 的 `f_executeRun` 经语言路由取 Node 系栈清单，逐栈取覆盖率运行方式并执行。预期结果：声明 js 时 Node 系栈只有 JS 一栈——静态检查段照常执行，覆盖率测试段只跑一次 JS 栈命令（不带 tsx），清单即使声明 typescript 依赖、没有 tsx 也不再出现「覆盖率测试未运行：缺少 tsx 加载器」，运行整体成功；声明 ts 时多跑一路 TS 栈——TS 栈按既有口径取运行器（任务设置的 TypeScript 测试命令优先，其次清单声明 tsx），都取不到时不拿 JS 栈顶替，运行按失败收尾，摘要为「覆盖率测试未运行：缺少 tsx 加载器…」，测试段记未执行，不自动提 Bug。

##### SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率

前置数据：一条启用的定时任务；/mock/project/package.json 带 lint 脚本、声明 typescript 依赖、`atb.language` 为 "js"，未声明 tsx、未配置 TypeScript 测试命令；npm 与 node 命令替身回应通过；时钟不推进。操作：任务行点「立即运行」，等运行落终态。预期：运行状态 ok；摘要不含「覆盖率测试未运行」；node 命令账本恰一次调用且实参不含 tsx；测试段记通过。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs", "method": "testCronExplicitJsRunsJsStackOnly"}
```

##### SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx

前置数据：一条启用的定时任务；清单带 lint 脚本、无 typescript 依赖、`atb.language` 为 "ts"，未声明 tsx、未配置 TypeScript 测试命令；命令替身与时钟同 SC-13。操作：任务行点「立即运行」，等运行落终态。预期：运行状态 failed；摘要含「覆盖率测试未运行」并点名 tsx；node 命令账本没有任何调用；不产生 Bug。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs", "method": "testCronExplicitTsRunsTsStack"}
```

### SPEC-10 发布栈解析不因声明丢失发布能力

前置环境：项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }` 并配置了 npm 发布（name 与 publishConfig.registry）。用户操作或系统触发：从版本计划一键发布，`scripts/lib/build-publish.mjs` 的 `f_releaseStackOf` 取命中栈里第一个带发布能力的栈，供打包命令、上架目标与清单读取使用。预期结果：声明 js / ts 的项目都解析出发布栈，上架目标为 npm，不出现「当前技术栈未配置发布，无法发布」，十三步照常执行。说明：js 与 ts 两栈的打包命令（npm pack）、上架目标（npm）、清单读取完全相同，路由结果变化后用户可见结果不变，专用用例是回归守护（实现前后都应为绿）。

##### SC-16 显式 ts 的项目发布栈解析照常走 npm 通道

前置数据：清单带 publishConfig.registry 与 `atb.language` 为 "ts"（无 typescript 依赖）并提交进 main / dev，发布文档、版本计划草稿与已合入条目齐备；npm 与 git 推送在命令边界打桩。操作：创建发布运行并启动，等运行收尾。预期：错误信息不含「当前技术栈未配置发布」；动作清单至少一步已执行；运行状态 succeeded。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs", "method": "testReleaseStackResolvesForDeclaredProject"}
```

### SPEC-11 本仓 package.json 显式声明 ATB 项目语言为 js

前置环境：本仓（agent-team-board）全部源码与用例都是 .mjs，清单因类型检查声明 typescript 依赖。用户操作或系统触发：本单开发时在本仓 package.json 加上 `"atb": { "language": "js" }`；之后任何读取本仓项目语言的入口（AI 分析领取与回执、AI 开发派发、设置页技术栈识别、定时任务）。预期结果：ATB 按 JS 路由本仓——`atb refine next` 不再带「TypeScript 生成约定」，新登记的 .mjs 用例不再被「项目识别为 TypeScript」拒绝，设置页「已识别技术栈」只写 Node 并写明来自显式声明；typescript 依赖保留不动（声明语言只影响 ATB 的路由，不影响类型检查）；定时任务不再多跑一路 TS 栈（本仓未声明 tsx）。本仓既有 .mjs 用例红灯的解除由 BUG-20261220-001 / BUG-20261220-002 验收，不在本单重复登记。

##### SC-20 本仓清单显式声明 ATB 项目语言为 js

前置数据：本仓 package.json。操作：读取清单的 atb 字段与依赖分组。预期：atb 是对象且 atb.language 为 "js"；dependencies / devDependencies 仍含 typescript。独立观测：清单文件内容。

```code-ref-js
{"path": "scripts/tests/config/package.test.mjs", "method": "test_本仓清单显式声明_ATB_项目语言为_js"}
```

### 验收条件

- 清单写 `"atb": { "language": "js" }` 且声明 typescript 依赖：`atb refine next` 输出不含「TypeScript 生成约定」，新登记 .mjs 用例的 `atb refine done` 退出码 0（SC-01 / SC-02）。
- 清单写 `"atb": { "language": "ts" }` 且无 typescript 依赖：领取输出含「TypeScript 生成约定」，新登记 .mjs 用例被拒并提示 .test.ts（SC-03 / SC-04）。
- 非法声明：领取输出点名 atb.language 与允许值 js、ts（SC-05 / SC-06）。
- 声明 js 的混合项目仍识别出 Swift（SC-07）；技术栈接入指南写明两种写法（SC-08）。
- 无声明项目行为不变（SC-00 护栏，现有用例保持绿灯）。
- 设置页：声明 js 时接口 stacks 为 ["node"] 且页面不显示 TypeScript 测试命令；声明 ts 时 stacks 含 typescript 且页面显示该命令（SC-09 ～ SC-12）；两种声明下提示行都写明「来自 package.json 显式声明」且中英文案同步（SC-17 ～ SC-19）。
- 下游三处：定时任务按声明的语言逐栈跑覆盖率（SC-13 / SC-14）；条目覆盖率提取与发布栈解析对显式声明的项目照常工作、结果不随声明变化（SC-15 / SC-16，回归守护）。
- 本仓清单写有 `"atb": { "language": "js" }` 且保留 typescript 依赖（SC-20）。

### 界面设计

只涉及设置页「任务流程」里已有的「测试运行器」分区：不新增控件，不新增配置项；变化有两处——既有配置项的显隐随声明变化（REQ-20261218-001 已建的分区的既有能力），以及提示行 `#trtStackHint` 在识别结果来自显式声明时追加来源片段。样式沿用设置页现有的分区卡片（白底卡片、蓝色小字提示行、纵向排列的「测试目录」与「TypeScript 测试命令」字段）。

- 布局：分区结构不变——标题、说明、提示行 `#trtStackHint`（「已识别技术栈：…」）、测试目录、按栈显隐的配置项。
- 正常状态：声明 js 的项目，提示行写「已识别技术栈：Node（来自 package.json 显式声明）」，只有测试目录（有 Swift 工程文件时另有 Swift target），不显示「TypeScript 测试命令」；声明 ts 的项目，提示行写「已识别技术栈：Node、TypeScript（来自 package.json 显式声明）」，显示「TypeScript 测试命令」。英文界面下来源片段显示「(declared in package.json)」（词条登记在 scripts/web/i18n.js 的静态英文词典，中文原文为键）。
- 无声明：提示行与改动前逐字相同，不写来源片段。
- 异常状态：声明非法（值不是 js / ts，或 atb 不是对象）时设置页不报错，提示行与显隐按自动检测结果显示、不写来源片段；对声明的提示只在 `atb refine next` 的领取输出里给出（SPEC-04）。
- 交互：「保存」沿用现有流程，只提交显示出来的字段；成功时状态栏显示「已保存测试运行器设置」，输入改动时显示「有未保存的更改」，失败时保留输入可重试——本单不改这些交互。
- 恢复与继续：来源提示只说明识别结果的来处，不是错误状态，不需要用户处理；想让 ATB 改回自动检测，删掉清单里的 atb 声明后刷新设置页即可。

#### 界面展示

可交互演示见 [ui-demo.html](./ui-demo.html)：可切换「声明 js（有 typescript 依赖）」「声明 ts（无 typescript 依赖）」「不声明」「声明非法」四种项目清单形态，查看「已识别技术栈」提示行与 TypeScript 测试命令的显隐，并可切换中英文查看来源提示的两种文案。

### 人工已确认的口径

- **红灯用例的放行方式**：本仓被识别为 TypeScript，新登记用例必须是 `.test.ts`；本机 Node v22.12.0 不加载 .ts，`refine done` 的裸 `node --test` 核验报 `ERR_UNKNOWN_FILE_EXTENSION`。人工确认：本单允许用 `--no-red-tests --reason` 声明完成分析，人工核对后移入计划，用例文件保留、开发阶段跑绿；许可仅限本单。
- **非法声明在回执侧不提示**（第 2 轮 u1）：`atb refine done` 对非法声明同样回落自动检测、不拒绝、不提示；提示只在领取输出里给一次，维持原设计。
- **下游三处单独写用例**（第 2 轮 u2）：覆盖率提取、定时任务、发布栈解析各自补规格与专用用例（SPEC-08 / 09 / 10）。
- **设置页写明来源**（第 2 轮 u3）：「已识别技术栈」提示行写明「来自 package.json 显式声明」，补规格、界面用例与中英文案（SPEC-07 的 SC-17 ～ SC-19）。
- **本仓清单随本单加声明**（Q4 定稿）：本仓 package.json 随本单加上 `"atb": { "language": "js" }`（SPEC-11）。
- **设置页技术栈识别纳入本单**：见 SPEC-07。
- **非法声明**：按「提示并回落自动检测」处理，领取照常进行；语言值大小写敏感，只接受小写 js / ts。

### 与同主题 Bug 单的分工

本单与 BUG-20261220-001 / BUG-20261220-002 的分工：那两张单处理「本仓被误识别为 TS 导致既有 .mjs 用例红灯」。本单新增显式声明能力并在本仓清单落地声明（SPEC-11），不修改 BUG-20261217-017 的判定口径；两张 Bug 单的修复并入并依赖本单合回，本仓既有用例恢复绿灯由它们验收，本单不重复登记。

## 验收标准

- [x] 规格、用例与红灯用例已补全（见 test-cases.md，共 20 例：18 例红灯 + 2 例回归守护）；红灯核验按人工确认的口径以 --no-red-tests 声明
