# BUG-20261201-006 退回已计划后重新领取：工作区在认领前已同步 dev 时，用例保护基线未随目标分支刷新，上报被误拦

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-01T07:15:14.940Z

## 现象

问题现象：条目已上报后被人工退回已计划（撤单重排），工作区在退回时或认领前已同步到 dev 最新；之后重新领取并上报，用例保护检查报「已确认测试用例被修改或删除」，列出的用例全部来自 dev 上其他条目的提交，本单并未改动。

复现：REQ-20261201-001（run-20261201-625）。基线记录 runtime/dispatch/baseline/items/REQ-20261201-001.json 为 state=requeued、capturedAt=2026-12-01T07:12:36.092Z；其中 4 个测试文件的对象哈希等于条目分支旧头 7b47fd6f7c 的版本，而认领时工作区 HEAD 已是 dev 头 8dd1880a（reflog 无认领时同步）。来源提交：ad53f724（BUG-20261201-003，SC-24 改名）、1c1aa587（REQ-20261201-002，SC-ITEM-REPORT-01、SC-CASES-TAB-06）、73111c9d（BUG-20261201-004，SC-CRONFOOT-01/02）。对照证据见 docs/agent-team-board/dispatch/runs/run-20261201-625/blocked-case-baseline.md。

原因推断（待分析确认）：scripts/lib/test-baseline.mjs 的 f_refreshSyncedFiles 只在认领携带 baselineSync（priorHead≠targetTip）时校正沿用文件；同步发生在认领之前（i_ensureWorktree 等路径在 priorHead===targetTip 时 baselineSync 为 null），沿用的旧版本就不会被替换成目标分支版本。

预期行为：重新领取时沿用的基线应反映目标分支已合入的改动——无论同步发生在认领时还是认领前，其他条目提交造成的用例变化不应被算作本单修改或删除；本单真实改动仍按原规则拦截。

## 复现步骤

1.

## 期望行为
