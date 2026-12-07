# 测试用例 — REQ-20261207-005 atb --help 文本去掉条目编号并加回归测试

> 登记阶段起草，2026-12-08 分析复核并实跑确认；同日开发交回分析（认领同步 dev 带入 REQ-20261201-006、BUG-20261207-007 的已合入行为），二次分析修订规格与用例，见「用例影响」。TDD 流程：先列用例跑红，再实现代码跑绿。

## 用例统计

- **总用例数**：6 例，全部在一个新文件 `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` 里（文件已随登记分析创建，6 个具名测试回调可被引用块解析）。
- **真实行为用例与 TDD 红灯**（2026-12-08 二次分析实跑结果，实现前）：
  - **红灯 6 例（实现前必红，实跑确认红）**：SC-01、SC-02、SC-05、SC-06、SC-03、SC-04。现在总 help 里还有 18 个条目编号和 23 行说明文字，`atb apidocs` 用法块里还有 1 个编号（BUG-20261207-007 写入），六例分别在「编号命中」「被删标记仍在」「说明行未归类」等断言处失败（ERR_ASSERTION），源码改完后转绿。
  - SC-03、SC-04 登记时是绿灯守护用例（当时 apidocs 用法块没有编号）；2026-12-08 dev 合入 BUG-20261207-007 后转红——这正是守护用例的预期行为：有人往文本里写编号，用例立刻拦住。
- **引用登记口径**：本文件 6 个引用块在领取时已存在，本轮二次分析只改了 SC-02 的测试体与用例标题（引用块的 path / method 原文未变，仍与领取记录逐字一致），按「领取时已有的登记不再要求红灯、不重跑 lint」的口径，完善回执不重复核验它们；本轮分析仍实际执行了整个测试文件并把真实红绿记录如上。SPEC-04 的条目引用块复用 SC-06 的登记（两者指向同一用例，属父项共用），同样为领取时已有登记。
- **分组**（按规格，规格编号见 README「规格」）：
  - SPEC-01 `atb --help` 输出不含条目编号 → SC-01、SC-05，2 例。
  - SPEC-02 `atb --help` 只保留命令行 → SC-02、SC-06，2 例。
  - SPEC-03 `atb apidocs` 的用法输出不含条目编号 → SC-03、SC-04，2 例。
  - SPEC-04 新增测试守住上面三条 → 由上述 6 例共同落实，不单独立例（见该规格条目内的豁免说明）。
- **测试文件与方法**：6 个具名测试回调，见各规格条目内的 `code-ref-js` 引用块。
- **用例影响**：
  - 本单新增 6（登记轮）、删除 0。2026-12-08 二次分析（开发交回，dev 同步带入 REQ-20261201-006、BUG-20261207-007 的已合入行为）修订本单用例 1 条、连带修订他单用例 1 条、文档同步 2 处：
  - **SC-02（本单用例，二次分析修订测试体）**：`scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` → `testProseRemovedAndCommandsIntact`。规格变化：基线从 131 行变 142 行，行数目标 109 → 117，删除清单加入「API 接口文档查漏补缺」段题 2 行，新增「末尾不留空行」。受影响断言：被删标记清单（加 1 个段题标记）、保留命令清单（加 `atb apidocs start` 代表）、行数断言（109 → 117）与末尾空行断言，注释与用例标题同步。修订原因：README SPEC-02 按 dev 同步后的基线修订（见 README「与已合入 dev 行为的对齐」）。
  - **SC-APR-01（BUG-20261207-007 的已确认用例，二次分析连带修订）**：`scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` → `test_SC_APR_01_总帮助列出apidocs命令组`。规格变化：本单删除各组说明段落（含 apidocs 段题），而该用例断言总 help 含 `apidocs.lock`、`docscheck.lock`、`skillscheck.lock` 三处锁说明——已核实这三个字样在删除范围内只存在于段题里（USAGE 模板内各仅一处），段题删除后必然失败。修订方式：保留「总 help 列出 apidocs 全部 7 条命令」「对照组 docscheck / skillscheck 两组还在」（对照组改用命令行检索），3 处锁说明断言退役；用例注释与该单 README EXPECT-01、test-cases.md 同步。修订依据：本单登记时人工已接受的「删除每组命令前面的说明段落」范围——他单用例断言了本单确认要删的文本，与上一轮修订 SC-CLIBIN-02 同一处理方式（见 README「已确认的决定」的范围口径补充）。
  - **SC-03、SC-04（本单用例，只改文档不改代码）**：登记时按「apidocs 用法块无编号」记绿灯；dev 合入 BUG-20261207-007 后 `draft-prompt` 行带上了编号，前提不成立，两例的「实际结果」改为红灯（编号命中 `BUG-20261207-007`），本文件 SPEC-03 的规格原文引用同步。测试代码无需修改——「全文无编号」断言本身就是在拦这个编号。
  - **上一轮已完成的既有用例修订（2026-12-08 分析复核轮）**：`scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs` 的 SC-CLIBIN-02 原断言 help 输出包含 `npm install -g`，终端命令段删除后该断言不成立。修订依据：人工于 2026-12-07 决定 help 只保留命令行、安装指引改由 README / GUIDE 说明（见 README「已确认的决定」第 1 项）。修订方式：保留「不再出现 cli install / cli uninstall / cli status」的断言，去掉「包含 npm install -g」的断言，用例名、注释与具名回调同步改为「用法不再宣传自研安装器」。修订后实跑 `node --test scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs` 4 例全部通过，`npx eslint --max-warnings 0` 同文件零错误零警告；REQ-20261116-001 的 README SPEC-02 已同步加注调整说明、其 test-cases.md 已同步引用与方法名。
  - **已核查不受影响**：同文件 SC-CLIBIN-01（断言 help 含用法标题和 `atb show <ID>`，两者都保留）；`cli-bin-bug-20261127-001.test.mjs` 不对 help 原文做断言。BUG-20261207-007 的另两例：SC-APR-02 断言 apidocs 用法块列 7 个子命令（不触及编号与锁字样）、SC-APR-03 断言注册表与看板页（不读总 help），均不受影响；`api-docs-req-20261201-006`、`build-api-docs-req-20261201-006`、`api-docs-bin-shell-bug-20261207-006` 都不断言总 help 的段题或 `draft-prompt` 行。已按被删段落里的字样（`npm install -g`、`npm pack`、`状态机：`、`批次子命令已移除`、各段标题、五个锁名）搜过 `scripts/tests/` 全目录，除上述 SC-APR-01 外，其余命中都在注释或页面用例里。
