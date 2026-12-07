# 设计 — REQ-20261207-005 atb --help 文本去掉条目编号并加回归测试

> 草稿（登记阶段由 Agent 起草，分析阶段复核）。人可随时批注。

## 背景

终端执行 `atb --help` 打印的用法说明是一段固定文本，写在 `scripts/atb.mjs` 的常量 `USAGE` 里（约第 90 到 220 行）。`atb help`、`atb -h` 和不带任何参数走的是同一分支（`scripts/atb.mjs` 第 286 行），输出完全一样。

现在的输出共 131 行、70 条命令，其中带条目编号的有 14 行、合计 17 个编号，整份是中文，而且人的命令和 Agent 的命令混排。

`atb apidocs` 的用法文本在同一个文件里（用法块常量开头约第 1653 行，各子命令缺参数时的一行用法约第 1672 到 1744 行）。

最终落到源码里的 help 是一份全新的英文文本，共 49 行、31 条命令，见下面「一」。原先讨论的「在中文文本上删 21 行、改 4 行」不再需要逐步执行，这里只保留结论作为对照。

## 方案

### 一、新的 `atb --help` 全文（对应 SPEC-01、02、05、06）

开发时把下面 49 行原样写进常量 `USAGE`：

```text
atb —— Agent Team Board CLI

Usage:
  atb init                                     Initialize agent-team-board/ (data/ user data + runtime/ app data)
  atb migrate                                  Migrate the old layout (docs/agent-team-board/) to the new one (idempotent)
  atb rebuild                                  Rebuild item status from git history (restore the board after clone;
                                               allowed only when runtime item status is empty; read-only on git, makes no commits)
  atb new req  <title> [--desc <text>] [--accept]  Create a requirement (default status submitted; --accept creates and accepts in one step)
  atb new bug  <title> [--desc <text>] [--accept]  Create a bug (default status submitted; --accept creates and accepts in one step;
                                               always a standalone bug; record the source of introduction in design.md)
  atb rename <ID> <new title> [--desc <text|->]  Change the title and description of a submitted item (--desc - reads multi-line text from stdin;
                                               title may be omitted to change the description only; title and description are saved together)
  atb delete <ID>                              Delete a submitted item (the whole directory is removed and cannot be recovered; the associated worktree and committed item-specific test files are cleaned up as well)
  atb status <ID> <status> [--force]           Change item status; accepted/planned/done are for humans in the terminal only;
                                               --force bypasses the confirm-complete block raised by unanswered pending decisions (after explicit second confirmation)
  atb worktree-cleanup <ID> [--at-current]     Retry cleanup of the worktree of an item already merged back; --at-current re-verifies on the current dev that contains the original merge commit;
                                               --release --reason "<reason>" lifts the cleanup record (human only): no re-verification,
                                               the worktree and branch are kept and the item can be claimed again to continue
  atb hold list [--all]                        List of items awaiting human confirmation (waiting time / unanswered count / reason; persists after the run ends)
  atb hold show <ID>                           Details of one (question list / answer progress / event log)
  atb hold answer <ID> --q <number> --text <answer> [--note <note>] [--by human]
                                               Human supplies the decision (human only; drafts allowed; resume is disabled while answers are missing)
  atb hold resume <ID> [--by human]            Human resumes work (all decisions answered → the item returns to the planned queue to be picked up again)
  atb hold cancel <ID> [--note <note>] [--by human]
                                               Human voids the declaration (item status is unchanged)
  atb confirm list [--all]                     List of pending confirmations (incomplete auto-commit / AI analysis issues)
  atb confirm show <ID>                        Details of one (file status / questions and answers / verification result / event log)
  atb list [--type req|bug] [--status <status>]  List items (--json prints JSON)
  atb show <ID>                                Show item details (--json prints JSON)
  atb move <BUG-ID> [--req <REQ-ID>|--standalone]
                                               Move a bug's parent requirement
  atb prune-locks [--dry-run]                  Remove stale claim locks (item not in progress / missing / expired locks)
  atb serve [--port N] [--open] [--log FILE]   Start the board server in the background; --open also opens the system browser

  atb summary start --id <BLD-ID> [--by session]  Start an AI summary run (returns runId + prompt)
  atb summary show [RUN-ID]                    Progress view (x/4, current file, lock usage)

  atb translate start --id <BLD-ID> [--by session]  Start an AI translation run (available once the default-language files are 4/4 reviewed;
                                               returns runId + prompt; uses the latest on-disk baseline when it changes)
  atb translate show [RUN-ID]                   Progress view (x/N, current file, lock usage; defaults to the latest run)

  atb docscheck start --id <BLD-ID> [--by session]  Start an AI proofreading run (default-language files start as pending; returns runId + prompt)
  atb docscheck show [RUN-ID]                   Result view (pass/fail/pending, issue list; defaults to the latest run)

  atb skillscheck start --id <BLD-ID> [--by session]  Start an AI skills check run (returns runId + prompt; available once all default-language documents are reviewed)
  atb skillscheck show [RUN-ID]                   Result view (list / suggestions / decisions / lock usage; defaults to the latest run)

  atb commit log <ITEM-ID>                     List all commits of an item (hash + message; ledger merged with git history)
  atb commit which <HASH|message>              Find the item from a commit (the message contains an ID REQ-/BUG-)
```

