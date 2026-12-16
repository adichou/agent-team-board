# 测试用例 — REQ-20261215-001 全量测试首轮失败、重跑转通过的用例也要自动提 Bug

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
>
> 本单为续跑完善（2026-12-15）：两项范围决策已由人工答复落地（发布前 main 全量测试「不登记」
> 维持不在范围；跨运行去重按「已有未关闭自动 Bug 不重复新建、追加出现记录」定稿为 SPEC-06），
> 下文用例与红灯登记按答复后的完整规格（SPEC-01～06）落定。

## 用例统计

本单新登记 5 条红灯用例（定时测试侧 4 条、合回侧 1 条），当前全部为有效断言红灯。实测红灯形态（2026-12-15，条目工作区实跑）：

- 定时测试侧（`node --test scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs`，5 例约 2.7 秒，4 红 1 绿，无等待悬挂、无环境错误形态）：SC-01 失败于「重跑转通过的用例应自动登记 1 条 Bug（实际 0）」；SC-09 / SC-10 失败于「本轮运行应关联既有转通过 Bug（实际 []）」；SC-07 失败于「登记失败时运行记录应写明失败原因（实际 null）」。失败诊断均为 ERR_ASSERTION 并点名实际值。
- 合回侧（`node --test scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs`，2 例约 0.3 秒，1 红 1 绿）：SC-03 失败于「合回全量测试重跑转通过应自动登记 1 条 Bug（实际 0）」。失败诊断为 ERR_ASSERTION。

| 规格维度 | 用例 | 文件与方法 | 说明 |
| ---- | ---- | ---- | ---- |
| SPEC-01 定时测试转通过自动登记 | SC-01（主，登记红灯） | ui/tasks/cron-rerun-pass-bug `test_SC_01_重跑转通过自动登记待接受Bug` | 新建待接受 Bug；整轮仍 ok；账本关联单号 |
| SPEC-02 合回转通过自动登记 | SC-03（主，登记红灯） | bin/tasks/dev-loop-rerun-pass-bug `testDevRerunPassFilesBug` | 新建待接受 Bug；fulltest 仍 passed；关联单号并入 fulltestRun |
| SPEC-03 Bug 内容可直接照着复现 | SC-05（挂靠 SC-01 / SC-03） | 同上两文件 | 七要素与现象段逐项断言（主映射 SC-01） |
| SPEC-04 运行记录留痕 | SC-06（关联字段，挂靠）/ SC-07（登记失败留痕，登记红灯） | bin 文件 `testDevRerunPassFilesBug`；ui 文件 `test_SC_07_建单失败不改判并写明原因` | 关联字段沿既有 bugIds 口径；注入建单写盘 EACCES → 结论不改判、失败原因入账 |
| SPEC-05 整轮结论与后续流程不受影响 | SC-08（挂靠 SC-01 / SC-03 / SC-07） | 同上 | 运行仍 ok / fulltest 仍 passed / 建单失败仍 ok |
| SPEC-06 跨运行去重（追加不新建） | SC-09 / SC-10（均登记红灯） | ui/tasks/cron-rerun-pass-bug `test_SC_09_已有待接受转通过Bug追加不新建`；`test_SC_10_已计划转通过Bug追加后退回已接受` | 不新建、追加出现记录（运行编号/轮次/当次首轮错误首行）、退回已接受 |
| SPEC-01 / SPEC-02 反向（无转通过不建单） | 护栏，不登记 | 同文件内 SC-02（`test_SC_02_首轮全过不产生任何Bug`）与 SC-04（`testDevFirstPassFilesNoBug`） | 首轮全过不空建单；当前与实现后均为绿，作护栏保留在文件内（UC-01 / UC-02） |

全部 5 条登记用例（SC-01 / SC-03 / SC-07 / SC-09 / SC-10）均为真实行为用例，无占位、无未覆盖计通过的条目；两条反向护栏（SC-02 / SC-04）不登记。

执行命令（单文件）：

- 定时测试侧：`node --test scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs`
- 合回侧：`node --test scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs`

文件分区与入口（atb/no-undeclared-entry-in-test）：

