# 测试用例 — REQ-20261207-005 atb --help 文本去掉条目编号并加回归测试

> 草稿（登记阶段起草，分析阶段复核并确认）。TDD 流程：先列用例并跑红，再实现代码跑绿。

## 用例统计

- **总用例数**：8 例，全部在一个新文件 `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` 里。
- **真实行为用例与 TDD 红灯**：8 例全部是红灯（登记时实现前必红）。现在 help 里还有 17 个条目编号、21 行说明文字、39 条 Agent 命令，而且是中文；`atb apidocs` 的用法输出也是中文。所以八例的断言都不成立；源码改完后转绿。
- **分组**（按规格，规格编号见 README「目标」）：
  - SPEC-01 `atb --help` 输出不含条目编号 → SC-01、SC-05，2 例。
  - SPEC-02 `atb --help` 只保留命令行 → SC-02、SC-06，2 例。
  - SPEC-03 `atb apidocs` 的用法输出为英文且不含条目编号 → SC-03、SC-04，2 例。
  - SPEC-05 `atb --help` 响应为英文 → SC-07，1 例。
  - SPEC-06 `atb --help` 只列人的命令 → SC-08，1 例（命令数量、选项不变同时由 SC-02 覆盖）。
  - SPEC-04 新增测试守住以上各条 → 就是这 8 例本身，不单独立例。
  - SPEC-07 Agent 命令用法写进 `AGENTS.md` → 不立自动化用例，见下方「未覆盖范围」。
- **测试文件与方法**：8 个具名测试回调，见各规格条目内的 `code-ref-js` 引用块。文件尚未创建，引用块在开发阶段写完测试后才能解析。
- **用例影响**：
  - 本单新增 8、修改 0、删除 0。
  - **受本单影响的既有用例 3 条，修改 3**，都属于别的条目的已确认用例，修订依据是人工决定（README「已确认的决定」第 1、3 项，2026-12-07 与 2026-12-08）：

    | 用例 | 文件 | 修订方式 | 依据 |
    | ---- | ---- | ---- | ---- |
    | SC-CLIBIN-01 | `scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs` | 断言的标题由「atb —— 智能体团队看板 CLI」改成 `atb —— Agent Team Board CLI`，其余不动 | help 改为英文 |
    | SC-CLIBIN-02 | 同上 | 标题改成英文；保留「不再出现 cli install / cli uninstall / cli status」的断言，去掉「包含 npm install -g」的断言，用例名和注释同步改成「用法不再宣传自研安装器」 | help 改为英文；终端命令段删除、安装指引改由 README / GUIDE 说明 |
    | SC-ATB-01 | `scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs` | 断言的标题改成英文，其余不动 | help 改为英文 |

    三条都不放宽其余断言。
  - **已核查不受影响**：`cli-bin-bug-20261127-001.test.mjs` 对 help 的其余断言只有退出码。已按被删段落里的字样（`npm install -g`、`npm pack`、`状态机：`、`批次子命令已移除`、各段标题）搜过 `scripts/tests/` 全目录，其余命中都在注释或页面用例里。移出 help 的 39 条 Agent 命令，没有用例断言它们出现在总 help 里。
