# BUG-20261125-003 BUG-20261013-001 确认用例 SC-LK-03 断言 .gitignore 入库与候选归因语义冲突（预留快照未变化路径不是候选）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-25T12:57:22.694Z

## 现象

开发实施 BUG-20261013-001（run-20261125-500）时发现：确认用例 SC-LK-03（scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs）末尾断言「候选脏路径全部入库（porcelain 不再出现 ?? .gitignore|package.json|src/feature.js）」无法被任何符合产品语义的实现满足。原因：种子世界 i_seedDevelopConfirm 的预留快照 entries 含 .gitignore（untracked 哈希 = sha1('agent-team-board/runtime/\n')），i_seedGitRepository 写入的 .gitignore 内容与之完全一致——预留后未变化。按 i_confirmScopeForRun 归因语义（i_confirmScopeForRun 注释与 SC-CONFIRM-07 用例注释明示：「预留前已脏且运行期未动的非看板路径与本单无关，不计入」），.gitignore 不进候选、面板不显示、补交不提交，porcelain 恒留 ?? .gitignore。用例前置数据把 .gitignore 列为「候选脏路径」与该语义冲突；强行让断言通过须把预留未变化的全局文件（根 .gitignore）静默并入补交，违反「全局文件不得静默整批归为本单」的产品铁律，且会破坏 SC-CONFIRM-07 等已确认护栏。实证：实跑关联用例 6 例 5 过 1 失败（失败点仅此断言，实际 porcelain 输出 ?? .gitignore）；用临时诊断副本把断言候选集修正为 package.json|src/feature.js 后 6/6 全绿（副本即删，未改动已确认用例文件）。请分析轮修订 SC-LK-03 前置数据与该断言（候选集剔除 .gitignore 或让种子令 .gitignore 相对快照产生内容变化），开发实现本身已满足其余全部断言。

## 复现步骤

1.

## 期望行为
