## 用例统计

共四条红灯用例。SC-01、SC-05 对应总帮助，SC-07、SC-08 对应独立 loop 帮助及复用该模板的错误用法。新增两条均在同一文件，通过实际 CLI 比较退出码、输出通道、复跑说明和条目编号。保留原回调和全文断言，并在 `SC-01` 加验复跑说明仍存在，确保不能通过删除整行修复。

`SC-02` 原来锁定 107 行；`BUG-20261212-008` 停放分支把两条并发开发命令计入后为 109 行，本次再计入复跑命令得到 110 行。校准时保留标题、留白、末尾格式与原有命令检查。现有 `SC-06` 检查总帮助的行类型，`SC-03` 和 `SC-04` 检查 apidocs，预期均无需改变。

### 运行范围

- 依赖为项目清单声明的 `litenvi-node@1.1.0`，通过项目的模拟 Agent 环境运行真实 CLI。
- 执行 `npm run lint`。
- 执行 `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`。

未覆盖未知顶层命令（复用总帮助模板）、不打印该模板的参数错误和真正执行全量复跑的流程。没有网页、点击控件或持久化操作。

## 具体用例

### 1. `--help`、`help` 和 `-h` 均返回退出码 0，输出同一份总帮助。总帮助不出现实际需求或 Bug 编号，并保留 `atb loop fulltest --rerun` 命令和重新发起全量测试、记录真实结果的说明。

##### SC-01 总帮助保留复跑用法且没有条目编号

无前置条目，运行 `atb --help`。检查退出码、标题、既有命令和复跑用法说明，扫描 stdout 与 stderr 中的完整条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testHelpOutputHasNoItemIds"}
```

##### SC-05 三种入口输出一致且没有条目编号

依次运行三个入口，检查退出码为 0、stdout 逐字一致，并逐个扫描 stdout 和 stderr 中的完整条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testHelpAliasesShareCleanOutput"}
```

### 2. 总帮助保留现有标题、命令分组和换行格式，包含 110 行。以 `BUG-20261212-008` 校准的 109 行为基准，复跑命令额外占一行；去除编号无需删除整行。

豁免专用用例：这是现有 `SC-02` 的命令清单和行数校准；正确的 110 行在修复前已成立，按分析阶段仅登记红灯的规则，此处保留既有用例文字位置供回归验证。

### 3. 独立 loop 帮助和复用同一用法的 loop/run 参数错误均保留全量复跑命令及说明，输出不含实际条目编号。正常帮助写到标准输出并以 0 退出，参数错误写到标准错误并以 1 退出，未知子命令保留诊断。

##### SC-07 独立 loop 帮助保留复跑说明且无条目编号

无前置条目，运行 `atb loop --help`、`atb loop help` 和 `atb loop`。分别核对退出码 0、stdout 的复跑说明、stderr 为空及全文无条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testLoopUsageHasNoItemIds"}
```

##### SC-08 loop/run 参数错误保留用法且无条目编号

运行 `atb loop bogus`、`atb run`、`atb run receipt` 和 `atb run bogus demo`。分别核对退出码 1、stdout 为空、stderr 的复跑说明及未知命令诊断，扫描全部错误输出中的条目编号。

```code-ref-js
{"path":"scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs","method":"testBatchErrorUsageHasNoItemIds"}
```
