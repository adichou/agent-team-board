# REQ-20261216-002 新增技术栈支持指导文档：如何接入一门新语言（TS / Java / Swift）

- 状态：submitted（待人工接受）
- 创建：2026-12-15T16:24:30.536Z

## 描述

在 `skills/references/` 下新增一份指导文档，讲清 ATB 接入一门新语言技术栈要动哪些环节：V1 / V2 分层、识别与路由、用例引用与核验、登记与合回验证、全量验证、覆盖率运行，以及 TS、Java、Swift 的现状差距与 Swift 接入后的教训。

## 背景

ATB 目前只对 Node（JS）和 Swift 两个技术栈有完整的 V2（litenvi 测试驱动）支持。Swift 是按 REQ-20261215-002 接入的，之后又用 BUG-20261215-015、BUG-20261215-017 修了测试目标名推导和过滤实参，BUG-20261215-016 修了技能引用未分发的问题。

「接入一门语言要改哪些地方」这些知识目前散落在十几个源码文件的头注释和 REQ-20261215-002 的设计文档里，没有一份面向后续接入者的完整说明。根 `AGENTS.md` 只有一张技术栈对照表，写着「换用或新增其他语言时，只改这张表，规则不动」，这句话只对 V1（不引入 litenvi）成立，容易让人误以为接入任何语言都不用改源码。

## 痛点

- **不知道要改哪里**：想接 TS 或 Java 时，要重新翻 `litenvi-policy.mjs`、`case-source.mjs`、`refine-verification.mjs`、`worktree-verification.mjs`、`case-registration.mjs`、`batch.mjs`、`confirm-store.mjs`、`case-coverage.mjs` 等文件才能拼出全貌，容易漏环节。漏掉的环节不会报错，而是静默按 JS 处理或静默跳过。
- **分不清「不改源码」和「要改源码」的边界**：多数语言只需要在项目里写对照表就能走 V1，做到 Swift 那样才需要改 ATB 源码，这个分层没有文档说明。
- **重踩已知的坑**：Swift 接入时踩过的问题（没用真实工具链核对命令语义、清单解析正则过宽、技能引用了未随插件分发的技能）没有沉淀，下一门语言大概率再踩一次。

## 规格

### 正常流程

1. **SPEC-01 新增指导文档。** 在 `skills/references/` 下新增一份 Markdown 文档（文件名由开发阶段确定，建议 `stack-support.md`），内容通俗易懂，遵循通俗文档指引。
   - **SPEC-01-1 讲清三个层次。** 说明接入分三层：① 只走 V1（不引入 litenvi，不改 ATB 源码，项目根写技术栈对照表，可选加 `skills/atb-*-ext/SKILL.md` 扩展）；② 能在看板跑测试（确认复验、合回验证按扩展名选运行器）；③ 完整 V2（红灯核验、登记检查、合回验证、全量验证全闭环，前提是该语言有 litenvi 实现）。
   - **SPEC-01-2 给出第 ③ 层的接入清单。** 按环节列出要改的源码文件和技能文件：
     - 识别与路由：`litenvi-policy.mjs`、`case-registration.mjs` 的清单判定、`atb-refine` 与 `atb-dev` 的 `tech/<lang>.md` 及两个 `SKILL.md` 的路由行。
     - 用例引用与核验：`code-ref-<lang>` 围栏在 `refine-spec-mapping.mjs`、`refine-verification.mjs`、`case-registration.mjs`、`worktree-verification.mjs` 的正则；`case-source.mjs` 的扩展名与方法扫描；新建运行装配模块（样板 `swift-cases.mjs`）。
     - 登记与全量：`commit-store.mjs` 的 `i_isTestPath`、`batch.mjs` 的全量命令选择、`confirm-store.mjs` 的结果行识别、`task-settings.mjs` 的 `testing` 分区、`i18n.js` 双语言同步。
   - **SPEC-01-3 单独讲覆盖率运行。** 说明 `case-coverage.mjs` 的 `i_runCoverage` 目前只有 Node 一种实现，各环节（运行范围、执行命令、用例统计、覆盖率表、新增行计算）如何依赖 Node；只有非 JS 引用的条目会报「没有 code-ref-js 引用，无法确定覆盖率运行范围」；`testing-evidence.mjs` 的覆盖率证据一侧是语言中立的；每日定时测试要求 `npm` 脚本。给出接入新语言时覆盖率要做的几步（选行覆盖数据来源、拆壳与适配器、运行范围读全部语言围栏、注释掩码按语言参数化、如实标注边界）。
   - **SPEC-01-4 给出 TS、Java、Swift 的现状差距。** TS 走 Node 运行器和 ESLint，但 `case-source.mjs` 的 JS 扩展名不含 `.ts`；Java 没有 litenvi 实现，目前只能到第 ② 层，`case-source.mjs` 已有 Java 方法扫描但没有 `code-ref-java` 围栏；SwiftPM 已接入部分 Swift 执行入口，覆盖率和发布流程仍有缺口。仅有 Xcode 工程且没有 SwiftPM 清单的项目，在当前确认复验中可能被跳过。具体入口见下方清单。
   - **SPEC-01-4a 用 TypeScript 说明测试目录与运行器的区别。** 以 idiom-defense 为例，设置里的测试目录（如 `tests`）仅声明文件范围。当前关联复验没有 `.ts` 运行分支，单用例执行也未自动加载 `tsx`。调用 `npm test` 的流程可以使用项目脚本中的 `node --import tsx --test`。指南应分别列明发现、用例登记、单条运行、关联复验、合回及失败重跑的支持状态，并引用 [REQ-20261216-009](../REQ-20261216-009/README.md) 跟踪 TypeScript 执行链路接入。
   - **SPEC-01-5 提供测试场景清单。** 逐项记录 Swift 当前执行命令和覆盖率支持情况，并引用 [REQ-20261216-012](../REQ-20261216-012/README.md) 跟踪全链路接入。
   - **SPEC-01-6 沉淀 Swift 接入后的教训。** 先用真实工具链核对命令语义（`--filter` 形态，BUG-20261215-015）；清单解析别用宽正则（嵌套 `.product(name:)`，BUG-20261215-017）；技能里别引用没随插件分发的技能（`ut-swift`，BUG-20261215-016）。
   - **SPEC-01-7 写明流程约束。** 源码改动要先 `/req` 登记、人工接受并移入计划、`atb claim` 认领后在独立工作区开发；接入用 TDD，并找一个该语言的真实项目做端到端验收。
   - **SPEC-01-8 文档有入口。** 从 `AGENTS.md` 技术栈对照表处加链接指向新文档，让人能找到它。
   - **SPEC-01-10 单独讲版本计划的发布流程在不同技术栈上的差异，并附整改清单。** 发布动作清单的十三个步骤顺序对所有项目一样，但每一步「实际做什么」是按「JS（Node）项目 + dev/main 双分支 + 文档平铺在仓库根」这一种形态写死的；换成 TS、Swift、Java 等项目，多数步骤会静默跳过或直接报错。文档要按 JS / TS / Swift / Java 分别写明「哪些步骤能用、哪些被跳过、哪些会报错」，依据是条目目录下的整改清单 [stack-remediation.md](./stack-remediation.md)。该清单按模块列出源码里每一处写死的假设（文件路径:行号、假设内容、影响方式、整改方向），供后续做技术栈扩展时逐项分析；文档开发时须逐项与源码复核，清单有遗漏就补进清单，不在本单改源码。
   - **SPEC-01-9 内容以源码为准。** 文档里引用的函数名、文件名、行为描述逐项与当前源码核对；发现文档要写的内容与源码不一致时按源码现状写，差异另登记 Bug，本单不改源码。

