# BUG-20261226-004 并发模式 mergeback 合回失败：Unexpected token 'p', "path: scri"... is not valid JSON（REQ-20261226-001 未能合回 dev）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T01:58:27.891Z

## 现象

用户报告（atb-eslint-plugin 项目）：atb-eslint-plugin 的 REQ-20261226-001（run-20261226-051）经 atb report / run receipt 上报成功（并发模式，延迟合回），在途清零后执行 atb loop mergeback，合回失败：

  合回失败：Unexpected token 'p', "path: scri"... is not valid JSON

串行合回结果为「成功 0 条 · 失败 1 条」，没有产生承载提交，dev HEAD 仍为 04aa5e5。失败后 ATB 仍自动发起全量测试并真实通过，但被测 dev 不含该条目；loop check 停在 nextAction=fulltest，并提示用 atb run autocommit <RUN-ID> 重试或到任务页「确认并继续」。

已复现事实（本仓库 dev 现状，2026-12-26 分析轮）：

- 用真实事故的条目文档直接调用合回前验证的登记用例读取函数 `i_closeoutCases`，得到与现场一字不差的报错 `Unexpected token 'p', "path: scri"... is not valid JSON`，堆栈落在 `scripts/lib/worktree-verification.mjs` 的 `f_caseRefs`（读取 code-ref 引用块的那一行 `JSON.parse`）。
- 事故条目的 `test-cases.md`（条目工作区版本）里有三个 code-ref-js 引用块写成了键不加引号的两行文本：

  ```code-ref-js
  path: scripts/tests/config/package-fields.test.mjs
  method: test_release_version_for_1_4_0
  ```

  这不是合法 JSON。合回前验证把每个引用块当 JSON 解析，而且没有兜底：遇到坏块直接抛出语法错误，整条合回被打成失败。
- 同一份文档其他读引用块的地方（登记核对 `scripts/lib/case-registration.mjs`、用例统计 `scripts/lib/case-source.mjs` 的 `i_codeRefJsBlocks`）都是「坏块跳过、只回传能解析的部分」，只有合回前验证这一处会整体崩掉。所以上报能通过，合回却失败。
- 失败原因只剩一行摘要：`runtime/workspaces/<条目>.json` 与运行账本里的完整原因 `errorFull` 只有异常消息、没有堆栈，因为合回失败兜底（`scripts/lib/worktree.mjs` 同步、异步两个兜底 catch，以及整理提交失败的兜底）都用 `String(e)` 取文本，丢掉了 `e.stack`。mergeback 日志因此只有一行「合回失败：…」。
- 合回输出不点名失败条目：`scripts/lib/batch.mjs` 的 `i_loopMergeback` 只在「本轮一条都没处理」时才附带未合回清单（`results.length ? [] : f_unmergedView(...)`）。本轮确实处理了 1 条且失败时，清单为空，说明文字走的是「待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实通过…」，和现场日志一致。

待确认线索（未验证）：

- 这三个坏块是开发上报时补录进条目文档的，上报当刻的合回前验证为何没拦下，未逐行核对（可能是补录发生在验证之后）；上报当刻没拦下的原因由 EXPECT-04 堵住。
- 登记人是否在任务页或 CLI 里看到过这行 JSON 报错以外的提示：未确认。

影响面（按影响通道逐条核对）：

| 通道 | 现状 | 去处 |
| --- | --- | --- |
| 并发模式串行合回（`atb loop mergeback`） | 坏引用块 → 整条合回失败，只有一行摘要，输出不点名 | EXPECT-01 / EXPECT-02 / EXPECT-03 |
| 并发度 1 的上报即合回、`atb run autocommit` 单条重试、任务页「确认合回」 | 同一条合回路径（同步、异步两个孪生体），坏引用块同样会失败且丢堆栈 | EXPECT-01 / EXPECT-02 明确一并修复 |
| 失败后的全量测试说明与 `atb loop check` 的 notice | 本轮有失败条目时说明文字仍像「处理完」 | EXPECT-03 |
| 任务页「待人工确认」里展示的合回失败原因 | 展示的是留痕的 reason / errorFull 原文，留痕补上堆栈后展示内容随之变全 | 不改页面，见「界面展示」 |
| 上报：`atb report`、`atb report --dry-run`、`atb run receipt --result reported` | 登记核对对坏块「跳过」，坏块随文档带进收口与合回（事故的发生路径） | EXPECT-04 |
| 分析：`atb refine done` | 本轮新登记的坏块会被拒，但领取时已有的坏块被整块跳过 | EXPECT-04 |
| 覆盖率用例统计（`i_codeRefJsBlocks`） | 「坏块跳过」是展示口径，坏块已在上报与分析回执被拦下 | 不改 |

留痕位置（atb-eslint-plugin 项目内）：

- agent-team-board/runtime/dispatch/mergeback-20261226-095526.log
- agent-team-board/runtime/dispatch/runs/run-20261226-051/（run.json、receipt.json）
- agent-team-board/runtime/dispatch/fulltest-2026-12-26T01-55-37-600Z.log
- 条目工作区 /Users/adichou/Documents/src/atb-eslint-plugin-worktrees/REQ-20261226-001（分支 atb/REQ-20261226-001，停放保留）

当前状态：未重试合回、未执行 loop fulltest 留痕，等待人工处理。

## 复现步骤

