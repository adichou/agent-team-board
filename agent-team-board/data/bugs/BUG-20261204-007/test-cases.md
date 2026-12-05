# BUG-20261204-007 用例清单

## 用例统计

总数：3 条用例（登记轮为红灯用例，本轮修订场景前提后在工作区实测全部通过），覆盖 EXPECT-01（两条）与 EXPECT-04（一条）；EXPECT-02、EXPECT-03 为行为不变 / 现状已满足的规格，豁免专用用例（理由见各条目内说明）。全部用例集中在同一文件：`scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs`。

| 预期行为 | 用例编号 | 数量 | 实际文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 耗时覆盖整轮 | SC-01、SC-02 | 2 | 同上文件 · `test_SC_01_rerun_round_covers_whole_duration`、`test_SC_02_rerun_passed_covers_whole_duration` |
| EXPECT-02 无失败轮次口径不变 | 无（豁免） | 0 | — |
| EXPECT-03 运行中不显示误导值 | 无（豁免） | 0 | — |
| EXPECT-04 历史记录不篡改 | SC-03 | 1 | 同上文件 · `test_SC_03_history_record_not_rewritten` |

**用例影响（本轮修订，2026-12-05 交回分析）**：SC-01、SC-02、SC-03 三条已确认用例的场景前提与本工作区合并进的 BUG-20261204-006 行为冲突——006 给每轮重跑加了 10 分钟虚拟超时（`scripts/lib/cron-tasks.mjs` 的 `f_runNodeTest` 内 `RERUN_TIMEOUT_MS`，超时把挂住的重跑整组终止、按「未取得结果」收口），而原用例按「每轮重跑推进 15 分钟后经闸门放行」设计：超时先于放行触发，轮次被提前收口——SC-01 / SC-03 的整轮只剩 30 分钟（前提断言 `wholeMs==2400000` 实测 1800000），SC-02 第二轮闸门永不被放行（状态停在 running 直到轮询超时）。无论本单修复是否落地这三条都失败，属用例前提与合并后现状不一致（证据见 run-20261205-787 交回记录），不是实现错误。本轮只修订场景前提与随之而来的期望数值，业务断言口径不变（终态「耗时」＝整轮，含失败用例重跑段）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 重跑轮耗时覆盖整轮 | 同下表文件 · `test_SC_01_rerun_round_covers_whole_duration` | EXPECT-01 口径不变 | 两轮重跑推进 15 分 → 各 5 分；整轮 2400000ms → 1200000ms；摘要卡 40m0s → 20m0s | 修改（放行须先于 006 的每轮 10 分钟虚拟超时） | 见下方运行命令，实测通过 |
| SC-02 重跑转通过轮耗时覆盖整轮 | 同下表文件 · `test_SC_02_rerun_passed_covers_whole_duration` | EXPECT-01 口径不变 | 重跑推进 15 分 → 5 分；整轮 1500000ms → 900000ms | 修改（同上，且保证放行先于超时、转通过判定不受影响） | 同上，实测通过 |
| SC-03 新口径落账不回写历史记录 | 同下表文件 · `test_SC_03_history_record_not_rewritten` | EXPECT-04 口径不变 | 两轮重跑推进 15 分 → 各 5 分；本轮整轮 2400000ms → 1200000ms | 修改（同 SC-01） | 同上，实测通过 |

SC-01 摘要卡断言补充：页面 zh 往返翻译会把以 s 结尾的文本段按「◇ 秒」动态词条译回中文（`scripts/web/i18n.js` 的 `ZH_PATTERNS`），`f_cronDuration` 的「20m0s」在页面上实际渲染为「20m0 秒」——原断言 `includes('40m0s')` 在该显示形态下同样不可能命中，断言已兼容两种形态（排除修复前只含全量段的「10m0s / 10m0 秒」）。

**既有用例核查**：本单为再次分析，除上述三条本单用例外，没有既有用例因规格变化需要修改。逐一核查了定时测试失败链路的既有用例——`cron-run-failure-req-20261030-001`（失败归属/重跑/提 Bug）、`cron-run-now-req-20261130-004`（立即运行）、`cron-failure-attribution-bug-20261201-008`（归属明细）、`cron-truncated-output-bug-20261201-003`（截断）——它们都不断言 `durationMs` 数值或界面「耗时」文案，本单修复不触碰其断言口径；其中重跑转通过场景（SC-CR-08）若日后加耗时断言将随新口径变化，当前不受影响。

