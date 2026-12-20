# BUG-20261217-015 用例清单

本单修复「经 `run autocommit` 等不经串行合回的合入没有全量测试留痕，loop 空闲后 `fulltest --rerun` 补测被拒」：loop 空闲且 dev 有未被全量测试留痕覆盖的合入时，`atb loop fulltest --rerun` 应放行补测并按现行口径留痕真实结果；无未覆盖合入时维持拒绝。本文先给出用例统计、影响与执行事实，再按预期行为（EXPECT-01 ~ EXPECT-03）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：3 条登记用例（黑盒：从 `atb run autocommit` / `atb loop mergeback` / `atb loop fulltest` 真实 CLI 入口驱动完整收口与补测流程，核对 npm 命令账本、Git 提交、loop check 响应三处独立事实），全部为本轮新登记，登记时全部红灯（ERR_ASSERTION，红灯点见「红灯与执行事实」）。另有 1 条护栏用例 SC-04（无未覆盖合入时补测维持拒绝、不发起测试进程）随同文件守护边界不变式，按「护栏用例不登记」口径不列入本单登记、不计入总数。
- **用例分组**：EXPECT-01 → SC-01（经 `run autocommit` 重试合入后的空闲补测，本 Bug 原场景）、SC-03（从未有任何留痕项目的首次补测）；EXPECT-02 → SC-02（补测失败后申报门槛、复测转通过与归档放行）。每条预期行为至少一条专用用例。
- **测试文件与方法**：`scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs`：`testAutocommitMergeBackfillRerunAllowed`（SC-01）、`testBackfillFailureGateAndArchiveFlow`（SC-02）、`testFirstBackfillWithoutAnyRecord`（SC-03）、`testNoMeaninglessRerunWithoutNewMerges`（SC-04，护栏不登记）。
- **环境与边界**：litenvi-node lite 链（内存卷 + lite-child_process + lite-cmd-git 真 Git），经 mock agent 完整执行 atb CLI。本 Bug 场景的「首次合回失败 → `run autocommit` 重试合入成功」经**合回前验证 lint 真实失败**（被测项目清单带 lint 脚本，npm 边界装配 lint 退出码 1 → 合回失败；改装配为 0 后重试合入成功）真实到达，不经 Mock 或预置结果。npm run lint 与 npm test 的退出码与输出可配置，**命令账本（调用次数、argv、工作目录）是外部命令观测面**——补测是否真的发起了进程、发起几次、在哪个目录发起，都从账本核对；被测提交用 Git 独立核对；fulltest 留痕经 `loop check --json` 响应（公开观测面）核对。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-03（本单新增 3 条） | `scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs` 上列 3 个方法 | 落实 EXPECT-01 ~ EXPECT-02 全部新行为（EXPECT-03 为护栏豁免，见下） | 空闲补测的放行条件（无待合回 + dev HEAD 超前留痕被测提交）、发起事实（谁发起、几次、在哪发起）、留痕内容（真实结果 / 被测提交）、归档衔接 | 新增：现有实现在空闲相位一律拒绝 `loop fulltest --rerun`（`scripts/lib/batch.mjs` `i_loopFulltest` 相位检查），与本单期望行为相悖 | 见下方「运行命令」 |
| `dev-loop-fulltest-bug-20261212-010.test.mjs` 全部 7 条 | 同文件 `testMergedRoundStartsFullTestOnce` 等 7 个方法 | 无行为变化（EXPECT-03：待全量测试相位内现行行为一律不变） | 这些用例的 `--rerun` / `--result` 调用全部发生在 `loop mergeback` 之后的待全量测试相位，不经过本单放行的空闲分支 | 保留：逐条核对调用相位不受影响，实测 7 条全绿 | `node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` |
| `dev-loop-fulltest-rerun-req-20261214-007.test.mjs` 全部 3 条 | 同文件 `testDevRerunPassLeavesPassedTrace` 等 3 个方法 | 无行为变化（同上） | `--rerun` 均在待全量测试相位（合回后失败复测） | 保留：实测 3 条全绿 | `node --test scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` |
| `dev-loop-concurrency-req-20261212-001.test.mjs` 全部 6 条 | 同文件各方法 | 无行为变化（同上） | `loop fulltest --result pass` 在待全量测试相位留痕归档 | 保留：实测 6 条全绿 | `node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` |
| `deps-consistency-bug-20261215-004.test.mjs`、`swift-mode-routing-req-20261216-012.test.mjs`、`swift-stack-req-20261215-002.test.mjs` | 各文件 `--rerun` / `--result` 相关方法 | 无行为变化（同上） | 依赖一致性拦截与 swift 重跑的 `--rerun` 调用均在待全量测试相位（`loop mergeback` 之后） | 保留：逐文件核对调用相位不受影响，实测分别 3 / 4 / 9 条全绿 | 同左（三文件各自单跑） |

