# 测试用例 — REQ-20261207-005 atb --help 文本去掉条目编号并加回归测试

> 草稿（登记阶段起草，分析阶段复核并确认）。TDD 流程：先列用例并跑红，再实现代码跑绿。

## 用例统计

- **总用例数**：6 例，全部在一个新文件 `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` 里。
- **真实行为用例与 TDD 红灯**：
  - **红灯 4 例（登记时实现前必红）**：SC-01、SC-02、SC-05、SC-06。现在 help 里还有 17 个条目编号和 21 行说明文字，这四例的断言不成立，所以是红；源码改完后转绿。
  - **守护用例 2 例（登记时已绿）**：SC-03、SC-04。`atb apidocs` 的用法输出现在就没有编号，这两例现在能过，作用是以后有人写进编号时立刻变红。
- **分组**（按规格，规格编号见 README「目标」）：
  - SPEC-01 `atb --help` 输出不含条目编号 → SC-01、SC-05，2 例。
  - SPEC-02 `atb --help` 只保留命令行 → SC-02、SC-06，2 例。
  - SPEC-03 `atb apidocs` 的用法输出不含条目编号 → SC-03、SC-04，2 例。
  - SPEC-04 新增测试守住上面三条 → 就是这 6 例本身，不单独立例。
- **测试文件与方法**：6 个具名测试回调，见各规格条目内的 `code-ref-js` 引用块。文件尚未创建，引用块在开发阶段写完测试后才能解析。
- **用例影响**：
  - 本单新增 6、修改 0、删除 0。
  - **受本单影响的既有用例 1 条，修改 1**：`scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs` 的 SC-CLIBIN-02 断言 help 输出包含 `npm install -g`。终端命令段删除后这条断言不成立。修订依据：人工于 2026-12-07 决定 help 只保留命令行、安装指引改由 README / GUIDE 说明（见 README「已确认的决定」第 1 项）。修订方式：保留「不再出现 cli install / cli uninstall / cli status」的断言，去掉「包含 npm install -g」的断言，用例名和注释同步改成「用法不再宣传自研安装器」。不放宽其余断言。
  - **已核查不受影响**：同文件 SC-CLIBIN-01（断言 help 含用法标题和 `atb show <ID>`，两者都保留）；`cli-bin-bug-20261127-001.test.mjs` 不对 help 原文做断言。已按被删段落里的字样（`npm install -g`、`npm pack`、`状态机：`、`批次子命令已移除`、各段标题）搜过 `scripts/tests/` 全目录，其余命中都在注释或页面用例里。
- **测试入口与装配（bin 分区）**：用 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）在内存世界里完整执行 `scripts/atb.mjs`，零真实进程。每例开始先 `i_resetHookWorld()`、把虚拟工作目录设为假项目根，结束时复位文件卷、子进程和进程状态的 mock。不 Mock 自研业务函数，help 和 apidocs 的输出都是真实生产逻辑打印的。
- **怎么判断「有条目编号」**：对输出全文用正则 `/\b(?:REQ|BUG)-\d{8}-\d{3}\b/` 匹配。它只认完整编号（`REQ-` 或 `BUG-` + 8 位数字 + 3 位数字），不会误伤 help 里的占位符 `<REQ-ID>`、`REQ-/BUG-`。断言失败时把匹配到的编号和所在行打出来，方便定位。
- **怎么判断「只剩命令行」**：不看源码，把输出的每一行归到五类之一——标题行、`用法：`、空行、命令行（以两个空格加 `atb ` 开头）、续行（至少 40 个空格缩进的非空行）。出现归不了类的内容就失败，并把那一行打出来。
- **实际运行命令**：`node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`
- **登记时的实际结果**：测试文件还没写，没有跑过。按现状推断 SC-01、SC-02、SC-05、SC-06 红，SC-03、SC-04 绿；开发阶段先写测试实跑确认，再改源码。
- **未覆盖范围**：真实终端里经 npm 安装的 `atb` 命令（符号链接、shell 包装脚本）不在常规入口覆盖内，和同目录既有用例口径一致；各命令组自己的用法文本（`atb refine`、`atb test` 等）本单未检查、未立例。

## 具体用例

### SPEC-01 `atb --help` 输出不含条目编号

规格原文：`atb --help` 的输出里不再出现任何条目编号（`atb help`、`atb -h` 是同一入口，一并干净）。

#### 正常流程

##### SC-01 `atb --help` 正常输出且全文没有条目编号