- 定时测试侧在 UI 分区（`scripts/tests/ui/tasks/`），经 lite-board 真实启动 `atb serve` 并从页面创建定时任务触发真实运行；npm 用户命令替身返回受控 TAP、重跑 node --test 经命令注册表打桩、时钟经 lite-timer 遮蔽注入（与 cron-run-failure / cron-auto-bug-dedup 用例族同款装配）；建单写盘失败经 lite-fs `t_inject` 注入 EACCES。
- 合回侧在 bin 分区（`scripts/tests/bin/tasks/`），atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 全量测试留痕（与 dev-loop-fulltest-rerun 同款世界）；npm 首轮结果可配置、重跑 node --test 打桩；观测面为 data/bugs/ 目录、条目状态文件与 loop check 的 fulltest 字段。

用例影响：本单为新增行为，登记用例不改既有用例的输入形状（TAP / 替身装配沿用既有测试族）；受影响的既有用例见下方「既有用例影响（修订登记）」。

### 既有用例影响（修订登记）

排查范围：全部断言「重跑转通过后无 Bug」或覆盖重跑转通过场景的既有用例——`ui/tasks/cron-run-failure-req-20261030-001.test.mjs`（10 例）、`ui/build/main-test-rerun-req-20261214-007.test.mjs`（发版侧）、`bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`（3 例）、cron 自动 Bug 族（cron-auto-bug-dedup / cron-auto-bug-return）、`bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs`。逐项核对结论：**恰 1 例受影响、已修订，其余不受影响**。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CR-08 首轮失败重跑后通过算通过（属 REQ-20261030-001） | ui/tasks/cron-run-failure-req-20261030-001.test.mjs `test_SC_CR_08_首轮失败重跑后通过算通过` | 本单 SPEC-01 改变该场景预期：重跑转通过整轮仍 ok，但须自动登记 1 条待接受 Bug（原「转通过后不提 Bug」废止） | 输入不变（失败 TAP 后转通过 TAP）；「无 Bug」断言改为「恰 1 条 Bug 且正文含转通过用例名」 | **已修订**（2026-12-15，本单分析轮）：替换该断言并更新方法注释；修订后即红灯（登记功能未实现，实测 `0 !== 1`），随本单实现转绿；REQ-20261030-001 文档与本修订的出入由该条目自身流程同步 | `node --test scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` |

不受影响的核查依据（反查全部重跑转通过触点，均不受影响）：

- `ui/build/main-test-rerun-req-20261214-007.test.mjs`（发版侧 main 全量测试）：人工答复「不登记」，发布侧无本单行为；其 SC-01 的「不提 Bug」断言继续成立。
- `bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` SC-06 / SC-07 / SC-08：断言 fulltest 留痕与重跑参数，不涉及 Bug 目录与关联字段；新增关联字段不命中其断言。
- `ui/tasks/cron-run-failure-req-20261030-001.test.mjs` 其余 9 例：SC-CR-04 / 05 / 06 / 09 / 10 / 13 / 14 / 15 无「重跑转通过」或整轮非通过（passedOnRerun 为空，不触发登记）；SC-CR-12 全为预期红灯排除（零重跑零转通过）。实测该文件修订后 9 绿 1 红（红即上表 SC-CR-08）。
- cron 自动 Bug 族（cron-auto-bug-dedup / cron-auto-bug-return）：失败类自动 Bug 的去重与退回；本单转通过类使用自己的标记行与「- 转通过用例：」匹配键，识别标记互不混用，不改变失败类行为。
- `bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs`：全量测试失败留痕与人工处置，无重跑转通过场景。

## 场景登记

- SCEN-01 定时测试重跑转通过 → 整轮仍通过并自动登记待接受 Bug，内容七要素齐备（对应：SPEC-01 SPEC-03 SPEC-05 SC-01）
- SCEN-02 定时测试首轮全过 → 不建单（处置：UC-01）
- SCEN-03 合回全量测试重跑转通过 → 自动登记待接受 Bug，关联单号并入 fulltestRun（对应：SPEC-02 SPEC-04 SPEC-05 SC-03）
- SCEN-04 合回首轮全过 → 不建单（处置：UC-02）
- SCEN-05 建单写盘失败 → 整轮结论不改判、失败原因写进运行记录、不留半截 Bug 正文（对应：SPEC-04 SPEC-05 SC-07）
- SCEN-06 同一用例再次转通过且已有待接受转通过 Bug → 追加出现记录不新建、状态不变（对应：SPEC-06 SC-09）
- SCEN-07 同一用例再次转通过且既有转通过 Bug 已计划 → 追加并自动退回已接受（对应：SPEC-06 SC-10）
- SCEN-08 混合轮（转通过与仍失败并存，整轮失败）→ 只走既有失败通路，转通过用例不在本轮登记（处置：UC-03）
- SCEN-09 预期红灯排除用例不参与登记（零重跑零转通过）（处置：UC-04）
- SCEN-10 重跑后仍失败走既有失败提 Bug 通路（处置：UC-05）

