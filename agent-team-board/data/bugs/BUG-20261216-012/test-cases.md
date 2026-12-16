# BUG-20261216-012 用例

## 用例统计

共 7 例，分布在两个守护文件：红灯登记 5 例（SC-01、SC-05、SC-07、SC-08、SC-09，对应 EXPECT-01，当前红在输出含「；BUG-20261216-004」括注，开发删括注后转绿；SC-09 在第二个守护文件，是按被改入口反查补入的）；行数校准 1 例（SC-02，对应 EXPECT-02，分析侧已把断言 110 修订为 111，修订后在当前代码上即为绿，故不登记红灯引用）；不受影响核查 1 例组（SC-03、SC-04、SC-06、SC-10，见下方影响说明）。均为既有守护用例，本轮没有新增用例文件。

### 用例影响说明

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 atb --help 正常输出且全文没有条目编号 | 同文件 `testHelpOutputHasNoItemIds` | EXPECT-01：帮助全文无条目编号 | 输入不变；「无编号」断言当前红（命中 loop resume 行括注） | 保留不改，登记引用作红灯证据；开发删两处括注后转绿 | `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` |
| SC-02 说明段落全部消失，命令一条不少，共 111 行 | 同文件 `testProseRemovedAndCommandsIntact` | EXPECT-02：行数基准 111（loop resume 用法行计入） | 行数断言原为 110，与实际 111 不符（BUG-20261216-004 加行未同步基准） | 分析侧修订：断言 110 → 111，场景注释、基准说明、用例名与单号注释同步；修订后当前代码上为绿，修复括注后仍绿，不登记红灯引用 | 同上 |
| SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号 | 同文件 `testHelpAliasesShareCleanOutput` | EXPECT-01 | 输入不变；三入口「无编号」断言当前红 | 保留不改，登记引用作红灯证据 | 同上 |
| SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行 | 同文件 `testEveryLineIsTitleOrCommand` | 不受影响 | loop resume 行是合法命令行，分类断言不受括注影响（当前绿，实测通过） | 保留不改，不登记（护栏用例、与本单预期行为无新增对应） | 同上 |
| SC-03 apidocs 不带参数打印完整用法块且没有条目编号 | 同文件 `testApidocsUsageBlockHasNoItemIds` | 不受影响 | apidocs 用法模板无编号（全文件正则核查），当前绿 | 保留不改，不登记 | 同上 |
| SC-04 apidocs 子命令不存在或缺必填参数打印用法且没有条目编号 | 同文件 `testApidocsErrorUsageHasNoItemIds` | 不受影响 | 同上，当前绿 | 保留不改，不登记 | 同上 |
| SC-07 独立 loop 帮助保留复跑说明且没有条目编号 | 同文件 `testLoopUsageHasNoItemIds` | EXPECT-01：loop 三入口帮助无编号 | 输入不变；「无编号」断言当前红（BATCH_USAGE 括注） | 保留不改，登记引用作红灯证据 | 同上 |
| SC-08 loop/run 参数错误保留用法且没有条目编号 | 同文件 `testBatchErrorUsageHasNoItemIds` | EXPECT-01：参数错误用法无编号 | 输入不变；「无编号」断言当前红 | 保留不改，登记引用作红灯证据 | 同上 |
| SC-09（条目内编号；实际用例名为「SC-02 子命令迁移提示报错与初始化输出全文没有条目编号」） | scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs `testCliErrorsHaveNoItemIds` | EXPECT-01：run receipt 缺参数打印的用法块无编号 | 输入不变；「无编号」断言当前红——run receipt 用法块（BATCH_USAGE）第 7 行命中同一括注，实测诊断佐证 | 保留不改，登记引用作红灯证据；按被改入口（BATCH_USAGE）反查全部守护文件后补入，防止只盯一个文件 | `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` |
| SC-10（条目内编号；实际用例名为「SC-01 atb refine 子命令用法全文没有条目编号」） | 同上文件 `testRefineUsageHasNoItemIds` | 不受影响 | refine 用法模板（REFINE_USAGE）无编号（全文件正则核查），当前绿 | 保留不改，不登记 | 同上 |

