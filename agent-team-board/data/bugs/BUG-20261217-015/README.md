# BUG-20261217-015 经 run autocommit 合入的条目没有合回后全量测试记录，loop 空闲后 fulltest --rerun 被拒

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:42:35.412Z
- 引入来源：BUG-20261212-010（全量测试只在 loop mergeback 处理完待合回条目之后发起并留痕）

## 问题现象

在一个看板项目（idiom-defense）里，条目 REQ-20261216-002 两次 `atb loop mergeback` 都被拒，最后用 `atb run autocommit <RUN-ID>` 重试合入成功，状态变为「已合入」。

这条路径合回后只做了本单关联用例的复验，没有发起全量测试。于是：

- 账本里留痕的最近一次全量测试，被测提交是合入这个条目之前的 dev，不包含它。
- 包含全部已合入条目的最终 dev，没有任何留痕的全量测试记录。
- 调度方在 loop 空闲后执行 `atb loop fulltest --rerun` 想补一次，被拒绝：`当前不在「待全量测试」相位：全量测试留痕只在串行合回（atb loop mergeback）处理完待合回条目之后记录`。
- 调度方只能自己在项目根跑 `npm test` 得到真实结果，但这个结果进不了账本。

批量开发的结束条件是「合回后的全量测试已留痕归档」。经 `autocommit` 合入的条目永远满足不了这一条。

这不是 `autocommit` 一条路的问题：凡是**不经 `loop mergeback` 收尾的合入**（`atb run autocommit` 重试、并发度 = 1 的上报即合回、确认并继续的授权补交）都落在这同一个空档里——合入动作本身成功，但「对合入后 dev 的全量测试留痕」没有任何入口可以补上。

## 复现步骤

1. 让一条已上报的条目在 `loop mergeback` 里合回失败（例如合回前验证被拒），随后用 `atb run autocommit <RUN-ID>` 重试，合入成功。
2. 执行 `atb loop check`：相位为空闲，计数里没有待合回和合回失败。
3. 执行 `atb loop fulltest --rerun`，观察被拒（错误见「问题现象」）。
4. 查 `runtime/dispatch/loop.json`：`fulltestRun.commit`（或归档 `fulltest.commit`）早于这条目合入后的 dev HEAD。

## 预期行为

修复口径：**补测入口**——不在串行合回流程里的合入，也要有一条对「合入后 dev」的真实全量测试留痕可走。选择放开 `atb loop fulltest --rerun` 的补测能力（而不是让每次合入自动拉起测试）：合入入口有多条（autocommit 重试、并发度 1 的上报即合回、确认补交），逐条挂自动发起会让 `loop mergeback` 内部的合回与收尾全量测试互相重复发起；而补测入口一处放开即可覆盖全部合入路径，也覆盖「合入已发生、事后想补」的场景（本 Bug 的实际场景）。每项预期先写正常流程，再写异常与恢复。

### EXPECT-01 loop 空闲且 dev 有未被全量测试留痕覆盖的合入时，fulltest --rerun 放行补测

正常流程：loop 不在合回 / 待全量测试相位（即空闲）、账本无待合回（pending）与合回失败（failed）的未归档运行，且 dev 自最近一次全量测试留痕以来有新的合入——判定依据是**当前 dev HEAD 与账本最近一次全量测试留痕的被测提交不一致**（留痕取运行中 `fulltestRun.commit`，没有运行记录时取归档 `fulltest.commit`；两者都没有时视为有未覆盖的合入，允许首次补测）——此时执行 `atb loop fulltest --rerun` 应放行：

- ATB 在项目根对当前 dev 发起恰好一次真实全量测试（与合回路径同一发起核心：命令按技术栈选择、真实退出码为准），并按现行口径留痕——真实结果（passed / failed）、被测提交（发起时的 dev HEAD）、日志原文落 `runtime/dispatch/`。
- 相位进入「待全量测试」，后续处置与归档沿用现行流程（EXPECT-02）。
- 放行不区分合入来自哪条路径：经 `run autocommit` 重试合入（本 Bug 原场景）、并发度 1 上报即合回、确认补交，只要 dev HEAD 超前于留痕被测提交，都走同一补测入口。

验收：经 `run autocommit` 合入成功后（账本此前无本条目的全量测试留痕），执行 `atb loop fulltest --rerun` 退出码 0；`atb loop check` 出现 `fulltest` 字段，其被测提交等于合入后的 dev HEAD、状态为真实退出结果；由此「经 autocommit 合入的条目没有合回后全量测试记录」不再是死局。

### EXPECT-02 补测后的处置与归档沿用现行待全量测试流程

正常流程：补测留痕真实通过后，`atb loop fulltest --result pass --summary "摘要"`（申报与真实结果一致）应归档放行——合回清单归档、loop 回空闲、可开新一轮，归档记录（结果、摘要、被测提交、日志路径）可查。

异常流程：补测真实失败时按失败留痕；申报与真实结果不一致的留痕被拒（现行门槛在补测路径同样生效）；红灯修复后可再次 `--rerun` 复测并按新真实结果留痕，之后按真实结果归档。

验收：补测失败 → `--result pass` 被拒、相位保持待全量测试 → 修复后 `--rerun` 复测转通过 → `--result pass` 归档成功、loop 回空闲。

### EXPECT-03 （护栏）无未覆盖合入时不产生无意义复测

已有全量测试留痕、当前 dev HEAD 与留痕被测提交一致（无新合入）、且账本无待合回与合回失败时，loop 空闲下的 `--rerun` 维持现行拒绝（不发起任何测试进程）；账本有待合回或合回失败清单时同样维持拒绝，提示先执行 `atb loop mergeback`（合回完成后 ATB 会自动发起全量测试）。待全量测试相位内的现行行为（`--rerun` 复测、按真实结果归档）一律不变。

## 界面展示

不涉及界面改动：本单只调整 `atb loop fulltest` 命令的放行条件与账本留痕，任务面板按现行方式呈现 fulltest 字段与 notice 文本，无新增控件。
