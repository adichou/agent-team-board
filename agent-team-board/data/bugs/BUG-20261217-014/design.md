# 设计 — BUG-20261217-014 合回失败的条目被 loop mergeback 跳过后直接进入全量测试相位，输出看似处理完实际一条未合

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261212-010（并发开发合回后由 ATB 启动全量测试并记录真实结果，单号已核验存在）。它引入了「`loop mergeback` 把待合回条目处理完之后，自动进入全量测试相位并发起全量测试」的流程。「合回失败的条目不自动重试、改由 `run autocommit` 或任务页确认后继续」是既有口径，由哪一单引入没有单独定位；两个口径叠加后出现了这个现象——失败条目退出处理范围后，没有任何环节把「还有 N 条没合回」说出来。

## 根因分析

**相关位置**（行号以 dev 现状为准）：

- `scripts/lib/batch.mjs` 第 1174 行 `f_mergeQueueView` 与第 1197–1198 行的计数：待合回（`merge.state === 'pending'`）和合回失败（`'failed'`）分开统计，计数本身正确。
- `scripts/lib/batch.mjs` 第 1937 行：`i_loopMergeback` 的处理循环只过滤 `merge.state === 'pending'`——合回失败的运行（上一轮留下的 `'failed'`）不在处理范围，重跑时一条都不碰，本轮 `results` 为空。
- `scripts/lib/batch.mjs` 第 1952 行：处理循环外层的 `finally` 无条件把相位置为 `fulltest`（`mergebackFinishedAt` 同步落账）；第 1956 行随即无条件发起全量测试。进入全量测试相位的判断条件确认为「无任何条件」——只看处理循环跑完了，不检查「是否还有合回失败的条目挂着」（登记时「没有确认的部分」已追到行）。
- `scripts/lib/batch.mjs` 第 1891 / 1894 / 1899 行：`f_fulltestNotice` 三个分支都写「待合回条目已逐条处理完」。该函数同时供 mergeback 返回（第 1964 行）与 `atb loop check`（第 1420 行附近）使用，是一处共享文案出口。
- `scripts/lib/batch.mjs` 第 1916–1921 行：另一条重入路径——上一轮全量测试已留痕 `passed`/`failed` 时，重跑 `loop mergeback` 直接返回 `stop: 'fulltest'`，notice 写「合回已完成」，对挂着的合回失败条目只字不提。
- `scripts/atb.mjs` 第 2068–2071 行：CLI 文本出口，把上述 notice 与「✓ 串行合回已处理完：成功 N 条 · 失败 M 条」汇总行打印给调度方。

**成因**：`loop mergeback` 的处理范围只覆盖「待合回」。合回失败的条目状态已变成「合回失败」（挂在待人工确认提交），重跑时既不被重试也不被提及，汇总成「成功 0 条 · 失败 0 条」；而相位流转与 notice 只判断「处理循环跑完了」，照常进入全量测试相位、发起全量测试、给出「已逐条处理完」。整条链上没有任何环节核对 `counts.mergeFailed > 0` 这个本来就算得出来的事实。

**上下文调用链**（修一处不看别处会漏的出口）：

- 谁调用：`atb loop mergeback`（`scripts/atb.mjs` 第 2063 行，合回子代理唯一入口）→ `i_loopMergeback` → 逐条 `f_mergebackOne`（第 1533 行，与上报即合回同一条收口合回路径，内部走 `i_retryAutoCommit`）。
- 同一能力的其他出口：`f_fulltestNotice` 是 mergeback 返回与 `loop check` 共用的 notice 文案（两处都要修）；CLI 层（`scripts/atb.mjs` 第 2068–2071 行）的汇总行与 stop 提示行；调度提示词动作行（`scripts/lib/batch.mjs` 第 357–362 行「重新执行 atb loop mergeback 可重试发起」）——该行语义是「重试发起全量测试」，与本单修复不冲突，无需改动。
- 计数出口：`f_loopCounts`（第 1190 行起）已正确产出 `mergeFailed`，`loop check` 的 counts 与合回清单可见失败原因（`f_mergeQueueView` 第 1174 行）——修复以它为「输出须与之一致」的基准，不动计数逻辑。
- Status Board 无独立文案出口（全仓检索「已逐条处理完」「合回已完成」仅命中上述位置），修共享函数与 CLI 汇总行即全覆盖。

**影响通道清单**（步骤一）：

