# 测试用例

## 用例统计

登记 4 个红灯，包含两个移入计划用例、主工作区草稿收编和同步前保存。复用独立工作区的命令装配。除明确改写的 SC-05 外，原有认领、停放和上报用例的输入与预期保持原样。新增用例从真实命令入口检查状态、文件与 Git 提交。

复核命令为 `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`。当前四例分别失败在文档未提交、提交失败未阻止移入计划、主工作区草稿未收编和同步前现场未保存，均为断言失败。现有真实内容冲突用例继续复用，归属规则不放宽。

## SPEC-01 保存条目文档

### SC-PLAN-01 正常移入计划

改动条目文档及一个目录外文件，再移入计划。检查文档提交和目录外未提交内容。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPlanSavesItemDocuments"}
```

## SPEC-03 提交失败

### SC-PLAN-02 提交失败保留原状态

在 Git 提交边界注入失败，再尝试移入计划。检查失败诊断、原状态和文档内容。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testPlanStopsWhenDocumentCommitFails"}
```

## SPEC-02 上报前保存现场

### SC-05 主工作区本单草稿随文档提交

原 REQ-20261125-005 SC-05 将主工作区里的本单草稿留作未提交文件。本规格要求收编本单草稿。复用原输入，改验草稿进入 Git，保留其他目录及工作区内容的断言。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testBoardFolderStaysCleanDuringDev"}
```

### SC-SAVE-01 开发分支前进后上报

认领后在开发分支新增提交，条目工作区的说明仍有未提交改动。观察同步命令开始时 Git 中的工作区版本，确认文档已保存，再核对两边内容合回结果。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testReportSavesBeforeSync"}
```
