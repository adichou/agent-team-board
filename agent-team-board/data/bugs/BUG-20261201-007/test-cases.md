# 测试用例 — BUG-20261201-007 批量执行者在主仓读取条目文档而不进条目工作区

本文件按 README「预期行为」逐项列出可执行用例。每项预期行为的规格文字从 README 原样复制，方便核对两边一致。

## 用例统计

- 总数：5 项预期行为，其中 2 项有本单专用红灯用例（SC-01、SC-02），3 项是「现行为不变」的边界，没有专用用例，由既有绿灯用例间接证明（见下文逐项说明）。
- 测试文件（新增 1 个）：`scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs`，共 2 个具名用例，当前都应为红灯（ERR_ASSERTION）。

| 预期行为 | 用例 | 方法名 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 领取回执指向工作区文档 | SC-01 | `testBatchNextPointsToWorktreeDocs` | 红灯 |
| EXPECT-01-1 没有工作区时保持现状 | 无专用用例（现行为不变） | — | 间接覆盖 |
| EXPECT-02 矛盾受阻回执被拦下 | SC-02 | `testBlockedReceiptContradictingWorktreeDocsIsRejected` | 红灯 |
| EXPECT-02-1 原因不矛盾时照常收下 | 无专用用例（现行为不变） | — | 间接覆盖 |
| EXPECT-02-2 文档是模板或无工作区时照常收下 | 无专用用例（现行为不变） | — | 间接覆盖 |

**测试入口与装配（按项目 lint 规则 `atb/no-undeclared-entry-in-test` 的分区说明）**

- 分区：`scripts/tests/bin/`。被测行为通过 package.json 的 `bin` 声明（`atb`）执行——用例经 `scripts/tests/lib/mock-agent.mjs` 的模拟 Agent 终端运行完整的 `atb batch create / batch next / claim / run receipt / show`，人工专属的「退回已计划」经同一文件的 `i_createHumanTerminal` 直接执行。
- 调用的 helper 链：`mock-agent.mjs`（Agent 与人工终端）→ `installed-atb.mjs`（把 atb 装进内存环境）；`atb-git-proxy.mjs`（Git 操作面）。
- 环境控制：文件走 `litenvi-node/lite-fs.mjs` 内存卷（只放行本仓库源码与 litenvi-node 目录），子进程走 `lite-child_process.mjs`，Git 与系统命令分别用 `lite-cmd-git.mjs`、`lite-cmd-os.mjs` 显式安装。不替换任何自研业务函数。
- 运行命令（在本条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs
node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs
```

**用例影响（既有用例核查）**

核查范围：`scripts/tests/` 下所有调用 `batch next` 或 `run receipt --result blocked` 的用例。

| 既有用例 | 是否受影响 | 说明 |
| --- | --- | --- |
| `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`（SC-07、SC-16 等） | 不受影响，无需修改 | 这些用例只断言 `batch next` 返回的 `worktree.path` 是字符串，没有断言 `itemDir` 或 `docs`；它们领到的条目都是首次派发（没有工作区），对应 EXPECT-01-1 的「保持现状」。 |
| `scripts/tests/bin/batch/batch-receipt.test.mjs` | 不受影响，无需修改 | 该文件在非 Git 项目里运行，条目没有工作区，对应 EXPECT-02-2 的「照常收下」。 |

本轮没有修改、删除任何既有用例。

**未覆盖范围**

- EXPECT-01-1、EXPECT-02-1、EXPECT-02-2 描述的是现行为不变，当前就是绿灯。按「分析阶段只登记新行为红灯用例」的规则没有为它们新写护栏用例，由下列既有绿灯用例间接证明：
  - EXPECT-01-1：`worktree-lifecycle-req-20261125-005.test.mjs` 的 `SC-07 批量收口同口径，运行记录留痕`（首次派发的条目 `batch next` 带 `worktree.path`，之后 claim、report、回执整条链路走通）。`itemDir` / `docs` 在这种情况下仍指向看板目录，没有既有断言直接证明，属未覆盖。
  - EXPECT-02-1：同文件 SC-16 把甲停放时用的受阻原因是「等待口径确认」，回执被正常收下（之后乙才能被领取）。甲的工作区里只有代码改动、没有改文档，所以它证明的是「原因不触发核对时照常收下」。
  - EXPECT-02-2：`batch-receipt.test.mjs` 的受阻回执用例在非 Git 项目里运行，证明没有工作区时受阻回执照常收下。「文档仍是模板时照常收下」没有既有用例直接证明，属未覆盖。
- 「钩子拦截读取」不在本单预期行为内（见 README「分析补充，待人工确认」第 1 点），没有用例。

## 具体用例

### EXPECT-01 批量领取回执指向工作区里的条目文档

规格文字（与 README 逐字一致）：**EXPECT-01 批量领取回执指向工作区里的条目文档**：前置环境：Git 项目，条目已有条目工作区（目录真实存在，工作区里的条目文档与看板目录里的可以不同）；用户操作或系统触发：执行者运行 `atb batch next` 领到该条目；预期结果：返回的 `itemDir` 是工作区里的条目目录（`<worktree.path>/agent-team-board/data/<类型>/<条目编号>`），`docs` 按工作区里的条目文档列出，文本输出的「条目目录」一行同样指向工作区；看板目录里的文档不被改写。

#### 正常流程

##### SC-01 条目已有工作区时 batch next 给出工作区里的条目目录与文档

- 对应预期行为：EXPECT-01
- 前置数据：Git 项目里一条已计划的需求；先认领一次创建工作区，在工作区里把 `design.md` 改成真实设计稿并新增只有工作区才有的 `licenses.md`；看板目录里仍是登记模板；人工把条目退回已计划（工作区保留）。
- 入口操作：`atb batch create` → `atb batch next --json` → 释放预留后再 `atb batch next`（看文本输出）。
- 明确预期：
  1. `itemDir` 等于「工作区路径 + 条目相对目录」，且其下的 `design.md` 内容就是工作区里的真实设计稿；
  2. `docs` 为 `['README.md', 'design.md', 'test-cases.md', 'licenses.md']`（清单来自工作区，所以含看板目录没有的 `licenses.md`）；
  3. 文本输出的「条目目录：」一行是工作区里的条目目录，不再是看板目录；
  4. 领取前后看板目录里的 `design.md` 内容逐字不变。
- 独立观测：命令的 JSON 返回与文本输出；内存文件系统里两处 `design.md` 的实际内容。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs","method":"testBatchNextPointsToWorktreeDocs"}
```