| 通道 | 现状 | 去处 |
| --- | --- | --- |
| `loop mergeback` 重跑输出（文本 + JSON） | 「成功 0 条 · 失败 0 条」+「已逐条处理完」，失败条目不可见 | EXPECT-01 |
| `loop mergeback` 重入（全量已留痕）返回 | 「合回已完成」，失败条目不可见 | EXPECT-01 |
| 全量测试相位流转 | 无条件进入并发起全量测试 | EXPECT-02（不进入，或 notice 写明 N 条未合回与被测 dev 不含这些条目） |
| `atb loop check` 的 notice / status | 「已逐条处理完」（共用文案） | EXPECT-02 |
| `atb loop check` 的 counts.mergeFailed | 正确（失败条数可查） | EXPECT-03（输出与它对齐，计数不动） |
| 调度提示词动作行 | 「重新执行可重试发起」（指全量测试重试） | 语义不受影响，无新规格 |

## 方案

**开源选型（REQ-20260909-015）**：本单为流程输出与文案修正，无可复用的开源库替代（自研理由：改的是本仓库自有 CLI 流程的汇总行、notice 文案与相位判断，属产品自身行为，无对应开源组件），不引入依赖、不创建 licenses.md。

**修复方向（交给开发实施；规格以 README 的 EXPECT-01/02/03 为准，两种实现形态任选其一）**：

- 适用条件（三条规格共同的作用域）：本轮 `loop mergeback` 没有处理任何待合回条目、而仍有合回失败的运行在场。本轮确实逐条处理了条目时既有行为不变（REQ-20261212-001 SPEC-06/07：单条失败不阻塞后续、处理完进入待全量相位；SC-05 有用例锁定，不得回归）。
- `i_loopMergeback` 在处理循环结束后（以及第 1916–1921 行 stop 分支返回前）核对合并失败的运行数（`counts.mergeFailed` 口径）：
  - 选择「重试」：把 `merge.state === 'failed'` 的运行一并纳入处理循环，按重试结果如实输出（运行号、条目号、成功/失败与原因）；
  - 选择「不重试」（既有口径）：输出明确写「N 条合回失败未处理」，逐条列出条目号与运行号，并给出处理入口（`atb run autocommit <RUN-ID>` 或任务页「确认并继续」）；此形态下不得出现「已逐条处理完」「合回已完成」。
- `f_fulltestNotice`（第 1891 / 1894 / 1899 行）与 stop 分支 notice（第 1920 行）在上述适用条件下不再写「已逐条处理完」「合回已完成」；若照常进入全量测试相位，notice 写明 N 条未合回、被测 dev 不含这些条目。该函数同时服务 `loop check`，修一处两出口同时如实；notice 文案函数需要能感知「是否还有未合回失败运行」，不能只看 fulltestRun。
- 进入全量测试相位与否由实现决定（README EXPECT-02 二选一）；不进入时注意保持「重新执行 atb loop mergeback」等既有恢复入口的可用性。
- CLI 汇总行（`scripts/atb.mjs` 第 2069 行）在上述适用条件下，不得只打印「成功 0 条 · 失败 0 条」而无未合回说明；汇总行数字与未合回说明的关系按 EXPECT-01/03 的口径呈现。
- 计数逻辑（`f_loopCounts`、`f_mergeQueueView`）不动：它们是「输出须与之一致」的基准。

## 风险与边界

- 无合回失败条目的主路径不受影响：待合回条目照常逐条串行合回、处理完进入全量测试相位、notice 照常写「已逐条处理完」（此时为真）；既有用例（REQ-20261212-001 SC-05/SC-06、BUG-20261212-010 SC-01/SC-02）锁定的行为不得回归。
- 「本轮处理中单条失败」的场景（REQ-20261212-001 SC-05）与「上一轮失败条目未处理的重跑」场景必须区分开：前者的失败条目已被本轮处理、输出里有失败明细，相位与 notice 照旧；后者的失败条目是上一轮遗留、本轮一条未碰，须按本单三条预期如实输出。修复的判断条件要落在「本轮是否处理过条目」，不能笼统写成「mergeFailed > 0 就不进全量相位」，否则 SC-05 会被误伤。
- 「合回失败的条目不自动重试」是既有口径：若实现选择自动重试，属于口径变更，须在实施说明里写明；用例按契约断言，不预设选择。
- 重试失败条目会再次触发挂起声明（待人工确认提交）与依赖一致性核对：实现若选择重试，需保证失败留痕与既有挂起流程不重复声明（`i_declareCommitConfirm` 对同条目已有活动挂起会抛错，第 109 行起）。
- 单条重试仍失败不阻塞其他条目与相位判断的既有语义保持（REQ-20261212-001 SPEC-06「一条失败不阻塞后续」）。

