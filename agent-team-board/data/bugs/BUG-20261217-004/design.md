# 设计 — BUG-20261217-004 REQ-20261216-018 识别规则改版后 4 处既有用例断言过期红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-018（清单对比识别规则改版：SPEC-09 删除写死路径表，三类识别改为「技术栈默认规则读项目配置 + 用户手动补充」，commands/ 等旧白名单路径不再默认归类）。
- 来源核验：REQ-20261216-018 真实存在（条目目录 agent-team-board/data/requirements/REQ-20261216-018/，已合入），其 README SPEC-09 与验收标准「写死的路径表已删除；ATB 自身仓库的清单对比结果在页面上手动添加后与原来一致，并包含 BUG-20261216-018 列出的漏项」即本单修订口径的依据。
- 过程链：REQ-20261216-018 合入后，BUG-20261216-018（旧白名单补漏）与 REQ-20261216-016（清单对比布局）各自用例文件里的 4 处断言未同步修订而红灯；两单均已合入、不可交回分析，2026-12-16 全量测试处置明细（agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z-disposition.md）按规范登记本 Bug 留人工接受处理。

## 根因分析

识别规则的入口是 scripts/lib/release-inspect.mjs 的 f_classifyPath（手动补充优先 → 技术栈默认规则 → 全不命中不归类）。REQ-20261216-018 把旧的写死路径表（配置 / 接口 / 文档三张名单）替换为读项目配置的默认规则（f_jsRules 读 package.json、f_swiftRulesFor 读 Package.swift）。生产行为变化后，调用同一入口的既有用例里有 4 处断言还停留在旧口径：

- release-diff-bug-20261216-018.test.mjs SC-01 / SC-02 / SC-03：断言写死白名单路径（插件清单、plugin/skills 与根 skills 技能文档、根目录 API-bin 文档）自动进对应分组。新规则下这些路径不在任何默认名单（种子 package.json 无 bin / exports / files；SKILL.md 不是七类文档名；API-bin*.md 不属于任何名单），f_classifyPath 返回 null → 文件留在 extra 候选，三类分组实得空列表。
- release-diff-layout-req-20261216-016.test.mjs SC-01：夹具把 commands/release.md 当公开接口文件计入左栏数量与徽标断言。新规则下 commands/ 不在默认名单 → 不入左栏，实列 3 个文件。

调用链反查（v2 要求，不只看失败的那 4 例）：release-diff 入口（i_releaseDiffOfVersion / f_releaseDiff）的全部测试调用文件逐一核查——受影响的只有上述 4 例。release-diff-req-20261215-004.test.mjs 已由 REQ-20261216-018 开发阶段按新口径修订（本轮复测 2 例全绿）；release-diff-rules-req-20261216-018.test.mjs（13 例，其 SC-13 即「旧白名单路径不再默认归类」）、release-diff-add-files-req-20261216-018.test.mjs（5 例）本就按新口径编写（复测全绿）；release-diff-prompt-req-20261216-017 与 prompt-ui 两文件不依赖路径归类（全量测试在案通过）。反查结论与全量测试处置明细的失败清单一致。

## 方案

不改动任何业务源码（新识别规则已由 REQ-20261216-018 落地并有自有用例覆盖），只把 4 处过期断言修订到新口径：

1. release-diff-bug SC-01 / SC-02 / SC-03：改为两段式断言——补充前不进任何分组、留在 extra 候选（extra 断言过滤看板自身数据目录：创建版本计划会自动创建「发布检查需求」并随系统提交进 dev，这些路径如实出现在候选里，与本单无关）；再经补充接口 POST /api/build/release-diff/declare 手动补充为对应分类后，断言该分组恰好列出目标文件且不串组。对应 REQ-20261216-018 验收标准「ATB 自身需要的路径手动添加后与原来一致，包含 BUG-20261216-018 列出的漏项」。三个用例的具名回调方法名保持不变，源条目（BUG-20261216-018）用例文档里登记的引用仍可解析。
2. release-diff-layout SC-01：断言改为「左栏恰好列出默认归类的 4 个文件 + commands/release.md 不在左栏」；带目录路径的目录段淡色断言改由夹具新增的子包可执行目标文件 subpkg/Sources/app/main.swift 承担（SwiftPM 默认规则把可执行目标目录归公开接口变更，路径带目录段），其余布局、徽标、英文翻译断言不变；SC-02 ～ SC-04 的交互对象（package.json、README.md、产品文档分组折叠）不受夹具调整影响。

**开源选型（REQ-20260909-015）**：本单只修订测试断言与测试夹具，不引入任何新依赖，不涉及开源库选型（不创建 licenses.md）。

**测试文件形态说明**：任务快照声明 AI 生成源文件用 .ts、测试用 .test.ts 命名；本仓现状为 JavaScript（npm test 只发现 scripts/tests/**/*.test.mjs，ESLint 受检范围也是 .{js,mjs,cjs}），本单只修订既有 .test.mjs 文件、不新建源文件，沿用仓库既有口径。

## 风险与边界

- 本单不改业务源码，回归面限于两份修订用例文件与同模块相邻用例；已实测修订后 7 例全绿，相邻 release-diff 用例 20 例（20261215-004 两例、rules 13 例、add-files 5 例）同轮全绿。
- layout 夹具新增 SwiftPM 子包清单后，该夹具变为 JS + SwiftPM 双栈（REQ-20261216-018 SPEC-02 多栈并存形态）：会额外启用子包默认规则（配置含 subpkg/Package.swift、公开接口含 subpkg/Sources/app/ 前缀），对本文件其余用例无影响（已实测全绿）；若未来该文件要加「子包配置文件」相关断言，注意双栈叠加。
- 修订后的三例依赖补充接口的语义（声明按项目落盘、跨版本沿用、手动分类优先）；该语义由 REQ-20261216-018 的自有用例守护，若未来语义变化，本单 3 例需与那些用例一起复核——属正常演进，不在本单范围。
- 2026-12-16 全量测试其余失败与本单无关：serve 装配 / 启动类归 BUG-20261216-015 与 BUG-20261216-014（效果受负载波动掩盖）、发布文档门禁类归发布文档流程核对、时间敏感偏差为时钟边界竞态，均不在本单修订范围。
