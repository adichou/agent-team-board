# BUG-20261215-001 看板目录下 dev 全量测试 140 例失败：收口合回报「整理提交后工作区仍有未提交改动」，同一代码在条目工作区全过

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T16:12:02.589Z

## 现象

问题现象：2026-12-15 00:09 在看板目录（dev 检出）执行 ATB 自动发起的全量测试，2319 条里失败 140 条，重跑 2 轮结果相同。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-14T16-05-30-791Z.log。失败集中在「独立工作区生命周期 / 收口合回」类用例：worktree-lifecycle-req-20261125-005（49 条）、worktree-cleanup-release-bug-20261204-004（19 条，另 UI 分区 8 条）、worktree-reverify（多份）、dev-loop-fulltest、root-doc-closeout 等。典型报错：收口时输出「合回失败：整理提交后工作区仍有未提交改动（条目 test-cases.md、scripts/tests/bin/example.test.mjs）；这些改动不在本次提交计划里」，随后条目状态由 cleanup-pending 变成 merge-failed，连锁让后续断言失败。

复现步骤：
1. 在看板目录执行 node --test scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs，结果 20 条里 19 条失败。
2. 在条目工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-014（已合入 dev，另有本单的依赖升级改动）执行同一命令，结果 20 条全过。
3. 对照：同一天 15:17 的全量测试（fulltest-2026-12-14T07-17-20-417Z.log）只失败 2 条；此后 dev 只新增了建单文档提交，scripts/lib/worktree.mjs 自 2026-12-13 起未改。

已确认的事实：同一段收口代码在两处结果不同，差异在看板目录的本地环境。看板目录当前有未提交的 package.json（litenvi-node 由 1.1.0 改为 ^1.1.0）与 package-lock.json（resolved 指向 npmmirror 镜像）改动，另有数十个条目文档未提交；installed 依赖仍是 1.1.0。具体是哪一项触发尚未定位（排查过程：已排除代码变更与日期因素之外的时间因素未单独验证；未在看板目录里还原未提交改动做对照，因为那是用户的未提交改动）。

预期行为：
- 收口合回只在确有「不在提交计划里的改动」时才报该错误；条目文档与本单新增测试应进入提交计划。
- 看板目录与干净工作区对同一用例给出一致结果。
- 定位触发条件后，若是本地未提交改动所致，报错应点名冲突文件并给出处置指引；若是代码对环境敏感，修复后两条路径都应通过。

## 复现步骤

1.

## 期望行为