- **测试入口与装配（bin 分区）**：用 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）在内存世界里完整执行 `scripts/atb.mjs`，零真实进程。每例开始先 `i_resetHookWorld()`、把虚拟工作目录设为假项目根，结束时复位文件卷、子进程和进程状态的 mock。不 Mock 自研业务函数，help 和 apidocs 的输出都是真实生产逻辑打印的。假世界退出标记（`✗ ProcessExitError` 行）是装配噪音，「只打印一行用法」类断言先过滤该标记行，退出码语义由退出码断言单独核验。
- **怎么判断「有条目编号」**：对输出全文用正则 `/\b(?:REQ|BUG)-\d{8}-\d{3}\b/` 匹配。它只认完整编号（`REQ-` 或 `BUG-` + 8 位数字 + 3 位数字），不会误伤 help 里的占位符 `<REQ-ID>`、`REQ-/BUG-`。断言失败时把匹配到的编号和所在行打出来，方便定位。
- **怎么判断「只剩命令行」**：不看源码，把输出的每一行归到五类之一——标题行、`用法：`、空行、命令行（以两个空格加 `atb ` 开头）、续行（至少 40 个空格缩进的非空行）。出现归不了类的内容就失败，并把那一行打出来。
- **实际运行命令**：`node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`
- **当前实际结果（2026-12-08 二次分析实测）**：6 例执行，6 红（SC-01、SC-02、SC-05、SC-06、SC-03、SC-04），失败断言均为 ERR_ASSERTION，套件退出码 1；`npx eslint --max-warnings 0 scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` 零错误零警告。登记时为 4 红 2 绿（SC-03、SC-04 绿），SC-03、SC-04 转红的来由见「用例影响」。开发阶段实现 README 规格后复跑应 6 例全绿、套件退出码 0。
- **未覆盖范围**：真实终端里经 npm 安装的 `atb` 命令（符号链接、shell 包装脚本）不在常规入口覆盖内，和同目录既有用例口径一致；各命令组自己的用法文本（`atb refine`、`atb test` 等）本单未检查、未立例。

## 具体用例

### SPEC-01 `atb --help` 输出不含条目编号

规格原文：`atb --help` 的输出里不再出现任何条目编号（`atb help`、`atb -h` 是同一入口，一并干净）。

#### 正常流程

##### SC-01 `atb --help` 正常输出且全文没有条目编号

