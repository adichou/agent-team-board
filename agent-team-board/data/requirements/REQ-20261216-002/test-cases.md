# 测试用例 — REQ-20261216-002 新增技术栈支持指导文档：如何接入一门新语言（TS / Java / Swift）

本单交付物是文档（`skills/references/stack-support.md`）与 AGENTS.md 入口链接，不改源码行为。
分析阶段未登记红灯用例；以下 12 条为开发阶段新增的交付守护用例（对照
`test-writing-skill-req-20261214-006` 先例：经模拟 npm 生成的真实分发包读交付原文断言），
写出即绿，已按 code-ref-js 引用块登记到各规格条目下。

**用例统计**：共 12 条（SC-01～SC-12），全部为开发阶段新增；实跑 12 条通过 12 条、失败 0 条
（2026-12-16，`node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| SC-01 | 指南随分发包交付 | P1 | 通过 |
| SC-02 | 指南讲清三层接入模型 | P1 | 通过 |
| SC-03 | 指南给出第③层接入清单 | P1 | 通过 |
| SC-04 | 指南单独讲覆盖率运行 | P1 | 通过 |
| SC-05 | 指南给出 TS、Java、Swift 现状差距 | P1 | 通过 |
| SC-06 | 指南以 TS 说明测试目录与运行器的区别 | P1 | 通过 |
| SC-07 | 指南提供 Swift 测试场景清单 | P1 | 通过 |
| SC-08 | 指南沉淀 Swift 接入教训 | P2 | 通过 |
| SC-09 | 指南写明流程约束 | P2 | 通过 |
| SC-10 | AGENTS.md 对照表有指南入口链接 | P1 | 通过 |
| SC-11 | 指南讲发布流程按技术栈的差异 | P1 | 通过 |
| SC-12 | 指南引用的源码路径与函数名真实存在 | P1 | 通过 |

### SPEC-01 新增指导文档

规格原文：新增指导文档。 在 `skills/references/` 下新增一份 Markdown 文档（文件名由开发阶段
确定，建议 `stack-support.md`），内容通俗易懂，遵循通俗文档指引。

守护 `skills/references/stack-support.md` 的交付与可发现性。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportDocDelivered"}
```

##### SC-01 指南随分发包交付

- 输入：模拟 npm pack 生成的分发包原文。
- 预期：包内存在 `skills/references/stack-support.md`，标题正确，文档开头注明每接入一门语言须同步更新本文。

### SPEC-01-1 讲清三个层次

规格原文：讲清三个层次。 说明接入分三层：① 只走 V1（不引入 litenvi，不改 ATB 源码，项目根写
技术栈对照表，可选加 `skills/atb-*-ext/SKILL.md` 扩展）；② 能在看板跑测试（确认复验、合回验证
按扩展名选运行器）；③ 完整 V2（红灯核验、登记检查、合回验证、全量验证全闭环，前提是该语言有
litenvi 实现）。

守护指南第一节的三层模型与「只改对照表只对 V1 成立」的边界说明。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportExplainsThreeLayers"}
```

##### SC-02 指南讲清三层接入模型

- 输入：包内指南正文。
- 预期：写明①只走 V1 不改源码、②按扩展名选运行器、③前提是该语言有 litenvi 实现；写明「只改这张表」只对 V1 成立；写明 V1/V2 判定在 `litenvi-policy.mjs`（人工指定优先、回落清单推导）。

### SPEC-01-2 给出第 ③ 层的接入清单

规格原文：给出第 ③ 层的接入清单。 按环节列出要改的源码文件和技能文件：

守护指南第二节按环节列出的文件清单。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportListsLayer3Checklist"}
```

##### SC-03 指南给出第③层接入清单

- 输入：包内指南正文。
- 预期：按「识别与路由 / 用例引用与核验 / 登记与全量」列全——围栏正则六处文件、前端 `case-ref.js` 白名单不一致、`case-source.mjs` 扩展名表、`swift-cases.mjs` 样板模块、`commit-store.mjs`、`batch.mjs`、`confirm-store.mjs`、`task-settings.mjs`、`i18n.js`；写明基线与用例保护不扩则新语言不受保护。

