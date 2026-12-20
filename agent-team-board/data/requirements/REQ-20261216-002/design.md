# 设计 — REQ-20261216-002 新增技术栈支持指导文档：如何接入一门新语言（TS / Java / Swift）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

「接入一门语言要改哪些地方」的知识散落在十几个源码文件的头注释与 REQ-20261215-002 的设计文档里；根 `AGENTS.md` 技术栈对照表的「只改这张表」只对 V1 成立，没有文档讲清边界。本单把这套知识沉淀成一份面向后续接入者的指导文档（SPEC-01）。

## 方案

**开源选型（REQ-20260909-015）**：纯文档与守护用例条目，无需引入开源库，不创建 licenses.md。

### 交付物

1. **`skills/references/stack-support.md`**（新文档，SPEC-01 建议名）。九节结构对应规格：一、三层接入模型与「只改对照表」边界（SPEC-01-1）；二、第③层按环节接入清单——识别与路由 / 用例引用与核验（围栏六处 + 前端 case-ref.js + case-source + swift-cases 样板）/ 登记与全量（commit-store、batch、confirm-store、task-settings、i18n.js，附基线与用例保护）（SPEC-01-2）；三、覆盖率运行现状（i_runCoverage 只有 Node 实现、五环节、定时覆盖率要 npm 脚本）与接入五步（SPEC-01-3）；四、TS / Java / Swift 现状差距，TS 小节单讲测试目录与运行器的区别并链接 REQ-20261216-009（SPEC-01-4 / 4a）；五、Swift 七场景清单并链接 REQ-20261216-012（SPEC-01-5）；六、Swift 接入三教训（BUG-20261215-015/016/017）（SPEC-01-6）；七、流程约束（SPEC-01-7）；八、发布流程按 JS / TS / Swift / Java 的差异表 + 链接 stack-remediation.md（SPEC-01-10）；九、相关条目与文档。文档开头注明随技术栈接入条目复核更新（异常流程）。
2. **根 `AGENTS.md` 技术栈对照表处加入口链接**（SPEC-01-8）：在「只改这张表」后写明该说法只对 V1 成立，V2 接入见指南。根第一层文档不随收口提交，差异由系统带回看板目录。
3. **守护用例 `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`**（12 条，SC-01～SC-12）：沿 `test-writing-skill-req-20261214-006` 先例放 bin 分区——经模拟 npm 生成真实分发包读交付原文断言；AGENTS.md 与条目文档不入包，从仓库工作区读取。SC-12 做机器可核对的源码一致性检查：提取指南里的 `scripts/`、`skills/` 路径逐一验存在、lib/web/技能路径验分发（`*-ext` 排除）、抽核 14 个函数名在对应文件中存在。

### SPEC-01-9 逐项核对记录（2026-12-16，工作区 dev 检出）

写作时逐项读源码核对过下列关键事实（与文档一致）：`litenvi-policy.mjs` 的 `f_detectStacks` 清单探测、tech 指引表与提示词字面替换；`case-source.mjs` `LANG_EXTS` 无 .ts、`i_codeRefJsBlocks` 只读 code-ref-js；六处围栏正则（case-registration 39 / refine-verification 213 / worktree-verification 28 / refine-spec-mapping 21 / refine-store 605 / cron-tasks 1052）与前端 `case-ref.js:36` 的 `js|java|swift`；`refine-verification.mjs` 的 ERR_ASSERTION 红灯、Swift `✘` 红灯、无 package.json 静默跳过、Swift 引用不做 ESLint；`confirm-store.mjs` 运行器分组与四种用例行识别、非 SwiftPM 跳过；`worktree-verification.mjs` 合回验证 lint 口径与 Swift 零匹配判失败；`commit-store.mjs` `i_isTestPath`；`batch.mjs` `f_fulltestCommandOf` 与失败重跑只对 npm；`case-coverage.mjs` `i_runCoverage` 全链 Node 与报错原文；`testing-evidence.mjs` 证据语言中立；`cron-tasks.mjs` npm 脚本要求与 `CRON_SCRIPT_DEFAULTS`；`task-settings.mjs` `MEIT_STACKS` 与 testing 分区（scheme/destination 无读取方）；`test-baseline.mjs` / `case-protection.mjs` 覆盖范围；`worktree.mjs` 依赖清单与 npm install；`swift-cases.mjs` `i_swiftTestTargetOf` 三层推导、`i_swiftFilterArg` 字面量、`f_manifestTestTargets` 括号配对；发布十三步（build-publish.mjs 各步函数）与 `build-main-test.mjs`。三个 Bug 的经过按条目 README 复核。核对中未发现文档需要偏离源码的点，无需另登记 Bug；整改清单按 SPEC-01-10 引用未改动（其行号声明以清单自身口径为准，动手前逐项复核）。

## 风险与边界

- **不改任何源码行为**：本单只新增文档、测试与 AGENTS.md 链接；发现的源码问题不在本单顺手修（验收标准）。
- **AGENTS.md 是根第一层文档**：不随收口提交、差异保留在工作区并带回看板目录（REQ-20260923-002），SC-10 用例从仓库工作区读取该文件，与收口口径一致。
- **文档会过时**：开头注明随技术栈接入条目复核更新；SC-12 的存在让「引用了不存在的路径/函数」在 lint 与全量中直接红灯。