- **对应规格**：SPEC-01。
- **前置数据**：无（空看板）。
- **操作与预期**：Agent 从终端执行 `atb --help`。预期退出码为 0；标准输出里有用法标题「atb —— 智能体团队看板 CLI」和命令行「atb show <ID>」（证明命令真的执行了，不是空输出）；标准输出和标准错误合起来用正则找不到任何条目编号。
- **实际结果**：红灯（编号命中于「交回分析（REQ-20261125-005）」等 15 行，合计 18 个编号）。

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
- **实际结果**：红灯（同 SC-01，编号命中）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpAliasesShareCleanOutput"
}
```

### SPEC-02 `atb --help` 只保留命令行

规格原文：`atb --help` 只保留命令行：删除每组命令前面的说明段落、两处括号说明行、终端命令整段（含两行 npm 说明）与末尾的状态机一行；删除后清掉残留的多余空行——终端命令段与 AI 测试段之间残留的相邻两个空行并为一个，状态机行删除后行尾残留的空行一并去掉，让输出以最后一条命令行结尾；保留标题行、「用法：」、全部命令行和它们的续行、命令组之间的空行，输出从 142 行变成 117 行。

#### 正常流程

##### SC-02 说明段落全部消失，命令一条不少，共 117 行

- **对应规格**：SPEC-02（主）；关联 SPEC-01。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`。预期：
  1. 被删除的内容不再出现：各段标题的开头字样「终端命令（」「AI 测试（」「需求完善（」「发布文档 AI 总结（」「发布文档 AI 翻译（」「发布文档 AI 校对（」「API 接口文档查漏补缺（」「提交索引（」，两条括号说明「（批次子命令已移除」「（人工触发的批量 commit」，npm 说明「npm install -g」「npm uninstall -g agent-team-board」，以及「状态机：」。AI 技能核对段的标题带编号取唯一标记「AI 技能核对（REQ-20261201-007」——不带编号的「AI 技能核对（」也出现在保留的命令说明「启动一轮 AI 技能核对（返回 runId…」里，用它会把修好后的输出误判成失败。
  2. 命令一条不少：从第一组到最后一组各取一条命令行仍在输出里，例如「atb init」「atb loop abort」「atb test next」「atb refine abort」「atb summary show」「atb translate done」「atb docscheck fail」「atb skillscheck show」「atb apidocs start」「atb commit which」「atb prune-locks」「atb serve [--port N] [--open] [--log FILE]」。
  3. 四处只去编号的命令说明以改后文字出现：「交回分析：怀疑已确认用例有误时，」「交回分析：条目退回已接受、」「重试到待测试自动提交（幂等，」「挂起确认清单（自动提交不完整 / AI 分析问题）」。
  4. 输出共 117 行（删 23 行说明、终端命令段与 AI 测试段之间残留的相邻两空行并为一个、末尾空行去掉），第一行是标题，第三行是「用法：」，全文没有连续空行，最后一行是命令行。
- **实际结果**：红灯（「终端命令（」等标记仍在输出里，且当前 142 行 ≠ 117）。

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
- **实际结果**：红灯（说明段落行全部无法归类）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testEveryLineIsTitleOrCommand"
}
```

### SPEC-03 `atb apidocs` 的用法输出不含条目编号

规格原文：`atb apidocs` 打印的用法文字（完整用法块和各子命令的一行用法）不含条目编号；唯一要改的文字是完整用法块里 `atb apidocs draft-prompt` 一行的括号说明——去掉「BUG-20261207-007 补登记；」这段追溯字样，改成与总 help 同一命令一致的「重新输出查漏补缺提示词（缺省 --run 用该版本最新 run）」，其余文字一字不动。

#### 异常流程

##### SC-03 `atb apidocs` 不带参数时打印完整用法块、非 0 退出且没有条目编号

- **对应规格**：SPEC-03。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb apidocs`。预期退出码为 1（非 0）；标准错误以「✗ 用法：」开头；用法块里 `start`、`issue`、`done`、`fail`、`show`、`finalize` 六条命令都在；标准输出和标准错误合起来找不到条目编号。
- **实际结果**：红灯（用法块 `draft-prompt` 行命中编号 `BUG-20261207-007`）。登记时为绿灯（当时用法块没有编号），2026-12-08 dev 合入 BUG-20261207-007 后按守护用例的预期转红；实现 SPEC-03（去掉该编号）后转绿。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testApidocsUsageBlockHasNoItemIds"
}
```

##### SC-04 `atb apidocs` 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号

- **对应规格**：SPEC-03。
- **前置数据**：无（空看板）。
- **操作与预期**：依次执行五种错误输入：`atb apidocs bogus`（子命令不存在）、`atb apidocs start`（缺 `--id`）、`atb apidocs issue`（缺参数）、`atb apidocs done`（缺参数）、`atb apidocs finalize`（缺 `--id`）。预期每个都退出码 1，标准错误以「✗」开头；子命令不存在时打印完整用法块（含「✗ 用法：」），其余四种各打印一行「✗ 用法：atb apidocs <子命令>」（逐行断言只数内容行，假世界的退出标记行不算）；所有输出合起来找不到条目编号。
- **实际结果**：红灯（子命令不存在时的完整用法块在 `draft-prompt` 行命中编号 `BUG-20261207-007`）。登记时为绿灯，转红来由同 SC-03；实现 SPEC-03 后转绿。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testApidocsErrorUsageHasNoItemIds"
}
```

### SPEC-04 新增测试守住上面三条规格

规格原文：新增测试用例守住上面三条规格：以后再有人往这些文本里写条目编号或说明段落时，测试会直接失败。

这条规格是元规格，它的落实物就是上面 SC-01～SC-06 六个用例组成的整体：SC-01、SC-05 守「不出现条目编号」，SC-02、SC-06 守「只保留命令行」，SC-03、SC-04 守 apidocs 用法输出干净。以后有人往这些文本里写回编号或说明段落，对应用例立即变红，不需要也不应该再立第 7 个专用用例。

豁免专用用例：SPEC-04 的专用落实就是上述 6 个用例的整体，无第 7 个专用用例可立；本条引用块复用其中不依赖具体文字的 SC-06 登记作为代表。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testEveryLineIsTitleOrCommand"
}
```
