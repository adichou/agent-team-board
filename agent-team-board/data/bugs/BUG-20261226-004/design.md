# 设计 — BUG-20261226-004 并发模式 mergeback 合回失败：Unexpected token 'p', "path: scri"... is not valid JSON（REQ-20261226-001 未能合回 dev）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-002（提交 a8ee73c02，引入 `scripts/lib/worktree-verification.mjs` 的 `f_caseRefs`——合回前验证读取 code-ref 引用块时用无兜底的 `JSON.parse`）。核验方式：`git log -S'JSON.parse(json), lang' -- scripts/lib/worktree-verification.mjs`。
- EXPECT-03 涉及的「本轮处理过就不附未合回清单」写法来自 BUG-20261217-014（提交 3e9237329）留下的边界：当时只处理「本轮一条未碰」的重跑场景，本轮处理中有失败的场景未覆盖。

## 根因分析

四处成因，分别对应四条预期行为：

1. **坏引用块让合回整体失败（EXPECT-01）**：`f_caseRefs` 把用例文档里每个 code-ref 引用块当 JSON 解析，没有 try/catch。事故条目文档里三个块的键没加引号（`path: scripts/...`），`JSON.parse` 抛 SyntaxError，一路冒到 `i_mergeBack` 的兜底 catch，转成「合回失败」。同一能力的其他读取点——登记核对（`case-registration.mjs` 的 `f_caseRefBlocks`）与用例统计（`case-source.mjs` 的 `i_codeRefJsBlocks`）——都是坏块跳过，所以上报能过、合回才炸。调用链：`i_loopMergeback → f_mergebackOne → i_retryAutoCommit → i_mergeBack（及异步孪生体、看板确认合回、`run autocommit`）→ i_closeoutCases → f_caseRefs`，四个 `i_closeoutCases` 调用点（同步两处、异步两处）共用同一个 `f_caseRefs`，修一处即全部生效。
2. **失败留痕丢堆栈（EXPECT-02）**：`worktree.mjs` 同步与异步两个兜底 catch 写 `String(e).slice(0, 4000)`，整理提交失败的兜底同理，都只取异常消息；`f_mergebackOne` 的外层 catch 也只回传 `e.message`。因此 errorFull 没有堆栈，mergeback 输出只有一行摘要，定位不到是哪一步。
3. **合回输出不点名本轮失败条目（EXPECT-03）**：`i_loopMergeback` 里 `const unmerged = results.length ? [] : f_unmergedView(dataDir)`——只要本轮处理过条目就不附未合回清单，`f_fulltestNotice` 拿到空清单便走「待合回条目已逐条处理完…真实通过」的文案。

4. **坏引用块一路放行到合回（EXPECT-04，人工确认结论）**：登记核对 `f_caseRefBlocks` 对 JSON 解析失败的块只置空、不报错，`i_checkCaseRegistration` 只用「能解析的登记」去比对开发新增用例，坏块本身从不构成拦截条件；分析回执 `i_verifyRefineTests` 对本轮新登记的坏块会报「引用 JSON 无法解析」，但 `f_references` 对领取时已有的引用块（原文与领取记录一致）直接 return、连 JSON 都不解析。于是坏块可以在上报、回执、分析回执三个关口全身而退，直到合回前验证才炸。

## 方案

交给开发实现，分析阶段定方向与边界：

- EXPECT-01：`f_caseRefs` 对单个引用块解析失败时跳过该块（与 `i_codeRefJsBlocks` 同口径），不让 SyntaxError 冒泡。
- EXPECT-02：三处失败留痕的 errorFull 取异常堆栈（`e.stack`，无堆栈时退回消息文本），`f_mergebackOne` 的逐条结果带回完整原因，`atb loop mergeback` 文本输出在失败条目下缩进打印。
- EXPECT-04：`i_checkCaseRegistration` 在比对开发新增用例之前先扫一遍引用块，发现坏块（JSON 解析失败、不是对象、缺 path 或 method）即返回 blocked，lines 逐块点名「test-cases.md · 引用块 N」、块内原文首行、原因与正确写法示例；三个上报调用点（atb report、report --dry-run、run receipt）已经按 `blocked` 拦下，无需各改一遍。`f_references` 对领取时已有的引用块先做 JSON 合法性检查再决定是否免核验，坏块并入引用解析错误一次反馈，错误文案与上报侧同一份（给出正确写法）。`f_blockedText` 之外的既有通过/未校验口径不变。
- EXPECT-03：本轮结果里有失败条目时，未合回清单取「本轮失败条目 + 账本上遗留的失败条目」，notice 复用 `f_fulltestNotice(record, unmerged)` 的既有分支。