和改动前相比：70 条命令里留 31 条，每条命令和它的选项与改动前逐条核对过、完全一致；说明文字和占位符换成英文；所有段落说明、括号说明、终端命令段、状态机一行都不再有。git 历史里没有找到更早的英文版本，这份是重新翻译的，不是恢复旧文本。

### 二、哪 31 条留、哪 39 条走（对应 SPEC-06）

划分依据是「人平时会不会在终端敲它」。看命令的读者写的是 worker、Agent、QA 子代理、主调度的，归 Agent；写人工专属的，或由人在终端发起、查看的，归人。

| 归属 | 命令 | 条数 |
| ---- | ---- | ---- |
| 人 | `init`、`migrate`、`rebuild`、`new req`、`new bug`、`rename`、`delete`、`status`、`worktree-cleanup` | 9 |
| 人 | `hold list`、`hold show`、`hold answer`、`hold resume`、`hold cancel`、`confirm list`、`confirm show` | 7 |
| 人 | `list`、`show`、`move`、`prune-locks`、`serve`、`commit log`、`commit which` | 7 |
| 人 | `summary start`、`summary show`、`translate start`、`translate show`、`docscheck start`、`docscheck show`、`skillscheck start`、`skillscheck show` | 8 |
| Agent | `claim`、`report`、`return-analysis`、`hold declare`、`refine hold` | 5 |
| Agent | `loop next`、`loop check`、`loop prompt`、`loop abort`、`run receipt`（3 种）、`run release`、`run autocommit` | 9 |
| Agent | `test next`、`test check`、`test prompt`、`test abort`、`test done`、`test fail`、`test release` | 7 |
| Agent | `refine next`、`refine done`、`refine fail`、`refine release`、`refine check`、`refine abort` | 6 |
| Agent | `summary file`、`summary done`、`summary fail`、`translate file`、`translate done`、`translate fail`、`docscheck file`、`docscheck done`、`docscheck fail`、`skillscheck issue`、`skillscheck done`、`skillscheck fail` | 12 |

合计人 31、Agent 39。

三处是我按现有文档的口径判断的，请评审时留意：

- **`claim`、`report`、`return-analysis` 归 Agent。** 根 `AGENTS.md` 写的是「Agent 的常规状态操作只有 claim 与 report」，所以按 Agent 命令处理。人在终端也能敲，但不是设计给读者的用法。
- **发布文档四组里只留 `start` 和 `show`。** 这两组是人在终端或看板上点一下启动、再查看进度；`file`、`done`、`fail`、`issue` 是 AI 干活时交的回执，归 Agent。
- **`worktree-cleanup` 留在 help。** 它是人工在终端重试清理的命令，`--release` 还是人工专属。

### 三、移出的 Agent 命令写进 `AGENTS.md`（对应 SPEC-07）

人工要求：`atb --help` 只打印给人能用到的命令，Agent 命令和状态守卫相关命令的用法体现在 `AGENTS.md` 里。

- **写什么**：39 条 Agent 命令的用法，加上状态守卫会拦的人工专属命令的说明（`atb status`、`atb hold answer` / `resume` / `cancel` 只能人在终端执行，Agent 调用会被拦）。
- **英文写法**：如果 `AGENTS.md` 要英文版，39 条命令的英文说明如下，开发时可直接取用。续行里的缩进以实际落文为准。

