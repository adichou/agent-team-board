# 设计 — BUG-20261218-015 版本发布检查类需求的分析回执应支持人工检查

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（编号已经 `atb list` 核验真实存在，条目目录在 `agent-team-board/data/requirements/REQ-20261215-004/`）。
- 归因：REQ-20261215-004 建立了「版本从不稳定变稳定时自动创建发布检查需求」的机制，创建的是普通待接受需求，会进入批量完善与 AI 分析流程；项目引入 litenvi（v2 模式）后分析合同要求登记红灯用例，而发布检查单没有可自动验证的新行为。两条规则相遇时缺少成文口径，分析只能挂起问人——本条目第 1 轮分析挂起即实例。

## 根因分析

- 发布检查需求的正文是执行清单（写版本号并提交、核对发布文档、结论写 test-report.md 留痕），不是新增业务行为；v2 红灯合同面向「本单新行为」，对这类检查记录单本来就兜不住。
- 现有 `--no-red-tests --reason` 声明机制已具备「人工检查替代红灯」的完整通路：
  - `scripts/lib/refine-verification.mjs`（i_verifyRefineTests）：声明必须带非空 reason（≤200 字），与已登记 code-ref 引用冲突时拒绝；
  - `scripts/lib/refine-store.mjs`（i_finishRefineRun / i_plan 提示）：声明后条目不自动转入计划，留「待人工核对」，人工核对通过后由人工移入计划。
- 缺的只是分析侧的成文口径：技能文档与看板分析提示词没有写明发布检查类条目适用该机制、判定范围是什么、人工怎么核对，导致每次遇到都要人工临时裁决。

## 方案

1. **固化口径为文档与提示词，不改核验逻辑**。落点：
   - atb-refine 技能（源在 `skills/atb-refine/`，看板运行时副本 `agent-team-board/runtime/skills/` 随刷新生成）：在 v2.md「分析产出红灯用例并登记」附近写明 EXPECT-01~03 的口径与判定范围。
   - 看板分析提示词（`scripts/lib/litenvi-policy.mjs` 的「分析上报核验合同」文案，即 `refine next` 回执里分析执行者看到的合同）：补一句发布检查类条目按人工检查口径走 `--no-red-tests`，并写明判定范围。
2. **判定范围收紧**：仅「看板自动创建（创建方 release-check）、标题形如「<版本号> 发布检查第 X 次」」的条目适用；人工登记的需求即使涉及发布也不适用。不从条目内容主观推断。
3. **不改 `scripts/lib/refine-verification.mjs` 与 `scripts/lib/refine-store.mjs`**：现有核验（非空 reason、≤200 字、与引用冲突拒绝、不自动转计划待人工核对）已满足人工裁决的「沿用现有机制」，不新增参数、状态或入口。
4. **对登记原句「一定要有用例看护」的回应**：版本配置变更（版本号写回并提交）本身的正确性不由本单新增用例看护——发布流程既有环节已覆盖：发布运行会核对「版本字段都已是本版本号」（`scripts/lib/build-publish.mjs` 的核对注释），发布前动作清单含 main 全量测试（仓库 AGENTS.md 发布协作节）；检查单执行结论由人工核对 test-report.md，这正是人工裁决选定的验收方式。
5. **开源选型**：本单是流程口径固化，不引入开源库，不创建 licenses.md。

## 风险与边界

- **口径被滥用的风险**：如果任何「自认为可测行为少」的条目都套用无红灯声明，v2 红灯合同会被架空。边界：判定范围锚定 release-check 创建方与标题形态两个客观特征，且 EXPECT-03 明确范围外条目照常核验。
- **技能文案断言**：`scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` 断言分发技能含 `--no-red-tests` 参数说明——改技能文档时必须保留该参数说明，不删参数、不改参数名。
- **提示词文案变更的回归面**：「分析上报核验合同」文案在 `scripts/tests/` 下无用例断言逐字内容（已反查，grep「分析上报核验合同」无命中）；改文案后按 atb-dev 常规跑 lint 与本单关联用例。
- **既有用例不受影响**：`analysis-test-result-req-20261124-007`、`litenvi-test-scope-req-20261031-001`、`worktree-lifecycle-req-20261125-005` 等用例只是把 `--no-red-tests --reason` 当流程工具使用；`release-stability-req-20261215-004` 看护发布检查需求创建机制，本单不改 `release-stability.mjs`。详细反查清单见 test-cases.md 用例统计。
