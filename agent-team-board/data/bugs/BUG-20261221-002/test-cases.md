# BUG-20261221-002 用例文档

## 用例统计

- 总用例数：4（其中本单新行为的红灯用例 2 个：SC-01、SC-02；护栏用例 1 个：SC-G01，不登记红灯；豁免说明 1 项：EXPECT-04 专用用例豁免）。
- 预期行为覆盖：
  - EXPECT-01（冲突时错误信息说明是冲突并列出冲突文件）：SC-01，1 个。
  - EXPECT-02（冲突文件很多时有上限并写明总数）：SC-02，1 个。
  - EXPECT-03（非冲突失败照常显示 git 报错原文）：SC-G01（护栏，不登记红灯），1 个。
  - EXPECT-04（失败后 main 不动、临时工作树已清理）：由 SC-01 同场景护栏断言覆盖，不单独立用例（见下方豁免说明）。
- 涉及测试文件与方法：`scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs`（testMergeConflictReportsConflictFiles / testMergeConflictManyFilesCapped / testMergeNonConflictShowsGitError）。
- 执行命令（范围限定本单）：`node --test scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs`；lint：`npx eslint scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs`。
- 当前红绿结果（分析轮实现前）：SC-01 与 SC-02 红灯——merge 步错误信息实得「git merge 失败：未提供错误信息」，两条新行为断言不成立；SC-G01 绿灯（护栏，现行为已满足）。开发轮实现后复跑（`node --test scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs`）：3 条全部转绿，同轮回归 `release-run-steps-req-20261215-004.test.mjs` 3 条通过。
- 环境装配：黑盒经 lite 链驱动生产前后端（`scripts/tests/lib/lite-board.mjs` 的 `i_openBoard`），内存 Git 与内存文件系统由 lite 链装配；npm test / view / install 经 `lite-cmd-mgr` 打桩；SC-02 与 SC-G01 的 git merge 回包经 `mgr.command('git').t_onRun` 对 merge 子命令打桩（其余 git 调用回落内建实现）。入口分区：ui/build（经发布运行 HTTP 接口驱动，与既有 `release-run-steps-req-20261215-004.test.mjs` 同一入口形态）。

### 用例影响

本单为独立 Bug，不改变任何既有规格；反查改动入口（第⑦步合并 `f_mergeStep` 与其用的 `f_git` / `f_gitReason`，`scripts/lib/build-publish.mjs`）的全部既有测试调用点：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01「一键发布按十三步顺序成功」 | scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs · testPublishThirteenStepsSucceed | 无变化（合并成功路径不受影响） | 无——该用例 main 与 dev 同提交、走快进，不触发冲突分支 | 保留。核查依据：夹具 dev 与 main 指向同一提交，第⑦步走「快进」分支，不进入冲突报错路径 | 随本单开发轮全量回归核验 |
| SC-02「全量测试失败只重跑失败用例一次」 | scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs · testPublishRerunsOnlyFailedCases | 无变化 | 无——合并步走快进，不触发冲突报错路径 | 保留（核查依据同上） | 同上 |
| SC-03「检查不通过停在第一步」 | scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs · testPublishStopsWhenVersionNotWritten | 无变化 | 无——第一步即失败，到不了合并步 | 保留（核查依据同上） | 同上 |

检索口径：在 `scripts/tests/` 全量检索 `build-publish`、`'merge'` 步键与发布运行接口（`/api/build-publish`）的调用痕迹，命中文件均在上表；其余命中（如 release-publish-auth、release-autodone-scope 等）不触达第⑦步合并失败路径，不受影响。本单新增用例为 SC-01 / SC-02 / SC-G01（新增依据：EXPECT-01 / EXPECT-02 为本单新行为，需红灯用例；EXPECT-03 为护栏防回归）。

## 具体用例

### EXPECT-01 合并冲突时错误信息说明是冲突并列出冲突文件

#### 正常流程（回归复现路径）

##### SC-01 合并冲突时错误信息列出冲突文件且 main 不动

- 对应预期行为：EXPECT-01（并顺带断言 EXPECT-04 的护栏事实）。
- 前置数据：main 与 dev 从同一提交分叉，两边各改 README.md 同一处（合并必然冲突）；版本计划 2.0.2，前六步全部就绪。
- 真实入口操作：POST `/api/build-publish/from-build` 创建运行 → POST `/api/build-publish/run/<id>/start` 启动 → 轮询 run.json 至终态。
- 明确预期：merge 步 failed；错误信息包含「冲突」与冲突文件名 README.md，且不再是「未提供错误信息」。
- 独立观测：main 分支引用仍指向合并前提交（git rev-parse main 独立读 refs）；临时工作树目录 `/mock/.atb-main-test/project/merge-<runId>` 不存在；merge 之后六步保持 pending。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs",
  "method": "testMergeConflictReportsConflictFiles"
}
```

#### 异常流程

无独立异常分支：本预期行为本身就是异常反馈（合并失败时的错误呈现），其「非冲突失败」对照见 EXPECT-03 组 SC-G01。

### EXPECT-02 冲突文件很多时错误信息有上限并写明总数

#### 正常流程

##### SC-02 冲突文件很多时列出前若干个并写明总数

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01 的分叉仓库；git merge 子命令打桩回包 30 行 `CONFLICT (content): Merge conflict in src/mod/file-NN.js`（真实 git merge 冲突输出的形状：CONFLICT 行在标准输出、标准错误为空）。
- 真实入口操作：同 SC-01 的发布运行接口。
- 明确预期：merge 步 failed；错误信息包含「冲突」、第一个冲突文件路径 `src/mod/file-01.js`、总数 30，且长度 ≤ 600 字（与运行记录落盘截断口径一致，不被几百行刷屏）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs",
  "method": "testMergeConflictManyFilesCapped"
}
```

#### 异常流程

无：总数与上限本身就是大量冲突场景下的反馈约束，无额外异常分支。

### EXPECT-03 非冲突的 git 失败照常显示 git 报错原文

护栏用例（现行为已满足、不作为红灯登记）：SC-G01——git merge 回包标准错误 `error: refusing to merge unrelated histories`、标准输出为空时，错误信息包含 git 报错原文。方法 `testMergeNonConflictShowsGitError`（同文件，见上）；按 v2 口径护栏用例不登记引用块，也不要求红灯。

### EXPECT-04 第⑦步失败后 main 不被改动、临时工作树已清理

豁免专用用例：这是「与改动前一致」的护栏事实（改动前后都不应变化），不构成本单新行为；其独立断言已并入 SC-01 的同场景校验（main 引用前后一致 + 临时工作树目录已清理，见 EXPECT-01 组），不单独立例、不重复登记。