### SPEC-01-3 单独讲覆盖率运行

规格原文：单独讲覆盖率运行。 说明 `case-coverage.mjs` 的 `i_runCoverage` 目前只有 Node 一种实现，
各环节（运行范围、执行命令、用例统计、覆盖率表、新增行计算）如何依赖 Node；只有非 JS 引用的条目
会报「没有 code-ref-js 引用，无法确定覆盖率运行范围」；`testing-evidence.mjs` 的覆盖率证据一侧是
语言中立的；每日定时测试要求 `npm` 脚本。给出接入新语言时覆盖率要做的几步（选行覆盖数据来源、
拆壳与适配器、运行范围读全部语言围栏、注释掩码按语言参数化、如实标注边界）。

守护指南第三节。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportExplainsCoverageRun"}
```

##### SC-04 指南单独讲覆盖率运行

- 输入：包内指南正文。
- 预期：写明 `i_runCoverage` 只有 Node 实现、五个环节、无 JS 引用条目的报错原文、`testing-evidence.mjs` 证据语言中立、定时任务缺 npm 脚本判失败提 Bug，以及接入五步齐全。

### SPEC-01-4 给出 TS、Java、Swift 的现状差距

规格原文：给出 TS、Java、Swift 的现状差距。 TS 走 Node 运行器和 ESLint，但 `case-source.mjs` 的
JS 扩展名不含 `.ts`；Java 没有 litenvi 实现，目前只能到第 ② 层，`case-source.mjs` 已有 Java 方法
扫描但没有 `code-ref-java` 围栏；SwiftPM 已接入部分 Swift 执行入口，覆盖率和发布流程仍有缺口。
仅有 Xcode 工程且没有 SwiftPM 清单的项目，在当前确认复验中可能被跳过。具体入口见下方清单。

守护指南第四节。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportExplainsLanguageGaps"}
```

##### SC-05 指南给出 TS、Java、Swift 现状差距

- 输入：包内指南正文。
- 预期：TS 一节写明扩展名表不含 `.ts`；Java 一节写明没有 litenvi 实现、缺 `code-ref-java` 后端围栏；Swift 一节写明已接入部分入口、覆盖率等仍有缺口；写明仅 Xcode 工程项目在确认复验被跳过。

### SPEC-01-4a 用 TypeScript 说明测试目录与运行器的区别

规格原文：用 TypeScript 说明测试目录与运行器的区别。 以 idiom-defense 为例，设置里的测试目录
（如 `tests`）仅声明文件范围。当前关联复验没有 `.ts` 运行分支，单用例执行也未自动加载 `tsx`。
调用 `npm test` 的流程可以使用项目脚本中的 `node --import tsx --test`。指南应分别列明发现、
用例登记、单条运行、关联复验、合回及失败重跑的支持状态，并引用
[REQ-20261216-009](../REQ-20261216-009/README.md) 跟踪 TypeScript 执行链路接入。

守护指南第四节 TS 小节的支持状态表与跟踪条目引用。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportExplainsTsDirectoryVsRunner"}
```

##### SC-06 指南以 TS 说明测试目录与运行器的区别

- 输入：包内指南正文与仓库跟踪条目。
- 预期：写明测试目录仅声明文件范围、关联复验没有 `.ts` 运行分支、单用例未自动加载 tsx、全量可用项目脚本 `node --import tsx --test`；支持状态覆盖发现、用例登记、单条运行、关联复验、覆盖率等环节；引用 REQ-20261216-009 且其 README 在仓库存在。

### SPEC-01-5 提供测试场景清单

规格原文：提供测试场景清单。 逐项记录 Swift 当前执行命令和覆盖率支持情况，并引用
[REQ-20261216-012](../REQ-20261216-012/README.md) 跟踪全链路接入。

守护指南第五节的七场景表。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportHasSwiftScenarioChecklist"}
```

##### SC-07 指南提供 Swift 测试场景清单

- 输入：包内指南正文与仓库跟踪条目。
- 预期：七类场景（红灯核验、看板手动运行、确认复验、合回前后验证、批次全量、覆盖率与测试报告、定时与发布前验证）逐项齐全；引用 REQ-20261216-012 且其 README 在仓库存在。

