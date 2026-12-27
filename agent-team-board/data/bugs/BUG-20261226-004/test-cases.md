# 测试用例 — BUG-20261226-004 并发模式 mergeback 合回失败：Unexpected token 'p', "path: scri"... is not valid JSON

## 用例统计

- **总数：6 条本单红灯用例**（真实 atb CLI + 内存 Git 世界，mock agent 驱动；环境边界用 litenvi-node 的内存卷与命令门面承载），文件为 `scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs`。
- **按预期行为分组**：
  - **EXPECT-01 合回成功**：SC-01（坏引用块不阻断延迟合回）。
  - **EXPECT-02 失败原因带完整堆栈**：SC-02（合回失败留痕与输出保留完整堆栈）。
  - **EXPECT-03 输出如实点名失败条目**：SC-03（本轮有失败条目时输出点名并说明被测 dev 不含它们）。
  - **EXPECT-04 坏引用块在上报与分析回执处直接拦下并提示修正**：SC-04（上报与试运行拦下、修正后重报成功）、SC-05（回执前补进坏块时回执拦下）、SC-06（分析回执拦下领取时已有的坏块）。
- **用例影响**：新增 6 / 修订既有用例 0。按被改入口反查的核查清单见文末「既有用例影响与修订留档」。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `bin/` 分区——经 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`，内部执行真实 atb CLI）装配，用 `agent.run(['loop', …])` 触发 CLI；夹具用 `i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`）搭内存 Git 世界与 dev 基线。不 Mock 自研业务逻辑：坏引用块用真实事故原文形状写入条目工作区文档，合回失败由注入 git commit 失败真实触发。
- **登记时实测（条目工作区，dev 现状即缺陷现状，2026-12-26 分析轮）**：
  - `node --test scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` → 6 例全部红灯（`failureType: testCodeFailure`、`code: 'ERR_ASSERTION'`、退出码 1）。红灯落点与本单新行为一一对应，各例装配基线断言先绿：
    - SC-01：合回实为 `merged: 0, failed: 1`，原因「合回失败 Unexpected token 'p', "path: scri"... is not va…」（预期 1 断言失败）。
    - SC-02：errorFull 实为「Error: git commit失败 fatal: 注入的合回失败（样例世界）」一行，没有堆栈（预期 1 断言失败）。
    - SC-03：`--json` 返回没有 unmerged 清单（预期 1 断言失败）。
    - SC-04：试运行退出 0 且写「用例登记检查通过」（预期 1 断言失败）。
    - SC-05：回执退出 0、result 为 reported（预期 1 断言失败）。
    - SC-06：refine done 退出 0、result 为 done 并自动提交（预期 1 断言失败）。
  - `npm run lint`（工作区全量）→ 0 错误 0 警告。
  - 修复后六例应全部转绿。
- **开发交回分析后的修订（2026-12-26，refine-6）**：开发交回理由三处（SC-01 读 `auto-commit.json`、`i_run()` 返回对象当字符串；SC-06 读错账本路径）逐条到代码核实均属实，只改观测代码、预期与断言含义不变；另按同一类问题补强 SC-05 的合回留痕观测（见各用例的「观测修订」）。本轮实测：
  - 工作区（已含开发停放的实现提交）：`node --test scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` → 6 例全绿（退出码 0）；`npm run lint` → 0 错误 0 警告。
  - 红灯有效性（不动工作区的做法）：把修订后的用例文件放进修复前源码的只读快照（`git archive` 取实现提交的前一个提交，解到临时目录，用完即删）里跑同一命令 → 6 例全红，且都落在各自的业务断言上：SC-01「坏引用块不应让合回失败：merged 0 / failed 1，合回失败 Unexpected token 'p'…」、SC-02「errorFull 应保留完整堆栈」、SC-03「应把本轮失败的条目列入未合回清单」、SC-04「试运行应以非 0 退出（实际：用例登记检查通过）」、SC-05「回执应被拦下（实际 result: reported）」、SC-06「refine done 应被拦下（实际 result: done）」。
- **未覆盖范围（如实说明）**：
  - **`atb report --dry-run` 的坏块拦下**：与正式上报共用 `i_checkCaseRegistration` 的同一判定，本单用例在 SC-04 里先跑试运行再跑正式上报，一并覆盖。
  - **生效模式 V1 / 清单未声明 litenvi 的项目**：用例登记检查整体不适用（skip），EXPECT-04 随之不检查，属既有口径，本单不改、不登记。
  - **并发度 1 上报即合回、`atb run autocommit` 单条重试、任务页确认合回、看板后台确认与 cron 空闲补做（异步孪生体）**：与串行合回走同一条合回路径、共用同一个读取函数，本单用例只经串行合回入口驱动；这些入口的合回主流程由既有用例护栏（REQ-20261212-001、BUG-20261217-014、BUG-20261218-013 等），坏块跳过在它们上的生效靠共用函数保证，不逐一重设。
  - **能解析的引用块照常执行**：属护栏行为，由既有登记用例执行相关用例覆盖，本单不登记。
  - **本轮一条都没处理且仍有失败条目的重跑场景**：BUG-20261217-014 已锁定，本单不改该场景，豁免专用用例：既有 BUG-20261217-014 SC-01 至 SC-04 已覆盖。
  - **任务页展示的合回失败原因**：页面透出留痕原文，无独立渲染逻辑，留痕补上堆栈即覆盖，不涉及界面改动。

### 场景登记

- SCEN-01 条目用例文档含键未加引号的坏引用块，并发模式延迟合回（对应：EXPECT-01 SC-01）
- SCEN-02 合回整理提交阶段 Git 写入失败，失败留痕与合回输出（对应：EXPECT-02 SC-02）
- SCEN-03 本轮处理过 1 条且合回失败，随后的全量测试通过，合回输出与说明文字（对应：EXPECT-03 SC-03）
- SCEN-04 认领后写入坏引用块，试运行与正式上报（对应：EXPECT-04 SC-04）
- SCEN-05 上报之后、交回执之前补进坏引用块（对应：EXPECT-04 SC-05）
- SCEN-06 领取时文档里已有坏引用块，交分析回执（对应：EXPECT-04 SC-06）

### 待人工确认

- 无。上一轮的 UC-01（坏引用块是否在上报或分析阶段直接拦下）人工已答复「上报或分析阶段就直接拦下并提示修正」，落入 EXPECT-04。

## 既有用例影响与修订留档

被改入口：`scripts/lib/worktree-verification.mjs` 的 `f_caseRefs`（经 `i_closeoutCases`）、`scripts/lib/worktree.mjs` 合回失败兜底、`scripts/lib/batch.mjs` 的 `i_loopMergeback` 与 `atb loop mergeback` 输出；EXPECT-04 另改 `scripts/lib/case-registration.mjs` 的 `i_checkCaseRegistration`（atb report、report --dry-run、run receipt 三个调用点共用）与 `scripts/lib/refine-verification.mjs` 的 `f_references` / `f_parseRefJson`（refine done）。反查 `scripts/tests/` 下调用这些入口的测试文件：

| 测试文件 | 用例 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs | SC-01 至 SC-04（重跑时点名未合回条目） | 需开发阶段复核 | 本单 EXPECT-03 让「本轮处理过且有失败」的返回也带 unmerged；该文件 SC-01 断言「不写已逐条处理完、给处理入口」，与新行为同向；若其夹具里首轮合回的断言依赖「返回无 unmerged」，需同步修订——登记时未发现此类断言 |
| scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs | 依赖修复后重试合回 | 不受影响 | 断言依赖恢复后的合回结果，不涉及坏引用块与失败留痕文本 |
| scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs | 构建不一致拒绝合回 | 不受影响 | 该拒绝原样上抛、不转合回失败留痕，不经本单修改的兜底 |
| scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs、dev-loop-fulltest-rerun-req-20261214-007.test.mjs | 全量测试留痕与复测 | 不受影响 | 世界里合回全部成功，本轮无失败条目，说明文字保持现状 |
| scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs | 用例登记检查各场景（未登记拦下、无基线未校验、dry-run） | 需开发阶段复核 | 该文件所有夹具的引用块均为合法 JSON，按新行为不触发坏块拦截，预期不受影响；若其中有夹具故意写了坏块并断言「通过/未校验」，需按 EXPECT-04 改为断言拦下——登记时逐例看过，未发现此类断言 |
| scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs、refine-existing-refs-bug-20261128-008.test.mjs、refine-stack-mismatch-bug-2026121717.test.mjs | 分析回执的引用核验（含领取时已有引用块的免核验） | 需开发阶段复核 | 合法引用块的原有口径不变；只有「领取时已有的块本身是坏块」才由放行变为拦下，登记时未见这类断言 |
| scripts/tests/bin/tasks/swift-*.test.mjs（8 份） | 经 `i_closeoutCases` 的 Swift 登记用例装配 | 不受影响 | 引用块均为合法 JSON，不触发坏块跳过分支 |

## 具体用例

### EXPECT-01 合回成功

预期原文：合回成功：条目用例文档里有写法不合规的 code-ref 引用块（不是合法 JSON，或缺 path / method 字段）时，合回前验证读取登记用例应跳过坏块、继续用能解析的引用，不让一个引用块的写法问题把整条合回打成失败；并发模式串行合回、并发度 1 上报即合回、`atb run autocommit` 重试与任务页确认合回走同一条合回路径，口径一致。合回成功后条目改动分组提交并快进合回 dev，条目自动置为已合入。跳过口径与登记核对、用例统计的既有做法（坏块跳过、只取能解析的部分）一致；本条是合回处的兜底，坏块本身由 EXPECT-04 提前拦下。验收：按复现步骤操作后合回成功 1 条、失败 0 条，运行账本 autoCommit.status 为 committed，dev 历史含本单承载提交。

#### 正常流程

##### SC-01 坏引用块不阻断延迟合回

- 对应预期：EXPECT-01。
- 前置：内存 Git 世界里 1 条已计划条目；认领后在条目工作区的 test-cases.md 写入真实事故原文形状的坏引用块（键未加引号），上报并交回执（延迟合回）。
- 真实入口操作：`atb loop mergeback --by merger --json`。
- 明确预期：基线——回执 autoCommit.status 为 deferred；本轮 merged 为 1、failed 为 0；运行账本（`runtime/dispatch/runs/<RUN-ID>/run.json` 的 `autoCommit` 字段——工作区条目的串行合回只写这里）status 为 committed；dev 历史含本单承载提交。
- 观测修订（开发交回分析后核实，2026-12-26）：原用例读 `auto-commit.json`，该文件只在无工作区的快照归因路径（`git-flow.mjs`）才写，工作区条目的串行合回（`batch.mjs` 的 `i_retryAutoCommit` 工作区分支）只把结果写进 `run.json` 的 `autoCommit` 字段——已改读该字段；原用例还把 `i_gitFace(...).i_run()` 的返回对象当字符串去匹配，已改取 `.stdout`。预期与断言含义不变。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 `testBadCodeRefBlockDoesNotFailMergeback`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs", "method": "testBadCodeRefBlockDoesNotFailMergeback"}
```

