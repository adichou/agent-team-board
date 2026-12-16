# 测试用例 — REQ-20261216-011 AI 开发主调度提示词改为并行补满在途，并说明合回期间不派发

> v2（litenvi-node）分析登记：本单只登记新行为的红灯用例。实现前全部登记用例为有效断言红灯：
> SC-01 / SC-02 红在开发调度提示词仍是串行口径（四处并行表述不存在，且串行旧句仍在——负向断言
> 同样失败）；SC-03 红在 autoPlan 开启时分析提示词约束段把同一句说明展开两遍（实测 marker 出现
> 2 次，并混入 worker 口径行）。护栏用例不登记、不用 code-ref 引用（见文末护栏说明）。
>
> 稳定性复核：SC-03 单跑 3 次均稳定红灯（同一失败点、同一实际值 2），并与相邻同族 UI 用例
> （subagent-prompt-no-item-ids-bug-20261212-009、refine-concurrency-display-req-20261216-003）
> 并行跑一次，相邻 3 例全绿、本例红灯形态不变。

## 用例统计

| # | 用例 | 对应规格 | 文件 / 方法 | 优先级 | 当前结果 |
| -- | ---- | ------ | ---- | ------ | ---- |
| SC-01 | 并发模式提示词含四处并行表述且串行旧句移除 | SPEC-01 SPEC-02 SPEC-03 SPEC-04 | scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs / testDevPromptParallelFillSentences | P1 | 红灯（四处表述不存在，预期 1 处失败） |
| SC-02 | 并发上限数字按设置值生成不写死 | SPEC-05 | scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs / testDevPromptLimitFollowsSetting | P1 | 红灯（四处表述不存在，预期 1a 处失败） |
| SC-03 | autoPlan 开启时分析提示词约束段说明只出现一次 | SPEC-06 | scripts/tests/ui/tasks/refine-prompt-autoplan-dedupe-req-20261216-011.test.mjs / testRefinePromptAutoplanNoteAppearsOnce | P1 | 红灯（说明出现 2 次、混入 worker 口径） |

影响说明（改动入口的反查留痕）：本单改动两个入口——①开发调度提示词生成（`scripts/lib/batch.mjs` `f_generatePrompt`，消费点：CLI `atb loop prompt`（`scripts/atb.mjs` 约 1984 行）、任务页 AI 开发面板提示词展示与复制的 `/api/batch/*` 三路由（`scripts/server.mjs` 3211 / 3298 / 3337）；②展示归一层 autoPlan=true 分支（`scripts/lib/task-settings.mjs` `i_normalizePromptForDisplay`，消费点：`/api/refine/create` 等分析提示词展示路由）。按被改入口反查全部调用方的清单与核查依据：

