# BUG-20261226-004 并发模式 mergeback 合回失败：Unexpected token 'p', "path: scri"... is not valid JSON（REQ-20261226-001 未能合回 dev）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T01:58:27.891Z

## 现象

现象：atb-eslint-plugin 的 REQ-20261226-001（run-20261226-051）经 atb report / run receipt 上报成功（并发模式，延迟合回），在途清零后执行 atb loop mergeback，合回失败：

  合回失败：Unexpected token 'p', "path: scri"... is not valid JSON

串行合回结果为「成功 0 条 · 失败 1 条」，没有产生承载提交，dev HEAD 仍为 04aa5e5。失败后 ATB 仍自动发起全量测试并真实通过，但被测 dev 不含该条目；loop check 停在 nextAction=fulltest，并提示用 atb run autocommit <RUN-ID> 重试或到任务页「确认并继续」。

复现步骤：
1. 并发开发路线下上报一个条目（run receipt --result reported，autoCommit.status=deferred），条目含 10 份根目录文档改动（README/CHANGELOG/GUIDE/FEATURES/API-export 双语）以及源码与测试改动。
2. 在途清零后执行 atb loop mergeback。
3. 观察该条合回失败，报错为 JSON 解析错误。

期望行为：
1. 合回成功：条目工作区改动分组提交并快进合回 dev，条目自动置为已合入。
2. 若合回内部某步输出不是 JSON，报错应带上是哪一步、哪个命令及其原始输出与堆栈，mergeback 日志不应只有一行摘要。
3. 合回失败时不应把随后的全量测试描述为「真实通过」并提示用 loop fulltest --result pass 归档，或至少明确标注被测 dev 不含失败条目（目前 check 里有说明，mergeback 输出里没有）。

排查线索（未验证）：报错片段以 "path: scri" 开头，疑似某个 git 命令的文本输出（如含 scripts/ 路径的 diff/status）被当作 JSON 解析；也可能与主仓 agent-team-board/data/ 下存在大量未提交改动有关。

留痕位置（atb-eslint-plugin 项目内）：
- agent-team-board/runtime/dispatch/mergeback-20261226-095526.log
- agent-team-board/runtime/dispatch/runs/run-20261226-051/（run.json、receipt.json）
- agent-team-board/runtime/dispatch/fulltest-2026-12-26T01-55-37-600Z.log
- 条目工作区 /Users/adichou/Documents/src/atb-eslint-plugin-worktrees/REQ-20261226-001（分支 atb/REQ-20261226-001，停放保留）

当前状态：未重试合回、未执行 loop fulltest 留痕，等待人工处理。

## 复现步骤

1.

## 期望行为