### EXPECT-02 失败原因带完整堆栈

预期原文：失败原因带完整堆栈：合回内部抛出未预料的异常、或整理提交阶段 Git 写入失败时，留痕的完整原因 errorFull 保留异常堆栈（哪一行「at …文件:行:列」能看出是哪一步），`atb loop mergeback` 的文本与 `--json` 输出都带上这份完整原因，不再只有一行「合回失败：…」摘要；短原因 reason 的既有截断口径不变。验收：注入一次 git commit 失败使合回失败后，工作区登记与运行账本的 errorFull 含堆栈行，合回输出的文本能看到同一份堆栈。

#### 异常流程

##### SC-02 合回失败留痕与输出保留完整堆栈

- 对应预期：EXPECT-02。
- 前置：1 条条目上报后待串行合回；合回期间注入 git commit 失败（整理提交阶段 Git 写入失败）。
- 真实入口操作：`atb loop mergeback --by merger`（文本输出），再读 `runtime/workspaces/<条目>.json`。
- 明确预期：基线——工作区登记为 merge-failed；登记的 errorFull 含堆栈行（换行后「at 」开头、落在某个 .mjs 文件的行列号上）；合回文本输出能看到同一份堆栈。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 `testMergeFailureKeepsStackTrace`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs", "method": "testMergeFailureKeepsStackTrace"}
```

### EXPECT-03 输出如实点名失败条目

预期原文：输出如实点名失败条目：本轮确实处理过条目且有合回失败时，合回输出的未合回清单包含本轮失败的条目（条目号、运行号、原因），随后的全量测试说明点名这些条目，写明「被测 dev 不含这些条目」「合回尚未完成」并给出处理入口（`atb run autocommit <RUN-ID>` 或任务页确认），不再写「待合回条目已逐条处理完」；本轮全部合回成功时说明文字保持现状。验收：1 条条目本轮合回失败、全量测试通过时，`--json` 返回的 unmerged 含该条目，notice 含条目号、「被测 dev 不含这些条目」「合回尚未完成」与处理入口，且不含「待合回条目已逐条处理完」。

#### 异常流程

##### SC-03 本轮有失败条目时输出点名并说明被测 dev 不含它们

- 对应预期：EXPECT-03。
- 前置：1 条条目上报后待串行合回；合回期间注入 git commit 失败；npm test 装配为通过。
- 真实入口操作：`atb loop mergeback --by merger --json`，读返回的 failed、fulltest、unmerged 与 notice。
- 明确预期：基线——本轮 failed 为 1，fulltest.status 为 passed；unmerged 含该条目（条目号与运行号对得上）；notice 点名条目号，含「被测 dev 不含这些条目」「合回尚未完成」与处理入口（autocommit 或任务页），不含「待合回条目已逐条处理完」。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 `testProcessedFailureIsNamedInNotice`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs", "method": "testProcessedFailureIsNamedInNotice"}
```