### ATB 测试场景清单

以下为当前源码仓库的执行逻辑。部署版的行为取决于实际运行的版本。

| 场景 | 触发与范围 | 当前 SwiftPM 执行方式 |
| --- | --- | --- |
| 需求完善时核验红灯 | 对新登记用例核验预期失败与实际执行 | `swift test --filter`，由 `refine-verification.mjs` 调用 |
| 看板手动运行 | 单条测试或整个测试文件 | `case-run.mjs` 使用 `swift test --filter`，整文件模式枚举方法逐条执行 |
| 待人工确认时重新核验 | 重新核验或确认继续时运行本单涉及的测试 | `confirm-store.mjs` 按可推导的测试 target 使用 `swift test --filter` |
| 合回前验证与合回后复验 | 运行本单登记的用例，合回后可重试工作区清理复验 | `worktree-verification.mjs` 使用 `swift test --filter`，零匹配判为失败 |
| 批次全量验证 | 一批合回后执行，支持显式重跑 | `batch.mjs` 在清单字面识别到 `atb-lintest` 时使用该命令，其他 SwiftPM 包使用 `swift test` |
| 条目覆盖率和一键测试报告 | 以条目用例引用确定范围，生成覆盖率或完整测试报告 | `case-coverage.mjs` 当前读取 `code-ref-js` 并使用 Node 覆盖率 |
| 定时测试与发布前验证 | 定时或手动触发定时任务，发布前在 main 隔离工作树验证 | 定时任务使用 `npm run lint` 和 `npm run test:coverage`，发布前使用 `npm test`。失败重跑的解析也须核对 Swift 输出支持情况 |

`atb report` 的用例登记、已确认用例保护和规格映射校验属于文档核验。涉及真正执行的后续步骤见上表。统一 Swift 路由与覆盖率接入由 [REQ-20261216-012](../REQ-20261216-012/README.md) 跟踪。

### 异常流程

- **文档内容与源码不一致**：文档按源码现状写，差异单独登记 Bug 说明，不在本单顺手改源码。
- **文档过时**：文档开头注明随技术栈接入单复核更新，后续每接入一门语言须同步更新本文件。

### 界面设计

#### 界面展示

本单不涉及界面改动：只新增一份技能参考文档并加入口链接，看板无新增控件，故不提供 ui-demo.html。

## 验收标准

- [ ] `skills/references/` 下存在该指导文档，覆盖 SPEC-01-1 到 SPEC-01-10 的全部内容，并有入口链接（SPEC-01-8）。
- [ ] 文档中引用的函数名、文件名与当前源码逐项核对一致。
- [ ] 文档遵循通俗文档指引：先讲结论和影响，再给技术细节，术语有解释。
- [ ] 文档有独立一节，按 JS / TS / Swift / Java 分别写明发布流程各步骤的可用情况，并链接整改清单 `stack-remediation.md`（SPEC-01-10）。
- [ ] 本单不改任何源码行为；如发现源码问题已另行登记。