- **SC-09（REQ-20261216-003，`dev-concurrency-setting-req-20261216-003.test.mjs`）**：断言 `/同一项目至多 10 个开发子代理同时在途/`。不受影响——SPEC-05 明确该行按生效值保留，正则非行尾锚定，保留该行即通过；SC-01 的负向断言清单不含该行。核查依据：README SPEC-02 点名的三类移除句不含「同一项目至多 N 个开发子代理同时在途」。
- **串行世界 UI 契约（`dispatch-prompt-facade-req-20261208-005` 断言剪贴板含「实时取单」）**：不受影响——该面板用例经 `scripts/tests/lib/batch-util.mjs` `i_openDevelop` 入口、夹具种 `codex.devConcurrency: 1`，提示词走串行分支，而 SPEC-02 串行分态约束串行分支文本零变化（「最旧优先」原句保留）。核查依据：SPEC-02 串行分态的逐字保留清单含「实时取单：每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项」。
- **`tasks.test.mjs` SC-TASK-25（受影响，本轮已修订）**：原断言「实时取单」+「最旧优先」。开发实测更正了分析阶段的初判：该用例经 `lite-board.mjs` `i_openBoard` 入口、不种并发设置，生效并发度落默认 3（并发模式），并发分支按 SPEC-02 移除串行旧句，原断言在新实现下必红（开发交回前实测红在「最旧优先」缺失）。SC-TASK-25 属认领时已确认用例，开发阶段不可直接修改（用例保护检查拦截，用例已恢复认领时版本），按流程交回分析修订。**修订记录（2026-12-16，分析侧）**：按并发/串行双口径改写取单指令断言——「实时取单」两口径均在位照旧断言；提示词含「可同时展开最多」（并发模式）时断言含「启动时一次派出」且不含「最旧优先」（串行旧句不得回流），否则（串行模式）断言含「最旧优先」；角色句、loop check 锚点、静态前缀契约与两轮逐字一致断言全部不变。修订后单跑 3 轮全过，与相邻同族文件（dispatch-prompt-facade、subagent-prompt-no-item-ids、refine-prompt-autoplan-dedupe）并行跑全过；串行分支逐字契约仍由 `dispatch-prompt-facade`（N=1 世界）与 SC-01 / SC-02 同文件护栏用例 `testDevPromptConcurrencyOneStaysSerial` 守护。反查留痕：全仓仅此一处把「最旧优先」钉在开发提示词文本上（retire-dep-blocked、confirm-cancel-return-planned 的「最旧优先」是队列派发顺序断言，与本单无关）。
- **loop-next SC-06（`loop-next-req-20261201-012.test.mjs`，断言无批次号、含 loop check 与「会话命名统一为：<条目编号>」）**：不受影响——「每个子代理只做一项；子代理会话命名统一为：<条目编号>……」行与 loop check 运行参数行均不在移除清单。
- **读提示词取 litenvi 契约的用例（`dev-report-spec-mapping-req-20261201-003`、`case-registration-req-20261125-004`、`skills-runtime-*` 族）**：不受影响——本单不动 `i_applyLitenviPrompt` 注入的指引段，只改 `common` 区派发节奏句。
- **展示归一层既有规则（「本批→本轮」措辞改写、`DEV_HEAD_NOW` 旧头行映射、冻结约束段 OFF⇄ON 分态替换）**：SPEC-06 只去重 ON 段重复展开，OFF 分态与冻结账本归一契约不回退；新提示词句子不含「批」字、不命中旧头行形态，归一层对新输出保持幂等。实现注意点（无既有断言，见 UC-02）。

## 场景登记

- **SCEN-01** 并发项目（N>1）生成开发调度提示词：头部并行句、派满与补派取单规则、busy 处理说明、合回批次说明按 N 生成，串行旧句不再出现。（对应：SPEC-01 SPEC-02 SPEC-03 SPEC-04 SC-01）
- **SCEN-02** 更换并发设置值（8 → 5）后重新生成：四处表述的数字随生效值变化，无写死数值。（对应：SPEC-05 SC-02）
- **SCEN-03** 串行项目（N=1）生成提示词：现行串行口径逐字保留，无并行派发与合回批次表述——现状即成立，无可观测新行为差异。（处置：UC-01）
- **SCEN-04** autoPlan 开启时创建分析轮：约束段说明只出现一次、口径唯一（调度员版），重复归一幂等。（对应：SPEC-06 SC-03）
- **SCEN-05** 冻结历史提示词（含旧头行、worker 版 OFF 约束行的存量账本）展示归一：既有归一契约继续可用，对本单新输出幂等——属展示层兼容行为，本单不改其契约。（处置：UC-02）

## 未覆盖范围

- **UC-01 串行模式（N=1）提示词**：现状即满足 SPEC-02 的串行分态（无可观测新行为差异，无法形成有效红灯），不登记红灯用例；护栏断言随 SC-01 / SC-02 同文件落地（`testDevPromptConcurrencyOneStaysSerial`，现绿），见文末护栏说明。（结论：不处理——现状即满足规格，无新行为可验；串行分支文本零变化已列为规格约束，护栏断言落地守护）
- **UC-02 冻结历史账本提示词的展示归一形态**：归一层旧头行 / 旧约束段映射属展示层兼容契约（BUG-20260910-008 / REQ-20260913-003 口径），本单不新增断言；实现须保持对新输出幂等、对冻结账本归一可用，由实现复核，不设红灯用例。（结论：不处理——展示层兼容契约本单不改；实现注意点已在影响说明留痕，由实现复核）
- **UC-03 调度行为本身**（领取门闸、并发位信号量、延迟合回、mergeback / fulltest 相位、busy 载荷）：本单只改提示词文本与归一层去重，不动行为；由 REQ-20261212-001 / REQ-20261216-003 既有行为用例守护。（结论：不处理——本单范围仅提示词文本与展示归一去重，行为面由既有用例守护，不在本单重复登记）

## 具体用例

> 各规格条目首行加粗段落为 README「规格」节原文（逐字对照）；其后的「用例映射」说明本条目如何核验。

