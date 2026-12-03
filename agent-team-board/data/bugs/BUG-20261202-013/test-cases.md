# 测试用例 — BUG-20261202-013

## 用例统计

**先说结论：本单本轮登记 0 条红灯用例，原有 2 条用例撤回。** 原因是本单的两项预期行为在 dev 上已经由兄弟单实现并有用例守住，开发没有新行为要写；再登记红灯用例就是为已经修好的东西造红灯。本单因此以「无红灯用例」声明完成分析，不自动转入计划，等人工核对。

### 本单原有用例的处置

| 用例编号与名称 | 原实际文件/方法 | 对应预期行为 | 核实结果 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| SC-MV-01 断言零变更的搬家用例不判稳定跑绿也不提单 | scripts/tests/ui/tasks/cron-mutation-bug-20261202-013.test.mjs · testMovedCaseNotFlagged | EXPECT-01 | 原断言 `run.status === 'passed'` 取值写错（账本终态只有 `ok` / `failed`），改正为 `ok` 后整条通过：无 stable-green、无 Bug、本轮 ok | **撤回**。行为已由 BUG-20261202-014 的登记用例覆盖；保留一份不登记的测试会在开发上报时被未登记用例检查拦下 |
| SC-MV-02 跑绿提单归属带来断言变更的条目并记录真实用例 | 同文件 · testGreenBugAttribution | EXPECT-02 | 无需改动即通过：Bug 正文含 REQ-20261101-003、不含「未定位」、用例名为断言变更的那条 | **撤回**。行为已由 BUG-20261202-010、BUG-20261202-011 的登记用例覆盖 |

撤回的测试文件已从本单停放工作区删除（`scripts/tests/ui/tasks/cron-mutation-bug-20261202-013.test.mjs`）。

### 现在由谁守住这两项预期行为（均已在 dev 上登记，非本单用例）

| 预期行为 | 承接用例 | 所在条目 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 断言零变更的搬家用例不判稳定跑绿、不提单 | SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单 | BUG-20261202-014 | scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs · test_relocated_unchanged_case_not_flagged |
| EXPECT-02 归属到带来用例的条目、不写「未定位」 | SC-MUT-R2 稳定跑绿提单归属到带来用例的条目 | BUG-20261202-014 | 同上文件 · test_stable_green_bug_attributed_to_source_item |
| EXPECT-02 归属兜底读窗口提交主题 | 所属用例见该条目 | BUG-20261202-010 | scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs · testMutationBugSourceFromCommitSubject |
| EXPECT-02 用例名记真实跑绿用例 | 所属用例见该条目 | BUG-20261202-011 | scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs · testBugNamesVerifiedCase |

### 既有用例是否受影响

核查范围：REQ-20261127-001 的 `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01～06、SC-FP-01、SC-FP-02、SC-TP-01、SC-SH-01）。结论：**均不修订**。本单预期不改变任何既有行为——

- 与 SC-FP-01（只有测试变更且无窗口实现时不登记跑绿 Bug）不冲突：它管的是「文件名带单号 + 窗口内只有 test: 提交」的形态，本单场景的文件名不带单号，走不到那条跳过分支。
- SC-TP-01、SC-SH-01 要求真实跑绿照旧登记，与本单 EXPECT-01 的边界（断言有变更的用例仍核验提单）一致。

### 实测记录（2026-12-03，本单停放工作区）

- 改正取值前：`node --test scripts/tests/ui/tasks/cron-mutation-bug-20261202-013.test.mjs` → `# pass 1 · # fail 1`，SC-MV-01 以 `ERR_ASSERTION` 失败（`'ok' !== 'passed'`）。
- 改正取值后：同一命令 → `# pass 2 · # fail 0`。
- dev 依据：`git show dev:scripts/lib/cron-tasks.mjs` 含 `baselineCaseIndex`（由 BUG-20261202-014 的提交 baeea11b 带入）、`fileSubjects.get`（BUG-20261202-010）、`caseLines`（BUG-20261202-011）。
- 未执行：本单删除测试文件后无可执行用例，未跑 lint；兄弟单用例请在各自条目下运行。

## 具体用例

本单本轮没有登记用例。两项预期行为的可执行验证见上表「现在由谁守住」所列的兄弟单用例；预期行为的文字定义见 README「预期行为」的 EXPECT-01、EXPECT-02（含验收条件）。