**入口与装配（atb/no-undeclared-entry-in-test）**：文件分区 `ui/tasks`；清单入口为 package.json `bin` 的 `atb`（uiTest.startup `atb serve`），经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 装配（liteHttp / liteServer / liteChildProcess / liteProcess / liteFs 门面 + lite-cmd-git / lite-cmd-node / lite-cmd-os 命令集 + liteBrowser 共享页面）；UI 首跳页面 `/?project=/mock/project`（uiTest.index 缺省 `/`）。环境边界控制：npm 用户命令替身（`litenvi-node/lite-cmd-mgr.mjs` 的 `t_defineUserCommand`，命令边界，不替换解析/归属/提 Bug 等自研业务步骤）；重跑进程替身（`mgr.command('node').t_onRun` 闸门）；时钟边界经 `node:module` register hook 向 `scripts/lib/cron-tasks.mjs` 注入 `litenvi-node/lite-timer` 遮蔽绑定，各阶段耗时用 `t_advanceMs` 手动推进，不用真实睡眠。

**修订与验证说明（原红灯说明）**：三条用例在登记轮（2026-12-04）按合并前代码实测红灯，红灯点为终态 `durationMs` 只含全量段（600000ms ≠ 整轮 2400000 / 1500000ms）。2026-12-05 本工作区合并 dev 带入 006 的每轮重跑超时后，用例前提失效（修复实现前后失败点完全一致，见 run-20261205-787）；本轮按上方影响表修订前提后，在本工作区（修复实现已按 design.md 方案 1 落地）实测三条全部通过（3 pass / 0 fail，退出码 0），lint 0 错误 0 警告。本轮没有新登记的红灯用例：领取时已有的三个引用块原样保留、未新增登记。

**运行命令**（`--test-name-pattern` 按需取其中一条或全部）：

```bash
node --test --test-name-pattern "^(SC-01 重跑轮耗时覆盖整轮|SC-02 重跑转通过轮耗时覆盖整轮|SC-03 新口径落账不回写历史记录)$" scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs
npm run lint
```

## 具体用例

### EXPECT-01 耗时覆盖整轮

卡片、历史行、任务行「最近一次」说明、复制文本和自动 Bug 正文里显示的「耗时」等于本轮从开始到结束的总时长，包含全量测试、失败用例重跑和自动提 Bug 三段。
验收：有失败用例、触发重跑的一轮结束后，「耗时」与账本 `finishedAt − startedAt` 一致，误差 1 秒以内；自动提 Bug 正文里「当次运行」行的耗时与卡片一致。

#### 正常流程

##### SC-01 失败重跑并自动提Bug的一轮：卡片与账本耗时为整轮

- 对应预期行为：EXPECT-01。
- 前置数据：看板空闲、无历史运行；npm 替身与重跑替身挂起在途进程；虚拟时钟固定纪元起步。
- 入口操作：`POST /api/cron-tasks` 创建任务 → `POST /api/cron-tasks/<id>/run` 手动运行 → 全量挂起推进 10 分钟后放行（失败 TAP）→ 第一轮重跑推进 5 分钟后放行（仍失败）→ 第二轮重跑推进 5 分钟后放行（仍失败；每轮放行先于 006 引入的每轮 10 分钟虚拟超时）。
- 明确预期：终态 `durationMs` 与整轮（1200000ms，全量 10 分 + 两轮重跑各 5 分）差 ≤1000ms；全局面板摘要卡「耗时」显示整轮（f_cronDuration 为 20m0s，页面 zh 往返翻译实际渲染「20m0 秒」，断言兼容两种形态）；自动 Bug 正文运行行耗时与卡片一致；运行中不提前写入 `durationMs`。
- 独立观测：账本 `runtime/cron/runs.json`（startedAt / finishedAt / durationMs / rerun）；页面摘要卡文本；`data/bugs/<BUG-ID>/README.md`。
- 不应发生的变化：运行中记录不得提前出现 `durationMs`；两轮重跑不得少记；终态失败判定与提 Bug 行为不变。
- 实际文件 / 方法：`scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` · `test_SC_01_rerun_round_covers_whole_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs","method":"test_SC_01_rerun_round_covers_whole_duration"}
```

