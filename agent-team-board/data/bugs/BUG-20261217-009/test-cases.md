# BUG-20261217-009 用例

本单是**用例债修订**：产品行为无缺陷，判负的是四个测试文件里的用例断言口径与隔离前提。修订动作全部为「修改既有用例」，无新增、无删除、无弱化。

## 用例统计

- 总数：修订 11 例（判负修复 4 例 + 同文件同型预防修订 7 例），全部为既有用例的断言口径 / 前提修订。
- 判负修复（登记的 4 例）：SC-MR-02（cron-run-now）、SC-09（cron-stage-marker）、SC-14（cron-stage-qa）、SC-BUG6-QA02（cron-rerun-paths）。
- 同文件同型预防修订：SC-15 / SC-17 / SC-18 / SC-19 / SC-23（cron-stage-qa，与 SC-14 同机理的绝对时刻残留，随本单锚点口径一并修订，避免同一文件半修）；SC-BUG6-QA01 / QA03（cron-rerun-paths，与 QA02 同一标记隔离缺陷，随本单自持口径一并修订）。
- 修订依据与影响：断言从「对冻结纪元的精确相等」改为语义等价的「受理锚点 + 受控推进量」（沿用 BUG-20261211-010 已人工确认口径，护栏保留、推进量与语义断言不变）；QA 系列的标记文件状态改在重跑启动钩子里自持（不再依赖上一例装配建立的透传状态）。`f_AT` helper 增加 `from` 缺省参数，向后兼容。理由与级联链根因见 design.md。
- 涉及文件与方法：
  - `scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` → `testManualRunKeepsCronSchedule`（SC-MR-02）
  - `scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs` → `testMarkerlessDurationsFromProcessWindows`（SC-09）
  - `scripts/tests/ui/tasks/cron-stage-qa-req-20261204-001.test.mjs` → `testLintProcessCloseStartsTestStage`（SC-14）、`testLintFailureKeepsTestStagePending`（SC-15）、`testAbortDuringTestStageKeepsEarlierStage`（SC-17）、`testRerunStageElapsedAndFixedDuration`（SC-18）、`testAbortDuringRerunStageMarksRerunAborted`（SC-19）、`testNpmSpawnFailureMarksLintFailedAndRestNotRun`（SC-23）
  - `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` → `testRerunWithinLimitNotKilledLater`（QA01）、`testSecondRerunPassesAfterFirstTimeout`（QA02）、`testAbortDuringRerunIgnoresLateTimeout`（QA03）
