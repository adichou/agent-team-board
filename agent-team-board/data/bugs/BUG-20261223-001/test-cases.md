# BUG-20261223-001 用例

## 用例统计

共 8 例既有守护用例，全部在 scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs；本轮没有新增用例、没有新增用例文件。行数校准 1 例（SC-02，对应 EXPECT-01，分析侧已把断言与注释从 113 修订为 114；修订后在当前代码上即为绿，故不登记红灯引用）；不受影响核查 7 例（SC-01、SC-03、SC-04、SC-05、SC-06、SC-07、SC-08，见下方影响说明，实测全部通过）。本单无红灯用例登记：本 Bug 是用例债（生产行为无缺陷，新增一行是已合入 Bug 修复 BUG-20261222-016 的真实命令），修复动作即行数基准校准本身，校准后全部用例在当前代码上为绿，不存在「未实现行为造成的断言红灯」。

### 用例影响说明

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-02 说明段落全部消失，命令一条不少，共 114 行 | 同文件 `testProseRemovedAndCommandsIntact` | EXPECT-01：行数基准 114（deps sync 命令行计入） | 行数断言原为 113，与实际 114 不符（BUG-20261222-016 加一行未同步基准）；方法名不变，用例名同步为「共 114 行」 | 分析侧修订：断言 113 → 114，错误消息、预期 4 注释、场景注释、用例名与单号注释同步；修订后当前代码上为绿，不登记红灯引用 | `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` |
| SC-01 atb --help 正常输出且全文没有条目编号 | 同文件 `testHelpOutputHasNoItemIds` | 不受影响 | deps sync 行是合法命令行且不带条目编号，无编号扫描当前绿（实测通过） | 保留不改，不登记 | 同上 |
| SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号 | 同文件 `testHelpAliasesShareCleanOutput` | 不受影响 | 同上（实测通过） | 保留不改，不登记 | 同上 |
| SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行 | 同文件 `testEveryLineIsTitleOrCommand` | 不受影响 | deps sync 行按命令行归类通过，证明没有说明行混入（实测通过）——本例是「不是说明行残留」的关键证据 | 保留不改，不登记（护栏用例） | 同上 |
| SC-03 atb apidocs 不带参数打印完整用法块且没有条目编号 | 同文件 `testApidocsUsageBlockHasNoItemIds` | 不受影响 | apidocs 用法模板本单未动（实测通过） | 保留不改，不登记 | 同上 |
| SC-04 atb apidocs 子命令不存在或缺必填参数打印用法且没有条目编号 | 同文件 `testApidocsErrorUsageHasNoItemIds` | 不受影响 | 同上（实测通过） | 保留不改，不登记 | 同上 |
| SC-07 独立 loop 帮助保留复跑说明且没有条目编号 | 同文件 `testLoopUsageHasNoItemIds` | 不受影响 | loop 帮助模板本单未动（实测通过） | 保留不改，不登记 | 同上 |
| SC-08 loop/run 参数错误保留用法且没有条目编号 | 同文件 `testBatchErrorUsageHasNoItemIds` | 不受影响 | 批量用法模板本单未动（实测通过） | 保留不改，不登记 | 同上 |

### 运行范围

- 依赖为项目清单声明的 `litenvi-node@1.3.0`，经 mock-agent 内存世界驱动真实 CLI（零真实进程）。
- 执行 `npm run lint`（0 错误 0 警告）。
- 执行 `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`（SC-01—SC-08 全部 8 例，8/8 绿）。
- 连带核查 `node --test scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs`（同走 `--help` 出口的守护文件，5/5 绿，确认无行数连带依赖）。

未覆盖：无。断言用法总行数的用例全仓仅 SC-02 一处（含发布构建与打包门禁用例在内无第二处比较用法行数）；产物只有 stdout/stderr 文本，无持久化与网页界面。

## 具体用例

### EXPECT-01 总帮助行数基准为 114 行

前置数据：无（空看板）。操作为从真实 CLI 入口执行 `atb --help` 并核对总行数与结构。deps sync 用法行是合法新命令行（BUG-20261222-016 引入），保留后总帮助共 114 行：第一行标题、第三行「用法：」、命令组之间恰好一个空行、末尾不留空行。

##### SC-02 说明段落全部消失，命令一条不少，共 114 行

豁免专用用例：这是既有 SC-02（`testProseRemovedAndCommandsIntact`）的行数校准与结构检查，分析侧已把断言与注释从 113 修订为 114（107 行旧基准 + 合回、全量测试留痕、复跑三行 + loop resume 用法一行 + deps 命令两行 + deps sync 命令一行），修订后在当前代码上即为绿（114 行实际成立），按分析阶段仅登记红灯用例的规则不附红灯引用；本例继续作为行数与结构的回归证据。