**开源选型（REQ-20260909-015）**：自研——只改本项目既有的三处逻辑（引用块解析兜底、留痕取堆栈、清单合并），不涉及新能力，无合适的外部库可替代，不引入开源库，不创建 licenses.md。

## 风险与边界

- 合回处跳过坏块仍是需要的兜底（存量条目、或坏块经其他通道进入）：跳过后它登记的用例不会在合回前验证里执行。EXPECT-04 把关口前移到上报与分析回执，正常流程里坏块到不了合回。
- EXPECT-04 生效后，存量文档里已有坏块的条目在下一次上报或交回执时会被拦下，需要先把引用块改成合法 JSON——这是预期的行为变化，拦下提示给出正确写法。
- errorFull 带堆栈后文本变长：短原因 reason 的截断口径不变，任务页展示的是完整原因原文，内容变长但不改页面。
- 异步孪生体（看板确认合回、cron 空闲补做）与同步体必须同步修改，否则两条通道行为不一致。

## 实施记录（dev-worker-4，2026-12-26，交回分析前的工作区现场）

四条预期对应的实现已全部写在工作区，lint 0 错误 0 警告；用例文档「既有用例影响与修订留档」点名的既有用例、以及全部 refine-* 与 swift-* 用例文件全部通过。本单自身 6 条用例里 SC-02、SC-03 直接通过；SC-04、SC-05、SC-06 在把观测位置换成真实账本后通过（见下）。因为下面两处是用例的观测代码写错，开发不自行改已确认用例，交回分析修订。

- EXPECT-01：`scripts/lib/worktree-verification.mjs` 的 `f_caseRefs` 改为坏块跳过（JSON 解析失败、不是对象、缺 path / method 都跳过），同步体与异步孪生体共用。
- EXPECT-02：`scripts/lib/worktree.mjs` 新增私有 `f_errorFullOf`（有堆栈取 `e.stack`，没有退回异常文本），同步体与异步孪生体的两处兜底（整理提交失败、外层兜底）的 errorFull 改用它；`scripts/lib/batch.mjs` 的 `f_mergebackOne` 与 `f_unmergedView` 把完整原因随逐条结果带回；`scripts/atb.mjs` 的 `atb loop mergeback` 文本输出在失败条目下缩进打印完整原因。
- EXPECT-03：`i_loopMergeback` 的未合回清单不再因「本轮处理过」而置空，统一取账本上现存的全部合回失败运行（本轮失败的 + 往轮遗留的），notice 复用 `f_fulltestNotice` 既有分支；文本输出在「本轮未处理任何条目」与「往轮遗留」之间如实区分。
- EXPECT-04：`scripts/lib/case-source.mjs` 新增内部 `i_badCodeRefLine`（点名文档、第几个引用块、原文首行、原因与正确写法）；`case-registration.mjs` 在比对开发新增用例之前先查坏块（与基线无关），`refine-verification.mjs` 的 `f_references` 对领取时已有的引用块先查写法再决定免核验。

### 需要分析修订的用例观测代码（断言本身不动）

两处都是「读哪里、怎么读」写错，不是预期行为与实现不一致。用临时副本把观测位置换成真实账本后，除 SC-01 的第三处外全部通过（副本已删除，未进工作区）。

1. **SC-01**（`testBadCodeRefBlockDoesNotFailMergeback`）三处：
   - 辅助函数 `f_autoCommitOf` 读 `runtime/dispatch/runs/<runId>/auto-commit.json`。工作区条目的合回（`i_retryAutoCommit` 走工作区分支）只把合回结果写进 `run.json` 的 `autoCommit` 字段，从不写 `auto-commit.json`（该文件只在无工作区的快照归因路径由 `git-flow.mjs` 写）。改成读 `run.json` 的 `autoCommit` 后，`status` 为 `committed`，断言通过。
   - 「dev 历史含本单承载提交」里 `i_gitFace(...).i_run([...])` 的返回值是对象，用例直接当字符串用去 `assert.match`，报「实际主题：[object Object]」。应取 `.stdout`（同目录其他用例都是 `.stdout`）。这一条未实测到断言通过——它排在上一条之后，上一条抛错后没走到；需修订后实跑确认。
2. **SC-06**（`testBadCodeRefBlockBlocksRefineDone`）：读 `runtime/refine/runs/<RUN-ID>.json`。分析运行账本的目录形态是 `runtime/refine/runs/<RUN-ID>/run.json`（`refine-store.mjs` 的运行目录与 `batch.mjs` 的 `f_activeRefineRuns` 都这么读）。改读该文件后 `result !== 'done'` 成立，断言通过。

复核结论：test-cases.md 里的 SC-01、SC-06 修订上述观测代码后，预期与断言文字都无需变动。