### SPEC-01 头部并行句（并发模式）

**SPEC-01 头部并行句（并发模式）**：提示词开头增加一句：「在当前项目的 Agent 会话中执行本提示词：可同时展开最多 N 个子代理并行开发，各自领取不同的已计划条目。」

用例映射：SC-01 预期 1 断言该句按设置值 8 生成；SC-02 预期 1a 断言按设置值 5 生成（数字随设置）。

##### SC-01 并发模式提示词含四处并行表述且串行旧句移除

- 对应规格：SPEC-01（头部并行句）、SPEC-02（派满与补派取单规则）、SPEC-03（busy 处理说明）、SPEC-04（合回批次说明）。
- 输入：4 条已计划条目；种子任务设置 `concurrency: { refine: 3, develop: 8 }`；从真实 CLI 入口执行 `atb loop prompt`。
- 预期 1：头部并行句整句在位（数字 8 来自设置生效值）。
- 预期 2：取单规则含「实时取单：启动时一次派出 min(8, 已计划队列待处理数) 个子代理」与「一次补派至在途满 8 或队列取空」。
- 预期 3：三类串行旧句不出现（「每轮新启动一个子代理」「每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项」「nextAction=continue 时启动下一个新子代理」）。
- 预期 4：busy 处理说明整句在位。
- 预期 5：合回批次说明在位（攒一批、一次 mergeback 一次全量测试、不要在合回期间派发）。
- 实际文件/方法：scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs · testDevPromptParallelFillSentences。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs",
  "method": "testDevPromptParallelFillSentences"
}
```

### SPEC-02 派满与补派取单规则（按并发度分态）

**SPEC-02 派满与补派取单规则（按并发度分态）**：并发模式（N>1）下，取单规则替换为：「实时取单：启动时一次派出 min(N, 已计划队列待处理数) 个子代理；任一子代理回执后立即核对（loop check），nextAction=continue 且在途不足 N、队列有余时，一次补派至在途满 N 或队列取空；运行中新移入计划的单立即可领取，无需任何并入操作；实时队列取空即本轮结束。」同时，并发模式下不再保留与一次性派满相矛盾的旧串行表述——「每轮新启动一个子代理，按执行规范领取当前队列中最早的一个可实施条目，认领、实施、测试并上报。」「实时取单：每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项；……」「nextAction=continue 时启动下一个新子代理」三类字样不得出现（continue 分支按本句的补派口径表述）。串行模式（N=1）下，提示词保持现行文本逐字不变——「每轮新启动一个子代理……」「实时取单：每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项；……」「同一时间只运行一个；不要让子代理再派发子代理。」照旧，不出现「可同时展开最多」「启动时一次派出」等并行派发表述，也不出现合回批次说明（串行模式上报即合回，没有 mergeback 相位）；串行项目的行为与提示词契约（含任务页提示词展示断言）零变化。

豁免专用用例：并发分态由 SC-01 一并覆盖（SC-01 预期 2 取单规则两个片段 + 预期 3 三类串行旧句负向断言即本规格并发分态的直接核验，同一运行序列不可拆分）；串行分态现状即成立、无可观测新行为差异，无法形成有效红灯用例，护栏断言（testDevPromptConcurrencyOneStaysSerial，串行三句在位、并行与合回批次表述不出现）已随 SC-01 / SC-02 同文件落地且现绿，见文末护栏说明，不登记红灯用例。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs",
  "method": "testDevPromptParallelFillSentences"
}
```

### SPEC-03 busy 处理说明（并发模式）

**SPEC-03 busy 处理说明（并发模式）**：子代理领取说明处补充一句：「领取返回 busy 时把提示返回主会话：在途已满则等回执；串行合回或全量测试进行中则不补派，等 loop check 回到空闲后再补满。」

豁免专用用例：由 SC-01 一并覆盖——SC-01 预期 4（busy 处理说明整句断言）即本规格的直接核验，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs",
  "method": "testDevPromptParallelFillSentences"
}
```

### SPEC-04 合回批次说明（并发模式）

**SPEC-04 合回批次说明（并发模式）**：合回规则处补充一句：「在途清零后待合回条目攒成一批，由一次 mergeback 串行合回、一次全量测试；减少全量测试次数靠开始时把在途派满，不要在合回期间派发。」（与既有 mergeback / fulltest 动作行同区生成。）

豁免专用用例：由 SC-01 一并覆盖——SC-01 预期 5（合回批次说明两个片段断言）即本规格的直接核验，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs",
  "method": "testDevPromptParallelFillSentences"
}
```