### EXPECT-04 坏引用块在上报与分析回执处直接拦下并提示修正

预期原文：坏引用块在上报与分析回执处直接拦下并提示修正（人工确认结论，原 UC-01）：条目用例文档里有写法不合规的 code-ref 引用块（不是合法 JSON，或缺 path / method 字段）时，开发上报的三个入口——`atb report`、`atb report --dry-run`（只读试运行）、`atb run receipt --result reported`——与分析回执 `atb refine done` 都直接拦下，不再对坏块静默跳过。拦下时：不做上报或回执的后续动作（不写测试报告、不改条目状态、运行不记 reported、不触发合回；分析运行不记完成、不自动提交），输出点名是哪份文档（test-cases.md）、第几个引用块，并给出正确写法（键与值都加双引号的 JSON，含 path 与 method）。分析回执对领取时就已经写在文档里的坏块同样拦下（不再因「领取时已有」而跳过）；检查适用条件与用例登记检查一致——本项目生效模式为 V1 或清单未声明 litenvi 时不检查，没有开发基线时照常拦下（坏块本身写法错误，与基线无关）。把坏块改成合法写法后，用同一运行重新上报即可成功。验收：按上述四个入口分别写入坏块，命令均以非 0 退出、提示含「引用块 1」与带双引号的 "path"，被拦下时不产生上报或完成留痕；修正后重新上报退出 0。