```text
  atb claim <ID> [--by <session>]              Claim an item (accepted/planned → in-progress, atomic lock)
  atb report <ID> [--framework name] [--summary text] [--by session] [--run RUN-ID]
                                               Write test-report.md and mark the item as awaiting human confirmation (--run links a batch run)
  atb return-analysis <ID> --reason <short> [--by session]
                                               Return for analysis: when a confirmed test case looks wrong,
                                               the item goes back to accepted, the worktree is parked and AI analysis runs again
  atb hold declare <ID> (--question <question>)... [--reason <short>] [--run RUN-ID] [--by session]
                                               Worker declares the item needs a human decision (with a question list; still followed by a blocked receipt)
  atb refine hold <RUN-ID> --reason <short> (--question <question>)... [--background <text>]
                                               Worker declares the analysis on hold (awaiting human confirmation of the analysis; only this item is held, the queue continues)
  atb loop next [--by session]                 Worker picks up one item (atomic reservation + implementation mutex; picking up starts a new run; the queue only looks at item status)
  atb loop check                               Minimal check for the main dispatcher (current item / counts / nextAction, ≤2KiB)
  atb loop prompt [--json]                     Print the main dispatcher prompt (paste into an Agent session to start a run)
  atb loop abort                               Abort the run (stop dispatching further items; in-flight ones must be stopped manually)
  atb run receipt <RUN-ID> --result reported --report-ref <file>
                                               Report receipt (reported requires --report-ref: path of the item test-report, relative)
  atb run receipt <RUN-ID> --result blocked|failed --reason <short>
                                               [--safe-to-continue|--no-safe-to-continue]
  atb run receipt <RUN-ID> --result returned --reason <short>
                                               Return for analysis: the item goes back to accepted and
                                               the worktree is parked pending re-analysis
                                               Blocked/failed receipt (reason required; ≤2KiB, put long errors in a file and reference it)
  atb run release <RUN-ID> [--reason <short>]  Release a reservation that was never claimed (e.g. switch item after a claim conflict)
  atb run autocommit <RUN-ID>                  Retry the auto-commit to the awaiting-test state (idempotent;
                                               committed groups are not repeated; only reported runs can retry)
  atb test next [--by session]                 QA sub-agent picks up one item awaiting test (receipt includes the worktree path, item directory and QA guide)
  atb test check                               Minimal check for the main dispatcher (≤2KiB; nextAction=dispatch can pick up / continue wait for receipts / stop finished)
  atb test prompt [--json]                     Print the main dispatcher prompt (paste into an Agent session to start a run)
  atb test abort                               Abort the run (stop dispatching further items; in-flight ones must be stopped manually in the sub-agent session)
  atb test done <RUN-ID> --summary <summary> [--issue <issue>]...
                                               Completion receipt (add-cases-only verification: existing cases unchanged, lint 0 errors 0 warnings, new cases really executed;
                                               green and red are both recorded as-is, red does not fail verification; the run completes only after a successful merge, and red sends the item back to planned)
  atb test fail <RUN-ID> --reason <short>      Failure receipt (records why no cases could be added; the item stays awaiting test)
  atb test release <RUN-ID> [--reason <short>]  Release a reservation with no receipt (e.g. switching before start)
  atb refine next [--by session]               Sub-agent picks up one item (≤3 in parallel: different sub-agents take different items; when 3 are in flight, wait for receipts; picking up starts a new run)
  atb refine done <RUN-ID> --summary <summary>  Completion receipt (item documents must really have been edited; if no test case is red, pass --no-red-tests --reason with a concrete reason;
                                               after verification passes the system commits this item's documents and registered cases; refinement counts as done only after the commit)
  atb refine fail <RUN-ID> --reason <short>     Failure receipt
  atb refine release <RUN-ID> [--reason <short>]  Release a reservation with no receipt
  atb refine check                             Minimal check for the main dispatcher (≤2KiB; in-flight list + nextAction=continue means dispatch more)
  atb refine abort                             Abort the analysis run (stop dispatching further items; in-flight ones must be stopped manually in the sub-agent session)
  atb summary file <RUN-ID> --file <name> --state <summarizing|summarized>
                                               Per-file progress receipt (summarizing / summarized, awaiting review)
  atb summary done <RUN-ID> --summary <summary>  Completion receipt
  atb summary fail <RUN-ID> --reason <short>   Abort receipt (does not leave "summarizing" hanging; can restart and continue)
  atb translate file <RUN-ID> --file <name> --state <translating|translated>
                                               Per-file progress receipt (translating / translated, awaiting review)
  atb translate done <RUN-ID> --summary <summary>  Completion receipt (all files to translate are marked translated, awaiting review)
  atb translate fail <RUN-ID> --reason <short>   Abort receipt (does not leave a leftover "translating" state hanging)
  atb docscheck file <RUN-ID> --file <name> --state <checking|pass|fail> [--issues <issues>]
                                               Per-file result receipt (fail requires issues: line number / quoted text and suggested fix)
  atb docscheck done <RUN-ID> --summary <summary>  Completion receipt (results are reported to the board automatically)
  atb docscheck fail <RUN-ID> --reason <short>   Abort receipt (does not leave a leftover "checking" state hanging)
  atb skillscheck issue <RUN-ID> --file <skill doc path> --type <outdated|missing> --at <location> --orig "<quoted text>" --new "<replacement>" --note "<note>"
                                               Receipt for one suggestion (for a missing suggestion --orig may be an empty string but cannot be omitted)
  atb skillscheck done <RUN-ID> --summary <summary>  Completion receipt (suggestions are echoed to the board for accept / reject one by one)
  atb skillscheck fail <RUN-ID> --reason <short>   Abort receipt (the board shows the reason and offers a retry)
```

