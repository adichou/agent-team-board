# 设计 — BUG-20261216-006 全量测试红灯：重跑转通过自动提 Bug 已落地，4 个旧用例文件的 5 处「转通过不提 Bug」断言未同步修订

> 由 Agent 在 /dev 开发前补充，人可随时批注。本单分析轮（refine-6，2026-12-16）已补全根因分析、方案与边界。

## 引入来源（源单）

- 引入来源：REQ-20261215-001《全量测试首轮失败、重跑转通过的用例也要自动提 Bug》（经 `atb show` 核验真实存在）。该单把「重跑转通过」从只留痕改为自动登记 Bug（实现提交 0af1e6cc8，2026-12-15 人工确认 SPEC-01/SPEC-02），随单修订的测试提交 d196a0cb3 只改了 `cron-run-failure-req-20261030-001.test.mjs` 的 SC-CR-08，其余 4 个文件里 5 处同口径旧断言漏改——规格变更没有同步到全部回归断言，合回 dev 后全量测试转红。产品代码行为符合已确认规格，本单不判产品缺陷。

## 根因分析

**调用链与影响面**（分析四步检查的步骤四，不只看报错的那一行）：

1. 行为变更入口：提交 0af1e6cc8 在两条全量测试通路的收尾处新增「整轮按通过且转通过名单非空 → 逐用例登记转通过自动 Bug」——定时测试走 `scripts/lib/cron-tasks.mjs` 收尾（`f_ensureRerunPassBug` → `scripts/lib/rerun-pass-bug.mjs` 的 `i_ensureRerunPassBug`），合回通路走 `scripts/lib/batch.mjs`。登记结果写进运行记录关联 Bug 字段（`bugIds`）并把 Bug 目录落盘。
2. 断言口径与新实现冲突的用例：新实现登记 1 条 Bug 后，凡在「重跑转通过」场景断言 `f_bugDirs(f).length === 0`、`f_bugCount(f) === 0` 或 `run.bugIds === []` 的旧用例必红。全仓反查（grep「转通过」+「不提 Bug」类断言）命中 4 个文件 5 处：cron-duration-whole-round-bug-20261204-007 SC-02、cron-rerun-paths-bug-20261204-006 SC-BUG6-QA01/QA02、cron-stage-run-req-20261204-001 SC-11、cron-stage-verdict-bug-20261207-003 SC-03——与全量诊断（fulltest-diagnosis-2026-12-16.md 根因 A）逐处一致。
3. 其余「不提 Bug」断言核查为不同场景、与新规格一致，不属于本单：
   - 人工终止的运行（cron-rerun-paths QA03/QA04 等）：登记只发生在整轮按通过收尾时，终止轮不登记，0 Bug 断言正确；
   - 无保留失败 / 全量通过 / 启动失败（cron-stage-qa SC-16、cron-duration-qa-branches 等）：没有转通过用例不建单（REQ-20261215-001 异常流程）；
   - 预期红灯排除用例（cron-run-failure:386）：SPEC-01 适用条件明确排除；
   - 发布前 main 全量测试（main-test-rerun-req-20261214-007）：REQ-20261215-001「不在范围」人工答复「不登记」。
4. 定性：合回前 dev 全量（fulltest-2026-12-16T00-34-45-423Z.log，被测提交 6c4e4e674）这 5 例通过，合回 0af1e6cc8 后转红；新规格用例与修订后的 SC-CR-08 在失败轮全绿——新实现正常，红的只是漏改的旧断言。属测试与规格不同步，不是产品缺陷。

## 方案

把 5 处旧断言按 REQ-20261215-001 新口径修订，写法参照同单已修订的 SC-CR-08：

- `assert.equal(f_bugDirs(f).length, 0, …)` / `assert.equal(f_bugCount(f), 0, …)` → 断言登记 1 条，并 `assert.match` Bug 正文「- 转通过用例：<用例名>」登记行（用例名取各场景 TAP 桩里的实际失败用例名）；
- QA01 / QA02 的 `assert.deepEqual(run.bugIds, [], …)` 与 `assert.deepEqual(f_bugDirs(f), [], …)` → 断言登记 1 条、`run.bugIds` 与实际登记目录一致、正文登记行存在；
- 同步修订 5 个用例的方法级注释（场景 / 预期）与行内注释，去掉「不提 Bug」旧预期，标注 BUG-20261216-006 修订依据。

改动范围只有 `scripts/tests/ui/tasks/` 下这 4 个测试文件；不修改 `scripts/lib` 业务代码。分析轮已完成修订并实测：4 个文件 18 例全部通过（详见 test-cases.md 用例统计与执行命令）。

**开源选型（REQ-20260909-015）**：本单为既有测试断言的口径修订，不引入任何新依赖，无开源库评估对象；不创建 licenses.md。

## 风险与边界

- 断言弱化风险：修订只把「0 条」改为「1 条 + 登记行校验」，各用例业务主体断言逐条保留（EXPECT-02 验收条件约束，`git diff` 可核对）；不删断言、不放宽等待。
- 蔓延风险：只动 5 处断言及其注释，其余「不提 Bug」断言（终止、无保留失败、main 通路等场景）经反查确认口径正确，不改。
- 全量仍有另一红灯 SC-BUILD-PUBLISH-03，属 BUG-20261216-007，不在本单范围；本单完成后全量测试「重跑转通过」根因的红灯清零。
- 本单不涉及界面改动，无 ui-demo.html。