人工确认：上一轮挂起问题 UC-01 的答复为「上报或分析阶段就直接拦下并提示修正」，本条按该答复纳入本单。

#### 正常流程

##### SC-04 坏引用块在上报处被拦下并提示修正

- 对应预期：EXPECT-04。
- 前置：清单声明 litenvi-node 的项目里 1 条已计划条目；认领后在条目工作区 test-cases.md 写入键未加引号的坏引用块（真实事故原文形状）。
- 真实入口操作：`atb report --dry-run` → `atb report` → 把坏块改成合法 JSON → 再 `atb report`。
- 明确预期：基线——认领成功；试运行与正式上报均退出非 0，输出点名 test-cases.md、「引用块 1」并给出含 `"path"` 的正确写法；被拦下时不写 test-report.md、条目仍为 in-progress；修正后上报退出 0 并写出 test-report.md。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 `testBadCodeRefBlockBlocksReport`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs", "method": "testBadCodeRefBlockBlocksReport"}
```

#### 异常流程

##### SC-05 回执前补进坏引用块时回执被拦下

- 对应预期：EXPECT-04。
- 前置：1 条条目 `atb report` 成功（并发模式延迟合回）；上报之后、交回执之前在工作区 test-cases.md 写入坏引用块（事故的发生路径）。
- 真实入口操作：`atb run receipt <RUN-ID> --result reported --json`。
- 明确预期：回执退出非 0，输出含「引用块 1」；run.json 的 phase 不是 reported，且 run.json 的 autoCommit 不记 deferred（没有合回留痕）；没有 auto-commit.json。
- 观测修订（开发交回分析后核实，2026-12-26）：原用例只断言 auto-commit.json 不存在——该文件在无工作区路径才会写，工作区路径下这条断言修复前后恒成立、拦不住回执照常通过；补上 run.json 的 autoCommit.status 不是 deferred 这条真实留痕观测（现状缺陷下回执照常通过时它恰为 deferred）。原断言保留。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 `testBadCodeRefBlockBlocksReceipt`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs", "method": "testBadCodeRefBlockBlocksReceipt"}
```

##### SC-06 分析回执时坏引用块被拦下

- 对应预期：EXPECT-04。
- 前置：1 条已接受、待分析的 Bug 条目，test-cases.md 里在领取时就有一个坏引用块；`atb refine next` 领取后只修订 README。
- 真实入口操作：`atb refine done <RUN-ID> --summary 补全说明 --json`。
- 明确预期：refine done 退出非 0，输出含「引用块 1」与带 `"path"` 的正确写法；runtime/refine/runs/<RUN-ID>/run.json 的 result 不是 done。
- 观测修订（开发交回分析后核实，2026-12-26）：原用例读 `runtime/refine/runs/<RUN-ID>.json`，分析运行账本的实际形态是目录下的 `run.json`（`refine-store.mjs` 的运行目录读写都是这个文件）——原读法修复前也读不到文件，`record && …` 恒为假，红灯是装配红灯而非有效断言；已改读 `run.json`。预期与断言含义不变。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` 的 `testBadCodeRefBlockBlocksRefineDone`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs", "method": "testBadCodeRefBlockBlocksRefineDone"}
```

## 未覆盖范围
- 无登记项。上一轮的 UC-01 已由人工答复并落入 EXPECT-04。