- 预期红灯：当前 `itemDir` 指向看板目录（断言 1 失败）。

### EXPECT-01-1 条目还没有工作区时保持现状

规格文字（与 README 逐字一致）：**EXPECT-01-1 条目还没有工作区时保持现状**：前置环境：条目从未认领、没有工作区（认领时才创建）；用户操作或系统触发：执行者运行 `atb batch next` 领到该条目；预期结果：`itemDir` 与 `docs` 沿用看板目录（开发分支上的文档就是之后工作区的起点），`worktree.path` 照旧给出，文本输出继续打印 `cd <工作区路径>` 和「先进入该工作区再操作」提示。

- 用例：无专用用例（现行为不变，当前绿灯）。间接覆盖：`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` 的 `SC-07 批量收口同口径，运行记录留痕`，断言首次派发时 `batch next` 的 `worktree.path` 为字符串且后续认领到收口整条链路走通。`itemDir` / `docs` 指向看板目录这一半没有既有断言，列为未覆盖。

### EXPECT-02 与工作区文档矛盾的受阻回执被拦下

规格文字（与 README 逐字一致）：**EXPECT-02 与工作区文档矛盾的受阻回执被拦下**：前置环境：条目已有工作区，工作区里受阻原因所指的那份文档（说「设计为空」指 `design.md`，说「无用例 / 没有用例」指 `test-cases.md`）存在且不是登记模板；系统触发：执行者提交 `atb run receipt <RUN-ID> --result blocked`，reason 含「设计为空」「无用例」「没有用例」中的任一说法；预期结果：命令以非零退出码结束并提示工作区里的对应文档非空、请确认已在条目工作区内读取后重新交回执；运行不记 blocked、不生成回执文件、工作区不停放，执行者可用同一 RUN-ID 重新交回执。

#### 异常流程

##### SC-02 受阻原因与工作区文档矛盾时拦下回执

- 对应预期行为：EXPECT-02
- 前置数据：与 SC-01 相同的现场（工作区里 `design.md` 是真实设计稿，看板目录里是模板）；`atb batch create` → `batch next` → `claim`，记下此时运行账本的阶段。
- 入口操作：`atb run receipt <RUN-ID> --result blocked --reason "设计为空、没有用例" --safe-to-continue`（模拟执行者没进工作区、照看板目录的模板写的受阻原因）。
- 明确预期：
  1. 命令退出码非 0，输出含「工作区」字样；
  2. 运行账本的阶段与认领后相同（没有变成 blocked），运行目录里没有 `receipt.json`；
  3. 工作区里的 `design.md` 仍是真实设计稿（没有被停放流程改动）。
- 独立观测：命令退出码与输出；内存文件系统里的运行账本 `run.json`、运行目录文件清单、工作区文档内容。
- 实际文件 / 方法：

```code-ref-js
{"path":"scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs","method":"testBlockedReceiptContradictingWorktreeDocsIsRejected"}
```

- 预期红灯：当前命令退出码为 0、运行被记为 blocked（断言 1 失败）。

### EXPECT-02-1 受阻原因与文档不矛盾时照常收下

规格文字（与 README 逐字一致）：**EXPECT-02-1 受阻原因与文档不矛盾时照常收下**：前置环境：同 EXPECT-02 的现场；系统触发：提交 `--result blocked` 回执，reason 不含 EXPECT-02 列出的说法（例如「等待口径确认」）；预期结果：回执照常收下（现行为不变）。

- 用例：无专用用例（现行为不变，当前绿灯）。间接覆盖：`worktree-lifecycle-req-20261125-005.test.mjs` 的 `SC-16 下一单从 dev 最新创建，不带停放条目的改动`——甲以「等待口径确认」交受阻回执后被正常记为受阻并停放，乙随后才能被领取。注意该场景里甲的工作区文档未被改写，证明的是「原因不含触发说法时照常收下」。

### EXPECT-02-2 文档确实是模板或没有工作区时照常收下

规格文字（与 README 逐字一致）：**EXPECT-02-2 文档确实是模板或没有工作区时照常收下**：前置环境：条目没有工作区（非 Git 项目，或尚未认领过），或工作区里原因所指的文档不存在、仍是登记模板；系统触发：提交 `--result blocked` 回执，reason 含「设计为空」「无用例」「没有用例」中的任一说法；预期结果：回执照常收下（现行为不变）。

- 用例：无专用用例（现行为不变，当前绿灯）。间接覆盖（仅「没有工作区」一半）：`scripts/tests/bin/batch/batch-receipt.test.mjs` 的受阻回执用例在非 Git 项目里运行并正常收下。「文档仍是登记模板时照常收下」没有既有用例直接证明，列为未覆盖。