### SPEC-01-6 沉淀 Swift 接入后的教训

规格原文：沉淀 Swift 接入后的教训。 先用真实工具链核对命令语义（`--filter` 形态，
BUG-20261215-015）；清单解析别用宽正则（嵌套 `.product(name:)`，BUG-20261215-017）；技能里别引用
没随插件分发的技能（`ut-swift`，BUG-20261215-016）。

守护指南第六节。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportRecordsSwiftLessons"}
```

##### SC-08 指南沉淀 Swift 接入教训

- 输入：包内指南正文。
- 预期：三条教训齐全且各带 Bug 编号——命令语义（BUG-20261215-015）、清单解析宽正则（BUG-20261215-017）、未分发的技能引用（BUG-20261215-016）。

### SPEC-01-7 写明流程约束

规格原文：写明流程约束。 源码改动要先 `/req` 登记、人工接受并移入计划、`atb claim` 认领后在
独立工作区开发；接入用 TDD，并找一个该语言的真实项目做端到端验收。

守护指南第七节。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportStatesProcessConstraints"}
```

##### SC-09 指南写明流程约束

- 输入：包内指南正文。
- 预期：写明登记 → 人工接受 → 移入计划 → claim → 独立工作区开发；写明接入用 TDD、找该语言真实项目端到端验收。

### SPEC-01-8 文档有入口

规格原文：文档有入口。 从 `AGENTS.md` 技术栈对照表处加链接指向新文档，让人能找到它。

守护仓库根 `AGENTS.md` 的入口链接（不入 npm 包，从仓库工作区读取）。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testAgentsTechTableLinksStackSupport"}
```

##### SC-10 AGENTS.md 对照表有指南入口链接

- 输入：仓库根 `AGENTS.md` 原文与分发包。
- 预期：「当前技术栈对照表」段落链接 `./skills/references/stack-support.md`，且指南随分发包交付（链接目标真实可找到）。

### SPEC-01-10 单独讲版本计划的发布流程在不同技术栈上的差异，并附整改清单

规格原文：单独讲版本计划的发布流程在不同技术栈上的差异，并附整改清单。 发布动作清单的十三个步骤
顺序对所有项目一样，但每一步「实际做什么」是按「JS（Node）项目 + dev/main 双分支 + 文档平铺在
仓库根」这一种形态写死的；换成 TS、Swift、Java 等项目，多数步骤会静默跳过或直接报错。文档要按
JS / TS / Swift / Java 分别写明「哪些步骤能用、哪些被跳过、哪些会报错」，依据是条目目录下的整改
清单 [stack-remediation.md](./stack-remediation.md)。该清单按模块列出源码里每一处写死的假设
（文件路径:行号、假设内容、影响方式、整改方向），供后续做技术栈扩展时逐项分析；文档开发时须逐项
与源码复核，清单有遗漏就补进清单，不在本单改源码。

守护指南第八节的发布差异表与清单链接。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportExplainsReleaseDiffs"}
```

##### SC-11 指南讲发布流程按技术栈的差异

- 输入：包内指南正文与条目整改清单。
- 预期：写明十三步顺序一致、实现按「JS + dev/main + 根目录文档」写死；按 JS / TS / Swift / Java 分列各步可用情况；写明 TS 今天就能完整发布、SwiftPM 与 Java 第①步报错；链接 `stack-remediation.md` 且清单在仓库存在。

### SPEC-01-9 内容以源码为准

规格原文：内容以源码为准。 文档里引用的函数名、文件名、行为描述逐项与当前源码核对；发现文档要写
的内容与源码不一致时按源码现状写，差异另登记 Bug，本单不改源码。

守护指南引用的路径与函数名真实存在（机器可核对的部分；行为描述由开发阶段人工逐项核对，见 design.md 核对记录）。

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportReferencesRealSource"}
```

##### SC-12 指南引用的源码路径与函数名真实存在

- 输入：包内指南正文、包内源码与仓库工作区。
- 预期：指南提到的 `scripts/`、`skills/` 路径在仓库都存在；lib / web / 技能路径随分发包分发（`*-ext` 为项目扩展不入包）；抽核的 14 个函数名在对应源码文件中能找到。