护栏说明（不登记、不占分组计数）：无未覆盖合入时的两项拒绝（账本有待合回或合回失败清单时提示先 `atb loop mergeback`；无新合入——dev HEAD 与最近一次留痕的被测提交一致——不重复复测）由本单新文件的 SC-04（`testNoMeaninglessRerunWithoutNewMerges`，登记时为绿——两种场景在现行实现下本就因相位检查被拒，护栏断言的是放行条件收紧后仍拒绝且不发起测试进程）守护；「并发度 1 不自动发起全量测试」的既有边界不变式仍由 BUG-20261212-010 用例文件的 SC-07 守护，本单不改动任何自动发起路径。

### 运行命令

```bash
# 本单 3 条登记用例（登记时全部红灯；修复后应全绿）
node --test scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs
# 受影响既有用例（核查后实测全绿）
node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs
node --test scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs
node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs
node --test scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs
node --test scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs
node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不改规则）：

```bash
node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs
```

### 红灯与执行事实（2026-12-17 分析轮，工作区 atb/BUG-20261217-015）

- 本单 3 条登记用例实测全部红灯（ERR_ASSERTION，非环境错误），红灯点与本单缺陷一一对应：SC-01 / SC-02 / SC-03 的「空闲补测应放行」断言失败，实际退出码 1，错误为现行相位检查的 `当前不在「待全量测试」相位：全量测试留痕只在串行合回（atb loop mergeback）处理完待合回条目之后记录`。各用例红灯点之前的装配基线断言全部通过：首次收口合回真实失败（回执 autoCommit.status=failed）、`run autocommit` 重试合入成功（committed）、补测前 `loop check` 无 `fulltest` 字段——即本 Bug 的空档（合入成功但无留痕、想补被拒）被用例真实复现。
- 护栏 SC-04 登记时为绿：待合回清单未清与无新合入两种场景下 `--rerun` 均被拒、npm test 零次无谓发起，合回路径自身自动发起一次并归档放行（现行行为保持）。
- 受影响既有用例核查后实测：上表 6 个文件共 32 条用例全部通过（7 + 3 + 6 + 3 + 4 + 9），本单不改业务源码，其断言路径不经过空闲分支。
- 本单新文件 lint（`--max-warnings 0`）0 错误 0 警告。

### 未覆盖范围

- **空闲补测与串行合回同时发起的跨进程竞态**：单进程内补测先置相位再发起、mergeback 前置检查互斥，同一守卫逻辑由现行相位检查覆盖；双 CLI 同时触发的竞态需要并行进程模拟，不做专项用例（与 BUG-20261212-010「运行中窗口」同一处置口径）。
- **dev HEAD 读取失败的极端环境**（`f_devHeadCommit` 返回 null）：留痕被测提交为空时与「无留痕」的区分属实现细节，由实现按现行「读不到时留空，不阻塞留痕」口径处理，不单独造 git 损坏环境。
- **非 npm 技术栈的补测命令选择**（swift test / atb-lintest）：补测复用同一发起核心，命令选择由现行 `f_fulltestCommandOf` 按技术栈判定（swift 文件既有用例覆盖该判定），本单不重复断言。
- **任务面板渲染**：本单无新增界面控件，面板按现行方式呈现 fulltest 字段与 notice 文本，不在本单断言。

## 具体用例

### EXPECT-01 loop 空闲且 dev 有未被全量测试留痕覆盖的合入时，fulltest --rerun 放行补测

正常流程：loop 不在合回 / 待全量测试相位（即空闲）、账本无待合回（pending）与合回失败（failed）的未归档运行，且 dev 自最近一次全量测试留痕以来有新的合入——判定依据是**当前 dev HEAD 与账本最近一次全量测试留痕的被测提交不一致**（留痕取运行中 `fulltestRun.commit`，没有运行记录时取归档 `fulltest.commit`；两者都没有时视为有未覆盖的合入，允许首次补测）——此时执行 `atb loop fulltest --rerun` 应放行：ATB 在项目根对当前 dev 发起恰好一次真实全量测试（与合回路径同一发起核心：命令按技术栈选择、真实退出码为准），并按现行口径留痕——真实结果（passed / failed）、被测提交（发起时的 dev HEAD）、日志原文落 `runtime/dispatch/`；相位进入「待全量测试」，后续处置与归档沿用现行流程（EXPECT-02）。放行不区分合入来自哪条路径：经 `run autocommit` 重试合入（本 Bug 原场景）、并发度 1 上报即合回、确认补交，只要 dev HEAD 超前于留痕被测提交，都走同一补测入口。

验收：经 `run autocommit` 合入成功后（账本此前无本条目的全量测试留痕），执行 `atb loop fulltest --rerun` 退出码 0；`atb loop check` 出现 `fulltest` 字段，其被测提交等于合入后的 dev HEAD、状态为真实退出结果；由此「经 autocommit 合入的条目没有合回后全量测试记录」不再是死局。

核心场景：现有实现在空闲相位一律以相位检查拒绝补测（无论 dev 是否有未覆盖的合入）；修复后放行事实（发起次数、工作目录、被测提交）可在命令账本与 Git 上独立核对，不依赖 CLI 自述。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs","method":"testAutocommitMergeBackfillRerunAllowed"}
```