##### SC-02 重跑转通过的一轮：整轮耗时同样覆盖重跑段

- 对应预期行为：EXPECT-01（ok 终态分支）。
- 前置数据：同 SC-01 的装配；重跑替身第一轮返回通过 TAP。
- 入口操作：创建任务 → 手动运行 → 全量推进 10 分钟后放行（失败 TAP）→ 重跑推进 5 分钟后放行（转通过；先于每轮 10 分钟虚拟超时）。
- 明确预期：终态 ok、`rerun.rounds=1`、不提 Bug；终态 `durationMs` 与整轮（900000ms，全量 10 分 + 重跑 5 分）差 ≤1000ms。
- 独立观测：账本记录字段直读；Bug 目录保持为空。
- 不应发生的变化：转通过判定、无 Bug 行为不变。
- 实际文件 / 方法：同上文件 · `test_SC_02_rerun_passed_covers_whole_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs","method":"test_SC_02_rerun_passed_covers_whole_duration"}
```

#### 异常流程

EXPECT-01 的异常分支（重跑无结果、重跑期间终止等）由既有用例覆盖（cron-run-failure-req-20261030-001 的 SC-CR-14 / SC-CR-15），这些分支只改变终态写账时机、不改变本单「终态耗时＝整轮」的断言口径，不重复登记。

### EXPECT-02 无失败轮次口径不变

全量测试直接通过、没有重跑的运行，耗时与改动前口径一致。这类轮次整轮只有全量一段，不存在被漏掉的时间，两种算法结果相同。
验收：全量直接通过的一轮，「耗时」仍等于全量阶段时长，行为不变。

豁免专用用例：这是「行为不变」约束——无失败轮次不经重跑与提 Bug 阶段，整轮时长恒等于全量段时长，现行实现已满足；为它登记的专用用例只可能是绿灯，不属于分析阶段可登记的红灯。开发实施时随 SC-01 / SC-02 的断言（`durationMs ≈ finishedAt − startedAt`）在无重跑轮次上自然成立回归即可。

### EXPECT-03 运行中不显示误导值

运行中的记录不显示一个偏小的固定耗时。按现有运行中口径处理：账本未落终态前 `durationMs` 为空，界面「耗时」显示「—」。
验收：运行中「耗时」显示「—」或随刷新递增，不显示偏小固定值。

豁免专用用例：现状已满足——运行中账本 `durationMs` 为 null，界面 `f_cronDuration(null)` 显示「—」，无可登记的红灯；SC-01 已在第二轮重跑挂起期间断言「运行中不提前写入 durationMs」，作为该口径的护栏。

### EXPECT-04 历史记录不篡改

已落账的历史运行记录不改写。新口径只影响其生效后结束的运行；历史账本记录的 `durationMs`、`finishedAt` 等字段保持原值。
验收：修复后新跑一轮，既有历史记录逐字段不变；如界面改用「结束时间 − 开始时间」计算显示，历史记录显示的耗时随之为整轮时长，同样可接受。

#### 正常流程

##### SC-03 新口径落账不回写历史记录

- 对应预期行为：EXPECT-04（并回归 EXPECT-01）。
- 前置数据：种子 `runs.json` 预置一条 failed 历史记录（id `cr-seedold-0001`，`durationMs=758000ms` 旧口径值）；命令与时钟装配同 SC-01。
- 入口操作：创建任务 → 手动运行 → 全量推进 10 分钟后放行（失败 TAP）→ 两轮重跑各推进 5 分钟后放行（仍失败；每轮放行先于每轮 10 分钟虚拟超时）。
- 明确预期：历史记录深比较逐字段不变（含旧口径 `durationMs`）；本轮终态 `durationMs` 与整轮（1200000ms，全量 10 分 + 两轮重跑各 5 分）差 ≤1000ms。
- 独立观测：账本文件直读，按 id 分别取历史记录与本轮记录。
- 不应发生的变化：裁剪、归属、提 Bug 等既有行为不受预置历史记录影响。
- 实际文件 / 方法：同上文件 · `test_SC_03_history_record_not_rewritten`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs","method":"test_SC_03_history_record_not_rewritten"}
```