- **测试入口与装配（bin 分区）**：用 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）在内存世界里完整执行 `scripts/atb.mjs`，零真实进程。每例开始先 `i_resetHookWorld()`、把虚拟工作目录设为假项目根，结束时复位文件卷、子进程和进程状态的 mock。不 Mock 自研业务函数，help 和 apidocs 的输出都是真实生产逻辑打印的。
- **怎么判断「有条目编号」**：对输出全文用正则 `/\b(?:REQ|BUG)-\d{8}-\d{3}\b/` 匹配。它只认完整编号（`REQ-` 或 `BUG-` + 8 位数字 + 3 位数字），不会误伤 help 里的占位符 `<REQ-ID>`、`REQ-/BUG-`。断言失败时把匹配到的编号和所在行打出来。
- **怎么判断「是英文」**：对输出全文用正则 `/[\u4e00-\u9fff]/` 找汉字，出现任何一个就失败并打出所在行。`→`、`≤`、`…` 不是汉字，不误报。apidocs 两条例外：判断前先去掉 `--type` 的取值 `缺失`、`多余`。
- **怎么判断「只剩命令行」**：不看源码，把输出的每一行归到五类之一——标题行、`Usage:`、空行、命令行（以两个空格加 `atb ` 开头）、续行（至少 40 个空格缩进的非空行）。出现归不了类的内容就失败，并把那一行打出来。
- **怎么判断「只有人的命令」**：命令行恰好 31 条；再逐个检查 Agent 命令前缀（`atb claim`、`atb report`、`atb return-analysis`、`atb loop`、`atb run`、`atb test`、`atb refine`、`atb hold declare`、`atb summary file` / `done` / `fail`、`atb translate file` / `done` / `fail`、`atb docscheck file` / `done` / `fail`、`atb skillscheck issue` / `done` / `fail`），一条都不许出现。
- **实际运行命令**：`node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`
- **登记时的实际结果**：测试文件还没写，没有跑过。按现状推断 8 例全红；开发阶段先写测试实跑确认，再改源码。
- **未覆盖范围**：
  - 真实终端里经 npm 安装的 `atb` 命令（符号链接、shell 包装脚本）不在常规入口覆盖内，和同目录既有用例口径一致。
  - 各命令组自己的用法文本（`atb refine`、`atb test` 等）本单不改、不立例。
  - 英文说明的措辞是否准确只能靠人工评审，SC-07 只守「没有汉字」。
  - SPEC-07（Agent 命令用法写进 `AGENTS.md`）不立自动化用例：`AGENTS.md` 是根目录发布文档，仓库测试规范不鼓励用读取文档内容的检查代替行为验证，而且写进哪一份还没定。这一条由人工评审把关。

## 具体用例

### SPEC-01 `atb --help` 输出不含条目编号

规格原文：`atb --help` 的输出里不再出现任何条目编号（`atb help`、`atb -h` 是同一入口，一并干净）。

#### 正常流程

##### SC-01 `atb --help` 正常输出且全文没有条目编号

- **对应规格**：SPEC-01；关联 SPEC-05。
- **前置数据**：无（空看板）。
- **操作与预期**：Agent 从终端执行 `atb --help`。预期退出码为 0；标准输出第一行是 `atb —— Agent Team Board CLI`，第三行是 `Usage:`，并含命令行 `atb show <ID>`（证明命令真的执行了，不是空输出）；标准输出和标准错误合起来用正则找不到任何条目编号。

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

规格原文：删除每组命令前面的说明段落、两处括号说明行、终端命令整段、末尾的状态机一行；保留标题、表头 `Usage:`、命令行及其续行、命令组之间的空行。

#### 正常流程

##### SC-02 说明段落全部消失，31 条命令和选项与改动前一致，共 49 行

- **对应规格**：SPEC-02（主）；关联 SPEC-01、SPEC-05、SPEC-06。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`。预期：
  1. 被删除的内容不再出现：npm 说明 `npm install -g`、`npm uninstall -g agent-team-board`、`npm pack`，以及 `状态机` 三个字。
  2. 留下的 31 条命令逐条在输出里，「命令 + 选项」与改动前完全一致。用例里把 31 条列成清单断言，清单取自改动前的 help，例如 `atb new req  <title> [--desc <text>] [--accept]`、`atb status <ID> <status> [--force]`、`atb worktree-cleanup <ID> [--at-current]`、`atb hold answer <ID> --q <number> --text <answer> [--note <note>] [--by human]`、`atb list [--type req|bug] [--status <status>]`、`atb serve [--port N] [--open] [--log FILE]`。选项一个不少、不多。
  3. 输出共 49 行，第一行是 `atb —— Agent Team Board CLI`，第三行是 `Usage:`。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testProseRemovedAndCommandsIntact"
}
```

##### SC-06 输出的每一行都是标题、`Usage:`、空行、命令行或命令续行