## 实施记录（开发阶段补，2026-12-17）

**实现形态选择**：两条实现自由度均取「不改变既有口径」的一侧——

1. **不自动重试**：合回失败的条目仍由 `atb run autocommit <RUN-ID>` 或任务页「确认并继续」处理，mergeback 只负责把事实说出来（「合回失败的条目不自动重试」既有口径维持不变）。
2. **照常进入全量测试相位**（README EXPECT-02 的第二种形态）：相位流转零改动，诚实性全部由输出承担——notice 明确写出「N 条合回失败未处理」并说明被测 dev 不含这些条目。这样 REQ-20261212-001 SC-05（处理中单条失败不阻塞、处理完进全量相位）与 BUG-20261212-010 的重试路径在控制流上原样保留，回归面最小。

**判断条件落在「本轮是否处理过条目」**（design 风险节要求）：`i_loopMergeback` 正常返回路径只在 `results.length === 0`（本轮一条未碰）时计算未合回清单并附加 `unmerged` / `unmergedCount` 字段、把清单传入 notice 文案函数；本轮处理过条目（含处理中有失败）时不附加，notice 照旧。重入 stop 分支（全量已留痕）在本轮必然一条未碰，有失败运行在场即走诚实返回。

**改动清单**（均在工作区，行号为改前口径）：

- `scripts/lib/batch.mjs`
  - 新增私有 `f_unmergedView(dataDir)`：合回失败未处理运行的视图（runId + 条目号 + 原因截尾 80 字），与 `f_loopCounts.mergeFailed` 同源于 `f_mergeRuns`，输出与计数天然一致（EXPECT-03）。
  - `f_fulltestNotice(record, unmerged = null)`：共享文案函数增加「未合回在场」分支——点名条目与运行号、说明被测 dev 不含这些条目、给出处理入口；传空或不传保持既有文案（mergeback 返回与 `loop check` 两出口共用，一处修两处如实）。
  - `i_loopMergeback` 重入 stop 分支：有失败运行在场时不再返回「合回已完成」，返回带 `unmerged` 清单与诚实 notice（SC-04）。
  - `i_loopMergeback` 正常返回：本轮未处理任何条目时附加 `unmerged` / `unmergedCount` 并把清单传入 notice（SC-01 / SC-02 / SC-03）；全量测试照常发起（形态 2）。
  - `i_checkLoop` fulltest 分支：notice 传入 `f_unmergedView`，check 与 mergeback 返回同词（SC-02 的 check 侧）。
  - `i_checkLoop` mergeback 动作分支：待合回条数只数 pending（沿用 `counts.pendingMerge` 口径），另有失败运行时逐条点名并附处理入口——修掉「把失败运行说成待合回条目」的旧话术。
  - `i_loopFulltest --rerun`：复测返回的 notice 同样传入未合回清单（显式复测时失败条目仍在场则如实说明）。
- `scripts/atb.mjs`（`loop mergeback` 文本出口）：stop 分支有失败运行时不再打印「合回已完成，待全量测试」，改打「N 条合回失败未处理，待人工处理」；正常分支有 `unmerged` 时不再打印「✓ 串行合回已处理完：成功 0 条 · 失败 0 条」，改打「⚠ N 条合回失败未处理」+ 逐条清单 + 处理入口行。

**验证记录**（v2 口径：lint 静态扫描 + 本单关联用例；工作区执行，2026-12-17）：

- `npm run lint`（eslint . --max-warnings 0）→ 0 错误 0 警告，退出码 0。
- 本单 4 例：`node --test --test-name-pattern "^(?:SC-01 …|SC-02 …|SC-03 …|SC-04 …)$" scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` → 4 pass / 0 fail，全部转绿。
- 影响面回归（test-cases.md「既有用例影响与修订留档」清单 + 同族）：`dev-loop-concurrency-req-20261212-001`、`dev-loop-fulltest-bug-20261212-010`、`loop-check-oversize-bug-20261217-001`（bin + ui 两侧）、`deps-consistency-bug-20261215-004`、`ts-closeout-req-20261216-009`、`dev-loop-fulltest-rerun-req-20261214-007`、`dev-loop-rerun-pass-bug-req-20261215-001`、`swift-mode-routing-req-20261216-012`、`swift-stack-req-20261215-002` → 41 pass / 0 fail。既有口径（SC-05 相位照旧、BUG-20261212-010 重试与留痕、超限裁剪）无回归。
- 本单开发未新增用例（按已确认 4 例实现），test-cases.md 无需补登记。
