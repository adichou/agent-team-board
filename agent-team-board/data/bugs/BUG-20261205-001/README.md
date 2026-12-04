# BUG-20261205-001 认领重建工作区后测试基线不校正：dev 上他单改过的用例被误判为本单修改，上报被拦

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-04T18:00:49.394Z

## 现象

复现（run-20261205-765，REQ-20261201-012 r5 上报时实测）：上一轮收口合回成功后工作区目录被清理；下一轮认领在 i_ensureWorktreeForClaim 里走「新建/重建」分支（worktree.mjs 第 290-336 行），该分支硬重置到 dev 最新提交并返回 {path,branch,state,bookmark,syncConflicts}，不返回 baselineSync（对比复用分支第 287 行会返回）；于是 i_captureTestBaseline 走 f_refreshSyncedFiles 时因 baselineSync 为 null 直接原样沿用旧清单（test-baseline.mjs 第 204 行），认领基线里留存的仍是上一轮认领时的测试文件版本。期间 dev 上其他条目改过某个测试文件（实例：bebf4642，BUG-20261204-004 改了 scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs），上报时 i_checkConfirmedCases 把这段 dev 自带的改动逐用例对照成「已确认用例被修改」，误拦上报并提示「恢复到认领时的版本」——照做会把 dev 已合入的他单改动回退掉。BUG-20261201-006 的意图正是「本单没动过的文件换成目标分支最新版本」，重建分支漏掉了同一校正。期望：重建路径同样把「目标分支改过、本单没动过」的测试文件条目校正/重留为目标分支版本（或等价机制），使上报用例保护不把 dev 同步带入的改动算到本单头上。

## 复现步骤

1.

## 期望行为