#### 正常流程

##### SC-01 autocommit 合入后空闲补测放行并留痕真实结果

- 准备数据：内存 Git 世界的项目（并发度 1，最小清单含 test 与 lint 脚本），1 条已计划条目经完整上报（loop next → claim → 工作区写实现文件 → report → receipt reported）；首次收口时 lint 边界装配为退出码 1，合回前验证真实失败 → 上报即合回失败（回执 autoCommit.status=failed）；随后 lint 装配改为 0，`atb run autocommit <RUN-ID>` 重试合入成功；npm test 装配为退出码 0。
- 入口操作：调度方执行 `atb loop fulltest --rerun --json`。
- 预期：rerun 退出码 0；npm 命令账本中 argv 首参为 test 的调用恰好 1 次、cwd 等于项目根；`loop check --json` 的 `fulltest` 字段 status 为 passed、commit 等于合入后 dev HEAD（Git rev-parse 独立观测）。
- 独立观测：npm 命令账本（次数 / argv / cwd）、Git rev-parse、loop check 响应三处互证，不采信 CLI 返回文本中的自述。

异常流程（EXPECT-01 的首次补测分支）：项目从未有任何全量测试留痕（并发度 1 上报即合回、合入后 loop 空闲、账本无 fulltestRun 也无归档 fulltest）时，留痕缺失本身视为有未覆盖的合入，同一入口允许首次补测并留痕。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs","method":"testFirstBackfillWithoutAnyRecord"}
```

##### SC-03 从未留痕的项目允许首次补测

- 准备数据：同上世界（并发度 1，清单不带 lint 脚本），上报即合回一次成功（回执 autoCommit.status=committed）；npm test 装配为退出码 0；账本无任何全量测试留痕（补测前 `loop check` 无 `fulltest` 字段，基线断言）。
- 入口操作：调度方执行 `atb loop fulltest --rerun --json`。
- 预期：rerun 退出码 0；npm test 恰好发起 1 次且在项目根；`loop check` 的 `fulltest` 字段 status 为 passed、commit 等于当前 dev HEAD。
- 独立观测：同 SC-01 三处互证。

### EXPECT-02 补测后的处置与归档沿用现行待全量测试流程

正常流程：补测留痕真实通过后，`atb loop fulltest --result pass --summary "摘要"`（申报与真实结果一致）应归档放行——合回清单归档、loop 回空闲、可开新一轮，归档记录（结果、摘要、被测提交、日志路径）可查。

异常流程：补测真实失败时按失败留痕；申报与真实结果不一致的留痕被拒（现行门槛在补测路径同样生效）；红灯修复后可再次 `--rerun` 复测并按新真实结果留痕，之后按真实结果归档。

验收：补测失败 → `--result pass` 被拒、相位保持待全量测试 → 修复后 `--rerun` 复测转通过 → `--result pass` 归档成功、loop 回空闲。

核心场景：补测不是绕过现行门槛的旁路——失败留痕后手填通过与真实结果不一致仍被拒（拒绝说明指向「申报与真实结果不一致」而非相位问题），复测转通过后按真实结果归档放行，loop 回到可开新一轮状态。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs","method":"testBackfillFailureGateAndArchiveFlow"}
```