- **中文写法**：如果 `AGENTS.md` 用中文，这 39 条的中文说明直接取改动前 help 里的原文，只做两件事：去掉条目编号（`return-analysis` 两处、`run autocommit` 一处），括号说明行和段落说明不要。
- **写进哪一份还没定**：见 README「待确认」第 1 项。根 `AGENTS.md` 现在规定自己不复制 SKILL.md 的内容，而 Agent 命令用法本来就在 `skills/agent-team-board/SKILL.md` 的「CLI 速查」里。
- **根 `AGENTS.md` 属于发布文档**：它的改动不走本单的收口提交，留在工作区走发布文档流程（人工审核）。所以 SPEC-07 的落地时机可能晚于代码合入，`AGENTS.md` 更新完成之前，Agent 命令在总 help 里和 `AGENTS.md` 里都查不到，只能看 SKILL.md 或各命令组自己的用法块。

### 四、`atb apidocs` 的用法输出改为英文（对应 SPEC-03）

输出到哪、退出码、什么时候打印整块还是一行都不变，只有文字换成英文：

| 输入 | 退出码 | 输出到 | 内容 |
| ---- | ------ | ------ | ---- |
| `atb apidocs` | 1 | 标准错误 | `✗ Usage:` 开头的完整用法块（下面 10 行） |
| `atb apidocs bogus`（子命令不存在） | 1 | 标准错误 | 同上 |
| `atb apidocs start`（缺 `--id`） | 1 | 标准错误 | 一行 `✗ Usage: atb apidocs start --id <BLD-ID> [--by session]` |
| `atb apidocs issue`、`atb apidocs done` 等（缺必填参数） | 1 | 标准错误 | 一行 `✗ Usage: atb apidocs <子命令> …` |

```text
✗ Usage:
  atb apidocs start --id <BLD-ID> [--by session]   Generate the API-export.md / API-bin.md drafts and return the gap-check prompt (runId looks like api-…)
  atb apidocs issue <RUN-ID> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<interface or command name>" --new "<proposed change>" --note "<note>"
                                                Receipt for one difference (missing = present in the code but absent or wrong in the draft; extra = present in the draft but absent or changed in the code)
  atb apidocs done <RUN-ID> --summary <summary>    Completion receipt (differences are echoed to the board for accept / reject one by one)
  atb apidocs fail <RUN-ID> --reason <short>     Abort receipt (the board shows the reason and offers a retry)
  atb apidocs show <RUN-ID>                     View (draft full text / differences / decisions / status; defaults to the latest run)
  atb apidocs finalize --id <BLD-ID>            Finalize: write the drafts into the project root and register them as release documents (available once every difference is decided)
(Detection: presence of the project-root package.json and scripts/tests/{export,bin}; drafts go to the version run directory api-docs/
 and are not added to the release document list; independent lock apidocs.lock, never held together with summary / translate / docscheck / skillscheck / analysis / development)
```

两点说明：