- 红灯说明：本单无新行为红灯用例——修订后的断言描述当前实现已正确的业务语义，转绿即验证目标达成，没有待实现行为可供红灯。随 `refine done --no-red-tests` 申报，本文件不保留 code-ref-js 引用（无红灯登记口径），文件 / 方法以上述清单为准。
- 执行命令与结果（2026-12-17 完善轮，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-009`）：
  - 修订前复现（同配置，判负证据）：`node --test scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs` → SC-08 装配失败、SC-09 判负（实得 09:30:06.000Z，期望 09:30:05.000Z，+1000ms）；`node --test scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` → QA01 装配失败、QA02 判负（诊断实测 `rounds=1、ended=1、rerun 输出空、markerExists=true`）；SC-MR-02 / SC-14 同配置判负，形态与全量日志一致（全量实得 +200ms）。全量证据：`agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z.log`（QA02 第 9813 行、SC-MR-02 第 9943 行、SC-09 第 10224 行、SC-14 第 10264 行起）。
  - 修订后（同一台机器、同一「首例装配失败 → 次例重开板」配置）：
    - `node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` → SC-MR-01 装配失败（环境类，BUG-20261216-015/014 域）；SC-MR-02～SC-MR-10 全部 ok。
    - `node --test scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs` → SC-08 装配失败（环境类）；SC-09 ok。
    - `node --test scripts/tests/ui/tasks/cron-stage-qa-req-20261204-001.test.mjs` → SC-13 装配失败（环境类）；SC-14～SC-25 全部 ok。
    - `node --test scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` → QA01 装配失败（环境类）；QA02～QA04 全部 ok。
  - 静态检查：`npm run lint`（eslint . --max-warnings 0）整仓退出码 0，0 错误 0 警告。
- 未执行 / 未覆盖：整仓 `npm test` 未跑（v2 口径只跑 lint 与本单关联用例）；首例装配失败（SC-MR-01 / SC-08 / SC-13 / QA01）未修——环境类，归属 BUG-20261216-015 / BUG-20261216-014。

## 具体用例

### EXPECT-01 三个时间戳用例改为受理锚点口径后转绿，业务语义不变

对应 README 预期行为 EXPECT-01 全文：SC-MR-02 / SC-09 / SC-14 的绝对时刻断言改为「受理锚点 + 受控推进量」口径，在「前例装配失败 → 本例重开板（时钟被推进 N×200ms）」配置下全部通过，业务语义保持原样（triggerAt 记受理发生时刻、阶段起止取各自进程窗口、durationMs 按测试控制的推进量精确断言）。

#### 正常流程

##### SC-01 SC-MR-02 手动运行 triggerAt 记受理锚点且到点记录仍是 cron 分钟

- 对应：EXPECT-01；修订用例 SC-MR-02（`testManualRunKeepsCronSchedule`）。
- 修订前：`manual.triggerAt === '2026-11-30T10:00:30.000Z'`（冻结纪元），前例装配失败重开板后实得纪元 + N×200ms 判负。
- 修订后：触发前读受控时钟 `liteTimer.now()` 作受理锚点，断言 `manual.triggerAt` 等于锚点、并保留「锚点不早于冻结纪元」护栏；`scheduled.triggerAt` 仍精确断言 cron 分钟 10:01:00.000（取分钟边界，与时钟推进无关）；任务配置基线 deepEqual、两段编排断言不变。
- 执行结果：修订后同配置 ok。

##### SC-02 SC-09 两段耗时取自各自进程窗口（锚点口径）

- 对应：EXPECT-01；修订用例 SC-09（`testMarkerlessDurationsFromProcessWindows`）。
- 修订前：`lint.startedAt === f_T0` 等四处对冻结纪元的精确相等，前例装配失败重开板后判负（本机实得 09:30:06.000Z，+1000ms）。
- 修订后：开板运行后读本轮 `startedAt` 作锚点并断言护栏；`lint.startedAt` 断言等于锚点（开始于运行开始时刻语义保留）；`lint.finishedAt` / `test.startedAt` / `test.finishedAt` 改为 `f_AT(12s / 12s / 17s, 锚点)`；`durationMs` 12 秒 / 5 秒与阶段结论、界面显示断言不变。
- 执行结果：修订后同配置 ok。

##### SC-03 SC-14 lint 进程结束判定全量测试开始（锚点口径）

- 对应：EXPECT-01；修订用例 SC-14（`testLintProcessCloseStartsTestStage`）。
- 修订前：`lint.finishedAt === f_AT(20_000)`、`test.startedAt === f_AT(20_000)`（冻结纪元基准），前例装配失败重开板后判负（全量实得 09:30:25.200Z）。
- 修订后：两处改为 `f_AT(20_000, 锚点)`（受理后第 20 秒语义保留），护栏保留；`lint.durationMs` 20 秒、阶段结论与界面显示断言不变。
- 执行结果：修订后同配置 ok。

##### SC-04 SC-15 / SC-17 / SC-18 / SC-19 / SC-23 同文件同型残留一并改锚点口径

- 对应：EXPECT-01（同机理预防修订）；修订用例 SC-15（`testLintFailureKeepsTestStagePending`）、SC-17（`testAbortDuringTestStageKeepsEarlierStage`）、SC-18（`testRerunStageElapsedAndFixedDuration`）、SC-19（`testAbortDuringRerunStageMarksRerunAborted`）、SC-23（`testNpmSpawnFailureMarksLintFailedAndRestNotRun`）。
- 修订前：各自对冻结纪元的 `startedAt === f_T0` 或 `finishedAt === f_AT(…)` 精确相等，处于与前例相邻的判负位（SC-14 判负时它们侥幸通过——自身的开板不再驱动时钟），属同一缺陷面。
- 修订后：一律改为「锚点（本轮 `startedAt`）+ 受控推进量」并保留护栏；各例的耗时 / 终止时刻 / 放行时刻推进量断言与语义不变。
- 执行结果：修订后同配置全部 ok。

### EXPECT-02 QA02 的场景前提自持，running 基线可稳定观察

对应 README 预期行为 EXPECT-02 全文：标记文件状态改在重跑启动钩子里设置（本例装配完成后触发、透传必已生效、必落真实磁盘），QA02 第一轮启动前删标记（挂住）、第二轮启动前写标记（转通过），QA01 写标记、QA03 删标记同口径；「运行应已落账本（running）」在首轮挂住期间可稳定观察，`ended.count === 0` 基线成立，后续断言链不变。

#### 正常流程

##### SC-09 SC-BUG6-QA02 标记状态自持后首轮挂住、第二轮转通过

- 对应：EXPECT-02；修订用例 QA02（`testSecondRerunPassesAfterFirstTimeout`）。
- 修订前：用例开头删标记依赖上一例装配建立的透传状态，上一例装配失败时删除落在内存卷、真实标记残留，首轮重跑瞬间转通过（诊断实测 `rounds=1、ended=1、rerun 输出空、markerExists=true`），running 基线 15 秒轮询超时判负。
- 修订后：`onSpawn` 钩子里第一轮启动前 `rmSync(f_MARKER)`、第二轮启动前 `writeFileSync(f_MARKER, 'pass')`；running 基线、`ended.count` 基线、超时收口（第一轮未取得结果）、第二轮转通过、自动提 Bug 与关联、摘要口径等原断言全部保留。
- 执行结果：修订后同配置 ok（QA01 装配失败的级联配置下）。

#### 异常流程

##### SC-10 SC-BUG6-QA01 标记写入自持（时限内转通过不受前例失败影响）

- 对应：EXPECT-02（同缺陷面预防修订）；修订用例 QA01（`testRerunWithinLimitNotKilledLater`）。
- 修订前：标记在用例开头写入，此时本例尚未开板、透传未建立——若上一例装配失败，写入会落在内存卷、首轮重跑读不到标记而挂住，用例前提反转。
- 修订后：`onSpawn` 第一轮启动前写标记；「重跑一轮即转通过、越过时限不改写账本」的原断言链不变。
- 执行结果：修订后同配置下 QA01 本身因首例装配失败判负（环境类，与本单无关）；其标记自持口径与 QA02/QA03 一致，装配成功配置下按原语义通过。

##### SC-11 SC-BUG6-QA03 标记删除自持（人工终止场景不受前例失败影响）

- 对应：EXPECT-02（同缺陷面预防修订）；修订用例 QA03（`testAbortDuringRerunIgnoresLateTimeout`）。
- 修订前：与 QA02 同型的开头删标记（依赖上一例透传状态）。
- 修订后：`onSpawn` 第一轮启动前删标记；「没有运行时终止拒绝、终止后挂住进程被结束、迟到超时不改写账本」的原断言链不变。
- 执行结果：修订后同配置 ok。

### EXPECT-03 修订不得弱化或删除验证

豁免专用用例：EXPECT-03 是对修订动作本身的约束（不删断言、不放宽推进量、护栏保留），由 SC-01～SC-08 每个修订用例内的护栏断言（「锚点不早于冻结纪元」）与全部保留的推进量 / 语义断言直接体现，不单列用例；修订前后的断言对照已逐例写在上方 SC 块内，人工核对时按块核对。

### EXPECT-04 修订不外溢出本单四个文件

豁免专用用例：EXPECT-04 是修订范围约束，由用例统计的涉及文件清单（仅四个涉案文件）与执行记录（四文件全量单跑结果，其余用例除装配失败首例外全部 ok）证明；`cron-stage-run` 的同型残留未修订并在 README「未覆盖范围」写明。