### SPEC-05 并发上限数字取自设置生效值

**SPEC-05 并发上限数字取自设置生效值**：并发模式下提示词中的并行上限数字一律按 N 的生效值生成，不得写死另一套数值——不同设置值生成的数字随之变化；保留的既有行「同一项目至多 N 个开发子代理同时在途……」同样按生效值（现状已如此，一并约束新句）。

##### SC-02 并发上限数字按设置值生成不写死

- 对应规格：SPEC-05（数字随设置变化）、兼核 SPEC-01 / SPEC-02 在另一设置值下的生成。
- 输入：2 条已计划条目；种子任务设置 `concurrency: { refine: 3, develop: 5 }`；从真实 CLI 入口执行 `atb loop prompt`。
- 预期 1：并行句、取单规则、补派规则按 5 生成。
- 预期 2：不出现写死的其他数值口径（「最多 8 个子代理并行开发」「补派至在途满 8」均不出现）。
- 实际文件/方法：scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs · testDevPromptLimitFollowsSetting。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs",
  "method": "testDevPromptLimitFollowsSetting"
}
```

### SPEC-06 分析调度提示词约束段去重

**SPEC-06 分析调度提示词约束段去重**：开启「完善完成后自动转入计划」时，分析调度提示词的展示口径（任务页「创建/开始一轮」响应与「复制调度提示词」同源，即 i_refineLoopPrompt 结果经 i_normalizePromptForDisplay(prompt, { autoPlan: true })）的「条目状态约束」段中，关于「完善完成后自动转入计划」的说明只出现一次：含「本轮已开启「完善完成后自动转入计划」」的行恰一条，展开形态为调度员口径（「子代理 refine done 回执核验通过后，系统（非 Agent）会自动把条目 accepted → planned」），不再混入 worker 口径（「你（完善子代理）的 refine done……」）的第二遍；对同一提示词重复归一结果不变（幂等）。关闭开关时保持现行 OFF 约束行不变；冻结历史提示词的展示归一契约不回退。

##### SC-03 autoPlan 开启时分析提示词约束段说明只出现一次

- 对应规格：SPEC-06（约束段去重）。
- 输入：一条已接受需求；种子任务设置 `refine.autoPlanAfterDone=true`；真实页面任务页 AI 分析模式点「创建/开始一轮」，捕获 `/api/refine/create` 响应。
- 预期 1：prompt 含「本轮已开启「完善完成后自动转入计划」」恰好一次。
- 预期 2：调度员口径系统流转说明在位；worker 口径（「你（完善子代理）的 refine done」）不出现。
- 实际文件/方法：scripts/tests/ui/tasks/refine-prompt-autoplan-dedupe-req-20261216-011.test.mjs · testRefinePromptAutoplanNoteAppearsOnce。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/refine-prompt-autoplan-dedupe-req-20261216-011.test.mjs",
  "method": "testRefinePromptAutoplanNoteAppearsOnce"
}
```

## 护栏用例（不登记、不用 code-ref 引用，实现时不得回归）

- **串行模式提示词（SPEC-02 串行分态）**：`scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs` · `testDevPromptConcurrencyOneStaysSerial`（并发度 1 世界断言串行三句在位、并行与合回批次表述不出现；现绿，把串行分支并发化会立即红灯；按 v2 口径绿灯护栏不用 code-ref 登记）。
- **串行世界 UI 契约**：`dispatch-prompt-facade-req-20261208-005`（夹具种 `codex.devConcurrency: 1`，剪贴板含「实时取单」与串行取单句）——串行分支逐字保留即天然通过。`tasks.test.mjs` SC-TASK-25 已按并发/串行双口径修订（并发世界断言「启动时一次派出」在位、「最旧优先」不出现，串行世界保留「最旧优先」断言），串行分态契约由 dispatch-prompt-facade 与 SC-01 / SC-02 同文件护栏 `testDevPromptConcurrencyOneStaysSerial` 共同守护。
- **既有并发断言**：`dev-concurrency-setting-req-20261216-003` SC-09（「同一项目至多 10 个开发子代理同时在途」）——该行按 SPEC-05 保留即通过。
- **autoPlan OFF 分态**：约束段 OFF 约束行与冻结账本 OFF⇄ON 分态归一由设置与提示词既有用例守护，本单不回退其契约。