## 具体用例

### SPEC-01 定时测试：重跑转通过的用例自动登记 Bug

**SPEC-01 定时测试：重跑转通过的用例自动登记 Bug。** 前置：每日定时测试的全量段中，某用例首轮失败、在最多两轮重跑内转通过（不属于预期红灯排除的用例），整轮按通过处理。操作：定时任务运行收尾时自动完成，无需人工触发。预期：为本轮发现的每个这样的用例自动登记一条 Bug；新建 Bug 为待接受状态，由人工在看板接受；登记后整轮运行结论仍为通过，定时任务状态与既有口径一致。

#### 正常流程

##### SC-01 重跑转通过自动登记待接受Bug

- 对应规格：SPEC-01（主断言）＋ SPEC-03（内容）＋ SPEC-05（整轮仍通过）。前置数据：lite-board 内存世界，无既有 Bug；项目根为 Git 仓库（取 HEAD 作被测提交基线）。
- 真实入口操作：页面创建定时任务 → 时钟推进触发真实运行；npm 替身首轮返回 1 条失败 TAP（真实形状：带 location 与 error），重跑替身返回该用例通过。
- 明确预期与独立观测：运行 ok、重跑一轮转通过（基线）；恰新建 1 条待接受 Bug（红灯点：当前 0 条）；Bug 正文含统一标记行、「- 转通过用例：」登记行、所在文件、第 1 轮、首轮错误首行、当次运行编号、输出位置（运行记录）、被测提交、「重跑转通过，属偶发失败」、「未定位」来源；运行账本 bugIds 关联该单且无失败原因。观测面：data/bugs/ 目录、条目状态文件、运行账本 runs.json。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_01_重跑转通过自动登记待接受Bug`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "test_SC_01_重跑转通过自动登记待接受Bug"
}
```

（SPEC-01 反向「无转通过不建单」由同文件 SC-02 护栏守护：首轮全过 → ok、零重跑、零 Bug；不登记，去向见 UC-01。）

### SPEC-02 合回后全量测试：同样自动登记

**SPEC-02 合回后全量测试：同样自动登记。** 前置：开发合回 dev 后由 ATB 自动发起的全量测试中，有用例首轮失败、重跑转通过（REQ-20261214-007 既有重跑机制），整轮按通过留痕。操作：合回全量测试收尾时自动完成。预期：为本轮发现的每个转通过用例自动登记一条 Bug（状态与内容口径同 SPEC-01）；合回流程与全量测试留痕结论（passed）不变。

#### 正常流程

##### SC-03 合回重跑转通过自动登记待接受Bug