环境：本项目（agent-team-board）dev 现状；任一 Git 项目 + 看板，并发度大于 1（上报后延迟合回）。

1. 准备一条已计划、可开发的条目。
2. 并发路线下认领并上报：loop next → claim → 在条目工作区的 `agent-team-board/data/<类型>/<编号>/test-cases.md` 写入一个键不加引号的 code-ref-js 引用块（原文见上文「已复现事实」），再 report → run receipt --result reported。回执里 autoCommit.status 为 deferred。
3. 在途清零后执行 `atb loop mergeback`。
4. 观察位置：合回输出「成功 0 条 · 失败 1 条」，逐条结果为「合回失败：Unexpected token 'p', "path: scri"... is not valid JSON」；dev 没有本单提交；`runtime/workspaces/<编号>.json` 的 errorFull 只有异常消息一行。
5. 同一次输出的最后一行写「待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实通过…」，不提这条失败条目。

自动化复现：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 SC-01 在内存 Git 世界里用真实 atb CLI 走完上述第 2–4 步（登记时红灯）。

## 预期行为

- EXPECT-01 合回成功：条目用例文档里有写法不合规的 code-ref 引用块（不是合法 JSON，或缺 path / method 字段）时，合回前验证读取登记用例应跳过坏块、继续用能解析的引用，不让一个引用块的写法问题把整条合回打成失败；并发模式串行合回、并发度 1 上报即合回、`atb run autocommit` 重试与任务页确认合回走同一条合回路径，口径一致。合回成功后条目改动分组提交并快进合回 dev，条目自动置为已合入。跳过口径与登记核对、用例统计的既有做法（坏块跳过、只取能解析的部分）一致；本条是合回处的兜底，坏块本身由 EXPECT-04 提前拦下。验收：按复现步骤操作后合回成功 1 条、失败 0 条，运行账本 autoCommit.status 为 committed，dev 历史含本单承载提交。
- EXPECT-02 失败原因带完整堆栈：合回内部抛出未预料的异常、或整理提交阶段 Git 写入失败时，留痕的完整原因 errorFull 保留异常堆栈（哪一行「at …文件:行:列」能看出是哪一步），`atb loop mergeback` 的文本与 `--json` 输出都带上这份完整原因，不再只有一行「合回失败：…」摘要；短原因 reason 的既有截断口径不变。验收：注入一次 git commit 失败使合回失败后，工作区登记与运行账本的 errorFull 含堆栈行，合回输出的文本能看到同一份堆栈。
- EXPECT-03 输出如实点名失败条目：本轮确实处理过条目且有合回失败时，合回输出的未合回清单包含本轮失败的条目（条目号、运行号、原因），随后的全量测试说明点名这些条目，写明「被测 dev 不含这些条目」「合回尚未完成」并给出处理入口（`atb run autocommit <RUN-ID>` 或任务页确认），不再写「待合回条目已逐条处理完」；本轮全部合回成功时说明文字保持现状。验收：1 条条目本轮合回失败、全量测试通过时，`--json` 返回的 unmerged 含该条目，notice 含条目号、「被测 dev 不含这些条目」「合回尚未完成」与处理入口，且不含「待合回条目已逐条处理完」。
- EXPECT-04 坏引用块在上报与分析回执处直接拦下并提示修正（人工确认结论，原 UC-01）：条目用例文档里有写法不合规的 code-ref 引用块（不是合法 JSON，或缺 path / method 字段）时，开发上报的三个入口——`atb report`、`atb report --dry-run`（只读试运行）、`atb run receipt --result reported`——与分析回执 `atb refine done` 都直接拦下，不再对坏块静默跳过。拦下时：不做上报或回执的后续动作（不写测试报告、不改条目状态、运行不记 reported、不触发合回；分析运行不记完成、不自动提交），输出点名是哪份文档（test-cases.md）、第几个引用块，并给出正确写法（键与值都加双引号的 JSON，含 path 与 method）。分析回执对领取时就已经写在文档里的坏块同样拦下（不再因「领取时已有」而跳过）；检查适用条件与用例登记检查一致——本项目生效模式为 V1 或清单未声明 litenvi 时不检查，没有开发基线时照常拦下（坏块本身写法错误，与基线无关）。把坏块改成合法写法后，用同一运行重新上报即可成功。验收：按上述四个入口分别写入坏块，命令均以非 0 退出、提示含「引用块 1」与带双引号的 "path"，被拦下时不产生上报或完成留痕；修正后重新上报退出 0。

### 界面设计

本 Bug 不涉及页面改动：问题出在 CLI 命令（`atb loop mergeback`）的合回流程、留痕内容与命令输出。任务页展示的合回失败原因是留痕原文，留痕补上堆栈后展示内容自然变全，页面结构、控件与样式都不变。

#### 界面展示

不涉及界面改动：本单只修合回流程对坏引用块的处理、失败留痕与 CLI 输出，不涉及任何页面结构、控件或样式。

## 验收说明

- 以「预期行为」四条为准，都能在测试世界里用真实 atb CLI 复现核对（见 test-cases.md）。
- 回归底线：引用块全部合法的条目照常上报、合回；没有坏引用块的条目照常合回、登记用例照常执行；本轮全部合回成功时合回输出与全量测试说明保持现状；本轮一条都没处理且仍有失败条目时的既有输出（BUG-20261217-014）不变。