### 运行范围

- 依赖为项目清单声明的 `litenvi-node@1.2.0`，经 mock-agent 内存世界驱动真实 CLI（零真实进程）。
- 执行 `npm run lint`。
- 执行 `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`（SC-01、SC-02、SC-03、SC-04、SC-05、SC-06、SC-07、SC-08）。
- 执行 `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`（SC-09、SC-10）。

未覆盖：无。帮助出口已按入口列全——总帮助三入口与未知命令回显、loop 帮助三入口、loop/run 参数错误、run receipt 用法块（SC-09）、refine 与 apidocs 用法出口（不受影响组）；产物只有 stdout/stderr 文本，无持久化与网页界面。scripts/atb.mjs 代码注释里的 BUG-20261216-004 编号不进输出、不在 EXPECT-01 范围（见 README 范围说明）。

## 具体用例

### EXPECT-01 帮助与用法输出全文无条目编号

前置数据：无（空看板）。操作均为从真实 CLI 入口执行命令并检查退出码、输出与编号扫描；编号口径同守护正则（REQ-/BUG- + 8 位日期 + 3 位序号，不误伤 `<REQ-ID>` 等占位写法）。当前 5 例红在同一文本「（幂等；BUG-20261216-004）」，开发删掉 scripts/atb.mjs 第 126、1906 行的「；BUG-20261216-004」括注（只删括注、不删整行）后应全部转绿。

##### SC-01 atb --help 正常输出且全文没有条目编号

运行 `atb --help`：退出码 0，含用法标题、atb show 命令行与复跑说明（命令真实执行基线），标准输出与标准错误合起来没有任何条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testHelpOutputHasNoItemIds"}
```

##### SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号

依次运行三个帮助入口：都退出码 0、输出逐字相同，且每个入口的全文都没有条目编号——改一处必须三种入口同时干净。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testHelpAliasesShareCleanOutput"}
```

##### SC-07 独立 loop 帮助保留复跑说明且没有条目编号

运行 `atb loop --help`、`atb loop help` 和不带参数的 `atb loop`：退出码 0、标准错误为空、复跑命令和说明在标准输出，三个入口的全文都没有条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testLoopUsageHasNoItemIds"}
```

##### SC-08 loop/run 参数错误保留用法且没有条目编号

运行 `atb loop bogus`、`atb run`、`atb run receipt`、`atb run bogus demo`：退出码 1、标准输出为空、保留对应诊断与含复跑说明的用法，全部错误输出没有条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testBatchErrorUsageHasNoItemIds"}
```

##### SC-09 子命令迁移提示报错与初始化输出全文没有条目编号（条目内编号 SC-09；实际用例名以文件内为准）

依次运行 batch / test / commit which / summary / translate / docscheck / skillscheck / run receipt（缺参数）八个报错入口与 init、new、status 非法流转：各入口退出码与改前一致、输出非空，全部输出合并搜不到任何条目编号——其中 run receipt 缺参数打印的用法块（BATCH_USAGE）是本单命中的登记位置，当前红在「BUG-20261216-004」括注。

```code-ref-js
{"path":"scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs","method":"testCliErrorsHaveNoItemIds"}
```

### EXPECT-02 总帮助行数基准为 111 行

loop resume 用法行保留（只删行内括注），总帮助共 111 行：第一行标题、第三行「用法：」、命令组之间恰好一个空行、末尾不留空行。

##### SC-02 说明段落全部消失，命令一条不少，共 111 行

豁免专用用例：这是既有 SC-02（`testProseRemovedAndCommandsIntact`）的行数校准与结构检查，分析侧已把断言与注释从 110 修订为 111（107 行旧基准 + 并发开发、复跑命令三行 + loop resume 用法一行），修订后在当前代码上即为绿（111 行实际成立），按分析阶段仅登记红灯的规则不附红灯引用；修复括注后该例继续作为行数与结构的回归证据。