- 对应规格：SPEC-02（主断言）＋ SPEC-04（关联字段并入）＋ SPEC-05（fulltest 仍 passed）。前置数据：内存 Git 世界 1 条已计划条目经完整上报成为待合回（与 dev-loop-fulltest-rerun 同款世界）。
- 真实入口操作：`atb loop mergeback`（npm test 替身返回 1 条失败 TAP，重跑替身返回该用例通过）→ `atb loop check --json`。
- 明确预期与独立观测：fulltest 状态 passed 且 rerun 留痕不变（基线）；恰新建 1 条待接受 Bug（红灯点：当前 0 条）；Bug 正文七要素与现象段逐项断言（日志位置与被测提交取自 check.fulltest.logPath / commit）；check 的 fulltest 字段带关联 Bug 单号。观测面：data/bugs/ 目录、条目状态文件、loop check 的 fulltest 字段。
- 实际文件/方法：scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs `testDevRerunPassFilesBug`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "testDevRerunPassFilesBug"
}
```

（SPEC-02 反向由同文件 SC-04 护栏守护：首轮全过 → fulltest passed、零 Bug；不登记，去向见 UC-02。）

### SPEC-03 Bug 内容可直接照着复现

**SPEC-03 Bug 内容可直接照着复现。** 每条自动登记的 Bug 正文包含：用例名、所在测试文件、第几轮重跑转通过、首轮错误信息首行、当次运行记录编号、日志/输出位置（合回通路为全量测试日志文件路径；定时测试为运行记录中保存的输出）、被测提交（发起全量测试时项目根的 HEAD 提交号）；现象段写明「重跑转通过，属偶发失败」，只陈述现象、不预判原因。引入来源按现有自动 Bug 口径写「未定位（排查过程见当次运行记录）」。

#### 正常流程

##### SC-05 Bug 内容七要素与现象段断言（挂靠 SC-01 / SC-03）

- 对应规格：SPEC-03。内容断言随 SC-01（定时测试侧，主映射）与 SC-03（合回侧）逐例执行——两条通路各断言一次全部要素（标记行、登记行、所在文件、轮次、首轮错误首行、运行编号、输出位置、被测提交、现象段、未定位来源），不设独立测试，避免同一操作序列重复跑两遍。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_01_重跑转通过自动登记待接受Bug`；scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs `testDevRerunPassFilesBug`（合回侧同款断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "test_SC_01_重跑转通过自动登记待接受Bug"
}
```

### SPEC-04 运行记录留痕

**SPEC-04 运行记录留痕。** 运行记录写明本次为哪些转通过用例登记或追加了哪条 Bug（沿用现有自动提 Bug 的关联 Bug 字段口径：定时测试写入运行记录既有关联 Bug 字段，合回通路并入 fulltestRun 留痕并经 atb loop check 的 fulltest 字段可读，页面「关联 Bug」展示与提单摘要直接可读）；登记失败时写明失败原因。同一轮内同一用例只产生一条记录（一个用例在一轮里只转通过一次）。完善阶段补充（不改变已确认范围）：SPEC-03 的「当次运行记录编号」在合回通路取全量测试日志文件名（fulltest-<时间>.log，本次运行的自然编号），与「日志位置」同源，不新增字段。

#### 正常流程

##### SC-06 运行记录关联 Bug 字段断言（挂靠 SC-01 / SC-03）

- 对应规格：SPEC-04（关联字段口径）。定时测试侧运行账本 bugIds 与合回侧 fulltest 字段关联单号的断言随 SC-01 与 SC-03 逐例执行，不设独立测试。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_01_重跑转通过自动登记待接受Bug`；scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs `testDevRerunPassFilesBug`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "testDevRerunPassFilesBug"
}
```

#### 异常流程

##### SC-07 建单失败不改判并写明原因

- 对应规格：SPEC-04（登记失败留痕）＋ SPEC-05（结论不改判）。前置数据：lite-board 内存世界；对 data/bugs 路径的 writeFileSync 注入 EACCES（环境边界故障注入，读不拦），建单写 README 即失败。
- 真实入口操作：创建定时任务 → 注入故障 → 时钟推进触发真实运行（首轮失败、重跑转通过）。
- 明确预期与独立观测：运行仍为 ok（红灯点：当前无登记动作、失败原因为 null）；运行账本 bugIds 为空且 bugError 写明失败原因；不留下可读的 Bug 正文（人工可按原因手工补登）。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_07_建单失败不改判并写明原因`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "test_SC_07_建单失败不改判并写明原因"
}
```

### SPEC-05 整轮结论与后续流程不受影响

**SPEC-05 整轮结论与后续流程不受影响。** 登记（或追加）Bug 不改变本轮全量测试的真实结论：合回流程照常归档、发布流程不被阻塞、定时任务按真实结果收尾；重跑机制本身不变（轮数、预算与判定口径都不动）。

#### 正常流程

##### SC-08 结论与流程不受影响断言（挂靠 SC-01 / SC-03 / SC-07）

- 对应规格：SPEC-05。整轮结论断言随三例逐例执行：SC-01 断言定时测试运行仍 ok 且重跑口径不变；SC-03 断言 fulltest 仍 passed、mergeback 正常结束；SC-07 断言建单失败时结论仍不改判（仍 ok）。不设独立测试。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_01_重跑转通过自动登记待接受Bug`（主映射）；`test_SC_07_建单失败不改判并写明原因`；scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs `testDevRerunPassFilesBug`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "test_SC_01_重跑转通过自动登记待接受Bug"
}
```

### SPEC-06 跨运行去重：同一用例已有未关闭的转通过自动 Bug 时追加不新建

**SPEC-06 跨运行去重：同一用例已有未关闭的转通过自动 Bug 时追加不新建。** 前置：同一用例在后续运行（每日定时测试或合回后全量测试）中再次「首轮失败、重跑转通过」，看板已有一条该用例的转通过自动登记 Bug，且该 Bug 尚未完成、未合入 dev（待接受 / 已接受 / 已计划 / 开发中）。操作：运行收尾时自动完成，无需人工触发。预期：不新建 Bug，在既有 Bug 正文追加一次出现记录（写明当次运行编号、转通过轮次与该用例当次的首轮错误首行），并把已计划 / 开发中的既有单自动退回已接受（待接受单状态不变）；本轮运行记录的关联 Bug 字段写既有 Bug 单号。去重识别只认转通过类自动 Bug 的统一标记行（「- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）」，定时测试与合回两条通路共用）与「- 转通过用例：<用例名>」登记行——结果摘要等非登记行里出现用例名不算命中。

#### 正常流程

##### SC-09 已有待接受转通过Bug追加不新建

- 对应规格：SPEC-06（待接受承接，人工答复口径的主要形态）。前置数据：播种待接受转通过 Bug（统一标记行 + 「- 转通过用例：」登记行 + 上一次运行记录，BUG-20261215-901）。
- 真实入口操作：创建定时任务触发真实运行，同用例首轮失败、重跑转通过。
- 明确预期与独立观测：不新建 Bug（红灯点：当前运行不关联任何 Bug）；本轮运行账本 bugIds 关联既有单号；既有单 README 追加出现记录（当次运行编号、第 1 轮、当次首轮错误首行）；待接受状态保持不变。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_09_已有待接受转通过Bug追加不新建`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "test_SC_09_已有待接受转通过Bug追加不新建"
}
```

##### SC-10 已计划转通过Bug追加后退回已接受

- 对应规格：SPEC-06（已计划承接并退回，与 REQ-20261207-001 失败类退回已接受同口径）。前置数据：播种已计划转通过 Bug（BUG-20261215-902，标记行与登记行同上）。
- 真实入口操作：创建定时任务触发真实运行，同用例首轮失败、重跑转通过。
- 明确预期与独立观测：不新建 Bug；既有单 README 追加出现记录；既有单状态自动退回已接受（红灯点：当前无追加、状态停在已计划）；本轮运行关联既有单号。
- 实际文件/方法：scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs `test_SC_10_已计划转通过Bug追加后退回已接受`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs",
  "method": "test_SC_10_已计划转通过Bug追加后退回已接受"
}
```