- `--type <缺失|多余>` 保留中文。`缺失`、`多余` 是程序实际接受的参数值，不是提示文字；改成 `missing` / `extra` 就是改命令行为了，超出本单。
- 同一份用法块在启动回执给 AI 的提示词里也出现（`scripts/lib/api-docs-store.mjs` 约第 307 行的回执命令示例）。那是给 Agent 的提示词，按决定不改，开发时核对有没有测试断言这两处文字。

### 五、对现有测试的影响

搜过 `scripts/tests/` 全目录，有三条已确认用例会受影响，都要同步修订。修订由人工决定授权（README「已确认的决定」第 1、3 项）：

| 用例 | 文件 | 受影响的原因 | 修订方式 |
| ---- | ---- | ---- | ---- |
| SC-CLIBIN-01 | `scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs` | 断言 help 包含中文标题 | 标题改成 `atb —— Agent Team Board CLI`，其余不动 |
| SC-CLIBIN-02 | 同上 | 同上；另外断言 help 包含 `npm install -g` | 标题改成英文；保留「不再出现 cli install / cli uninstall / cli status」的断言，去掉「包含 npm install -g」的断言，用例名和注释改成「用法不再宣传自研安装器」 |
| SC-ATB-01 | `scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs` | 断言 help 包含中文标题 | 标题改成英文，其余不动 |

另外要同步修订 REQ-20261116-001 的 README：它的 SPEC-02 写着「help 不再宣传三条命令，改为本地目录 npm install -g 指引」，后半句加上「自 REQ-20261207-005 起 help 只保留英文命令行，安装指引改由 README / GUIDE 说明」。

### 六、回归测试（对应 SPEC-04）

新增一个测试文件 `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`：

- 写法和同目录 `cli-bin-req-20261116-001.test.mjs` 一致，用 `i_createMockAgent` 在内存世界里完整执行 `scripts/atb.mjs`，不启动真实进程、不读源码文件，只看命令的真实输出和退出码。
- **有没有条目编号**：正则 `/\b(?:REQ|BUG)-\d{8}-\d{3}\b/`。只认完整编号，不会误伤 `<REQ-ID>`、`REQ-/BUG-`。
- **是不是英文**：正则 `/[\u4e00-\u9fff]/` 找汉字。apidocs 两条例外：判断前先去掉 `缺失`、`多余`。
- **是不是只剩命令行**：每一行归到五类之一——标题、`Usage:`、空行、命令行（两个空格加 `atb ` 开头）、续行（至少 40 个空格缩进的非空行），归不了类就失败并打出那一行。
- **是不是只有人的命令**：命令行恰好 31 条，并且逐条对照「Agent 命令前缀清单」（`atb claim`、`atb report`、`atb loop`、`atb run`、`atb test`、`atb refine`、`atb hold declare`、`atb summary file` 等）确认一条都不在。
- 具体用例见 [test-cases.md](./test-cases.md)。

为什么不加 ESLint 禁词规则：仓库测试规范（`skills/agent-team-board/atb-test-writing.md`）明确「不把需求变更固化为源码禁令」。这里守的是对读者可见的输出规格，属于业务行为，用真实入口的行为用例验证。

**开源选型（REQ-20260909-015）**：不引入任何第三方库。改动只是固定文本和一条测试，测试用到的 `litenvi-node`、`node:test` 都已是现有依赖，没有需要评估的候选库，因此不创建 `licenses.md`。

## 风险与边界

- **代码风险很低**：只改打印用的字符串，命令的分发、参数解析和退出码都不碰。
- **Agent 命令在总 help 里消失**：在 `AGENTS.md` 更新之前，Agent 命令只能看 SKILL.md 或各命令组自己的用法块（直接敲 `atb test` 会打印该组用法，仍是中文、仍可用）。
- **各命令组之间没有标题**：`atb hold …`、`atb summary …` 这些组之间只剩一个空行，靠命令前缀区分。
- **命令行里中英文并存**：help 和 apidocs 用法是英文，其他输出仍是中文，直到 REQ-20261208-001 完成。
- **`atb apidocs` 用法块里还有 Agent 回执命令**：`issue` / `done` / `fail` 保留在里面，是否也精简待确认（README「待确认」第 2 项）。
- **不在范围内**：
  - 源码注释里的条目编号保留。
  - `scripts/atb.mjs` 里还有一个 `apidocs draft-prompt` 子命令，没出现在用法块里，本单不处理。
  - 初稿生成器自带的中文标题、翻译方向（英文原文翻成中文），需要另提条目。