- **对应规格**：SPEC-01。
- **前置数据**：无（空看板）。
- **操作与预期**：Agent 从终端执行 `atb --help`。预期退出码为 0；标准输出里有用法标题「atb —— 智能体团队看板 CLI」和命令行「atb show <ID>」（证明命令真的执行了，不是空输出）；标准输出和标准错误合起来用正则找不到任何条目编号。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpOutputHasNoItemIds"
}
```

##### SC-05 `atb help` 与 `atb -h` 输出同一份用法且没有条目编号

- **对应规格**：SPEC-01。
- **前置数据**：无（空看板）。
- **操作与预期**：分别执行 `atb help` 和 `atb -h`。预期两个都退出码 0，输出与 `atb --help` 逐字相同，因此也没有条目编号。三种写法共用同一分支，这条用例守住「改了一处、三种入口都干净」。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpAliasesShareCleanOutput"
}
```

### SPEC-02 `atb --help` 只保留命令行

规格原文：删除每组命令前面的说明段落、两处括号说明行、终端命令整段、末尾的状态机一行；保留标题行、「用法：」、全部命令行及其续行、命令组之间的空行。

#### 正常流程

##### SC-02 说明段落全部消失，命令一条不少，共 109 行

- **对应规格**：SPEC-02（主）；关联 SPEC-01。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`。预期：
  1. 被删除的内容不再出现：各段标题的开头字样「终端命令（」「AI 测试（」「需求完善（」「发布文档 AI 总结（」「发布文档 AI 翻译（」「发布文档 AI 校对（」「AI 技能核对（」「提交索引（」，两条括号说明「（批次子命令已移除」「（人工触发的批量 commit」，npm 说明「npm install -g」「npm uninstall -g agent-team-board」，以及「状态机：」。
  2. 命令一条不少：从第一组到最后一组各取一条命令行仍在输出里，例如「atb init」「atb loop abort」「atb test next」「atb refine abort」「atb summary show」「atb translate done」「atb docscheck fail」「atb skillscheck show」「atb commit which」「atb prune-locks」「atb serve [--port N] [--open] [--log FILE]」。
  3. 四处只去编号的命令说明以改后文字出现：「交回分析：怀疑已确认用例有误时，」「交回分析：条目退回已接受、」「重试到待测试自动提交（幂等，」「挂起确认清单（自动提交不完整 / AI 分析问题）」。
  4. 输出共 109 行，第一行是标题，第三行是「用法：」。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testProseRemovedAndCommandsIntact"
}
```

##### SC-06 输出的每一行都是标题、`用法：`、空行、命令行或命令续行

- **对应规格**：SPEC-02。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`，把输出逐行归类。预期除标题行和「用法：」之外，每个非空行要么以两个空格加 `atb ` 开头（命令行），要么是至少 40 个空格缩进的续行；出现任何归不了类的行即失败，并输出那一行的内容和行号。这条用例不依赖具体文字，以后新增命令组时只要写成命令行就不会误报，写成说明段落才会失败。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testEveryLineIsTitleOrCommand"
}
```

### SPEC-03 `atb apidocs` 的用法输出不含条目编号

规格原文：`atb apidocs` 打印的用法文字（完整用法块和各子命令的一行用法）不含条目编号，退出码和现有文字不变。

#### 异常流程

##### SC-03 `atb apidocs` 不带参数时打印完整用法块、非 0 退出且没有条目编号

- **对应规格**：SPEC-03。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb apidocs`。预期退出码为 1（非 0）；标准错误以「✗ 用法：」开头；用法块里 6 条命令都在：`atb apidocs start`、`atb apidocs issue`、`atb apidocs done`、`atb apidocs fail`、`atb apidocs show`、`atb apidocs finalize`；标准输出和标准错误合起来找不到条目编号。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testApidocsUsageBlockHasNoItemIds"
}
```

##### SC-04 `atb apidocs` 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号

- **对应规格**：SPEC-03。
- **前置数据**：无（空看板）。
- **操作与预期**：依次执行五种错误输入：`atb apidocs bogus`（子命令不存在）、`atb apidocs start`（缺 `--id`）、`atb apidocs issue`（缺参数）、`atb apidocs done`（缺参数）、`atb apidocs finalize`（缺 `--id`）。预期每个都退出码 1，标准错误以「✗」开头；子命令不存在时打印完整用法块（含「✗ 用法：」），其余四种各打印一行「✗ 用法：atb apidocs <子命令>」；所有输出合起来找不到条目编号。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testApidocsErrorUsageHasNoItemIds"
}
```
