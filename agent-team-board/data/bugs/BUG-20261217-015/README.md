# BUG-20261217-015 经 run autocommit 合入的条目没有合回后全量测试记录，loop 空闲后 fulltest --rerun 被拒

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:42:35.412Z
- 引入来源：BUG-20261212-010（全量测试只在 loop mergeback 处理完待合回条目之后发起并留痕）

## 现象

在一个看板项目（idiom-defense）里，条目 REQ-20261216-002 两次 `atb loop mergeback` 都被拒，最后用 `atb run autocommit <RUN-ID>` 重试合入成功，状态变为「已合入」。

这条路径合回后只做了本单关联用例的复验，没有发起全量测试。于是：

- 账本里留痕的最近一次全量测试，被测提交是合入这个条目之前的 dev，不包含它。
- 包含全部已合入条目的最终 dev，没有任何留痕的全量测试记录。
- 调度方在 loop 空闲后执行 `atb loop fulltest --rerun` 想补一次，被拒绝：`当前不在「待全量测试」相位：全量测试留痕只在串行合回（atb loop mergeback）处理完待合回条目之后记录`。
- 调度方只能自己在项目根跑 `npm test` 得到真实结果，但这个结果进不了账本。

批量开发的结束条件是「合回后的全量测试已留痕归档」。经 `autocommit` 合入的条目永远满足不了这一条。

## 复现步骤

1. 让一条已上报的条目在 `loop mergeback` 里合回失败（例如合回前验证被拒）。
2. 用 `atb run autocommit <RUN-ID>` 重试，合入成功。
3. 执行 `atb loop check`：相位为空闲，计数里没有待合回和合回失败。
4. 执行 `atb loop fulltest --rerun`，观察被拒。
5. 查 `runtime/dispatch/loop.json`：`fulltestRun.commit` 早于这条目合入后的 dev HEAD。

## 期望行为

无论是经 `loop mergeback` 还是经 `run autocommit` 合入 dev，合入后都对最新的 dev 发起一次全量测试并留痕。或者：当 dev 自上次全量测试留痕之后有新的合入、且 loop 空闲时，允许用 `atb loop fulltest --rerun` 补测并留痕。

## 验收标准

- 经 `run autocommit` 合入后，账本里出现一条被测提交不早于合入后 dev HEAD 的全量测试记录。
- 或：上述场景下 `atb loop fulltest --rerun` 不再被拒，复测结果可按真实结果留痕。
- 没有新合入、也没有待处理条目时，`--rerun` 仍按现有规则处理（不产生无意义的复测）。