#### 异常流程

##### SC-02 补测失败后申报门槛生效复测转通过归档放行

- 准备数据：同 SC-01 世界（autocommit 重试合入成功）；npm test 装配为退出码 1（真实失败，TAP 不带文件位置——不触发失败用例重跑，保持本单聚焦补测边界）。
- 入口操作：`atb loop fulltest --rerun`（真实失败留痕）→ `atb loop fulltest --result pass --summary`（不一致申报）→ npm test 改为退出码 0 后再次 `--rerun`（复测）→ `atb loop fulltest --result pass --summary "红灯已修复，复测通过"`（归档）。
- 预期：首次补测退出码 0 且真实失败留痕（`fulltest` 字段 status 为 failed、npm test 发起 1 次）；不一致申报退出码非 0 且错误说明含「不一致」、留痕保持 failed；复测再发起 1 次（共 2 次）并按新真实结果留痕 passed；归档退出码 0，`loop check` 不再停留待全量测试动作、notice 提示可开新一轮。
- 独立观测：npm 命令账本（次数）、loop check 响应（留痕状态与 notice）、CLI 退出码与错误文本三处互证。

### EXPECT-03 （护栏）无未覆盖合入时不产生无意义复测

已有全量测试留痕、当前 dev HEAD 与留痕被测提交一致（无新合入）、且账本无待合回与合回失败时，loop 空闲下的 `--rerun` 维持现行拒绝（不发起任何测试进程）；账本有待合回或合回失败清单时同样维持拒绝，提示先执行 `atb loop mergeback`（合回完成后 ATB 会自动发起全量测试）。待全量测试相位内的现行行为（`--rerun` 复测、按真实结果归档）一律不变。

豁免专用用例：护栏属现行保持行为——两种场景在现行实现下本就因相位检查被拒（登记时为绿），不满足「登记用例须红灯」的门槛，故不登记；该边界由随同文件的护栏用例 SC-04（`testNoMeaninglessRerunWithoutNewMerges`，不登记）断言：待合回清单未清与归档后无新合入两种场景下 `--rerun` 被拒、npm test 零次无谓发起，合回路径自身自动发起一次并归档放行不变；「并发度 1 不自动发起全量测试」由 BUG-20261212-010 用例文件 SC-07 继续守护。