## 未覆盖范围

- UC-01 SPEC-01 反向（定时测试首轮全过不建单）：同文件护栏 SC-02（`test_SC_02_首轮全过不产生任何Bug`）守护；当前与实现后均应绿，不登记红灯（结论：不处理——红灯门槛只登记新行为用例，反向护栏由 SC-02 守护并在统计表说明）。
- UC-02 SPEC-02 反向（合回首轮全过不建单）：同文件护栏 SC-04（`testDevFirstPassFilesNoBug`）守护，同上不登记（结论：不处理——红灯门槛只登记新行为用例，反向护栏由 SC-04 守护并在统计表说明）。
- UC-03 混合轮边界（转通过与仍失败并存，整轮失败）：登记只在整轮按通过处理时发生；既有 cron 用例 SC-CR-13 护栏该形态不回归，本单不设用例（结论：不处理——登记触发条件按已确认规格限定为「整轮按通过处理」，边界已在 README 异常流程写明，混合轮由既有 SC-CR-13 护栏）。
- UC-04 预期红灯排除用例不参与登记：零重跑零转通过，既有 SC-CR-10 / SC-CR-12 护栏（结论：不处理——预期红灯排除机制本单不改变，既有用例继续护栏）。
- UC-05 重跑后仍失败的既有提 Bug 通路：既有失败类用例（SC-CR-09 等）覆盖，本单不得改变其行为（结论：不处理——既有失败类通路与用例覆盖，本单不改其行为）。
- UC-06 合回通路的去重追加：与定时测试共用同一去重实现（SPEC-06 统一标记行与匹配键，两条通路共用），SC-09 / SC-10 覆盖口径本体，合回侧不单独设用例（结论：不处理——去重口径本体已由 SC-09 / SC-10 覆盖，合回侧复用同一实现，实现走样时由 SC-03 关联字段断言暴露）。