- **对应规格**：SPEC-02。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`，把输出逐行归类。预期除标题行和 `Usage:` 之外，每个非空行要么以两个空格加 `atb ` 开头（命令行），要么是至少 40 个空格缩进的续行；出现任何归不了类的行即失败，并输出那一行的内容和行号。这条用例不依赖具体文字，以后新增命令时只要写成命令行就不会误报，写成说明段落才会失败。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testEveryLineIsTitleOrCommand"
}
```

### SPEC-03 `atb apidocs` 的用法输出为英文且不含条目编号

规格原文：`atb apidocs` 打印的用法文字也改为英文（完整用法块和各子命令的一行用法），不含条目编号，退出码不变。`--type` 实际接受的值 `缺失`、`多余` 保持不变。

#### 异常流程

##### SC-03 `atb apidocs` 不带参数时打印英文完整用法块、非 0 退出且没有条目编号

- **对应规格**：SPEC-03。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb apidocs`。预期退出码为 1（非 0）；标准错误以 `✗ Usage:` 开头；用法块里 6 条命令都在：`atb apidocs start`、`atb apidocs issue`、`atb apidocs done`、`atb apidocs fail`、`atb apidocs show`、`atb apidocs finalize`；标准输出和标准错误合起来找不到条目编号；去掉 `缺失`、`多余` 两个词后找不到汉字。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testApidocsUsageBlockHasNoItemIds"
}
```

##### SC-04 `atb apidocs` 子命令不存在或缺必填参数时打印英文用法、非 0 退出且没有条目编号

- **对应规格**：SPEC-03。
- **前置数据**：无（空看板）。
- **操作与预期**：依次执行五种错误输入：`atb apidocs bogus`（子命令不存在）、`atb apidocs start`（缺 `--id`）、`atb apidocs issue`（缺参数）、`atb apidocs done`（缺参数）、`atb apidocs finalize`（缺 `--id`）。预期每个都退出码 1，标准错误以 `✗` 开头；子命令不存在时打印完整英文用法块（含 `✗ Usage:`），其余四种各打印一行 `✗ Usage: atb apidocs <子命令> …`；所有输出合起来找不到条目编号，去掉 `缺失`、`多余` 两个词后找不到汉字。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testApidocsErrorUsageHasNoItemIds"
}
```

### SPEC-05 `atb --help` 响应为英文

规格原文：`atb --help` 的响应改为英文。标题是 `atb —— Agent Team Board CLI`，表头是 `Usage:`，每条命令后面的说明也是英文；命令、参数、选项一个不变，占位符随中文名改成英文。

#### 正常流程

##### SC-07 `atb --help` 输出里没有任何汉字

- **对应规格**：SPEC-05。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`。预期用正则在整个输出里找不到汉字；`→`、`≤`、`…` 这些符号保留，不算汉字。另断言两处占位符已是英文：`atb new req  <title> [--desc <text>] [--accept]` 和 `atb hold answer <ID> --q <number> --text <answer>`。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpOutputIsEnglish"
}
```

### SPEC-06 `atb --help` 只列人的命令

规格原文：`atb --help` 只列人能在终端用到的命令，共 31 条；Agent 用的 39 条命令从 help 里移出。

#### 正常流程

##### SC-08 `atb --help` 里恰好 31 条命令，Agent 命令一条都不在

- **对应规格**：SPEC-06；关联 SPEC-02。
- **前置数据**：无（空看板）。
- **操作与预期**：执行 `atb --help`，数以两个空格加 `atb ` 开头的行。预期恰好 31 条。再逐个检查 Agent 命令前缀：`atb claim`、`atb report`、`atb return-analysis`、`atb loop`、`atb run`、`atb test`、`atb refine`、`atb hold declare`、`atb summary file`、`atb summary done`、`atb summary fail`、`atb translate file`、`atb translate done`、`atb translate fail`、`atb docscheck file`、`atb docscheck done`、`atb docscheck fail`、`atb skillscheck issue`、`atb skillscheck done`、`atb skillscheck fail`，出现任何一个即失败并打出所在行。同时确认几条容易误删的人用命令还在：`atb status`、`atb hold answer`、`atb worktree-cleanup`、`atb summary start`、`atb summary show`、`atb skillscheck show`、`atb commit which`。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpListsHumanCommandsOnly"
}
```
