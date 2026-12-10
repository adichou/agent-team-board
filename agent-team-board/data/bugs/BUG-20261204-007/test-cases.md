# BUG-20261204-007 用例清单

## 用例统计

总数：13 条用例＝原 3 条（登记轮为红灯用例，修订场景前提后在工作区实测全部通过；覆盖 EXPECT-01 两条与 EXPECT-04 一条）＋ AI 测试轮补充 10 条（SC-QA-01～10，只增不改，登记轮实测 9 绿 1 红；那 1 条红灯 SC-QA-03 已由开发轮修复显示口径后转绿，2026-12-06 复测 10 条全绿，见文末「AI 测试轮补充用例」）。原 3 条EXPECT-02、EXPECT-03 原先豁免专用用例，补充轮已为这两项各补一条护栏用例。原 3 条在 `scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs`；补充 10 条在本单专属文件 `scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs`。

| 预期行为 | 用例编号 | 数量 | 实际文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 耗时覆盖整轮 | SC-01、SC-02 | 2 | 同上文件 · `test_SC_01_rerun_round_covers_whole_duration`、`test_SC_02_rerun_passed_covers_whole_duration` |
| EXPECT-02 无失败轮次口径不变 | SC-QA-01 | 1 | qa-branches 文件 · `test_SC_QA_01_pass_without_rerun_duration` |
| EXPECT-03 运行中不显示误导值 | SC-QA-03（红灯） | 1 | qa-branches 文件 · `test_SC_QA_03_running_shows_no_misleading_duration` |
| EXPECT-01 补充分支 | SC-QA-02、04、05、06、07、09、10 | 7 | qa-branches 文件，方法见文末各条 |
| 终止轮次沿用 aborted 落账值 | SC-QA-08 | 1 | qa-branches 文件 · `test_SC_QA_08_abort_during_rerun_keeps_aborted_duration` |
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

## AI 测试轮补充用例（2026-12-06，只增不改）

补充轮对照 README 每项规格和已有三条用例逐条想「正常路径之外还漏了什么」，新增 10 条用例，全部放在本单专属文件 `scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs`（装配方式与原三条相同：npm 用户命令替身、`mgr.command('node').t_onRun` 重跑闸门、`node:module` register hook 向 `scripts/lib/cron-tasks.mjs` 注入 `litenvi-node/lite-timer` 时钟，各阶段用 `t_advanceMs` 推进，无真实睡眠）。断言口径与原三条一致：终态 `durationMs` 与 `finishedAt − startedAt` 相差不超过 1 秒。实测 **9 绿 1 红**。

| 用例编号 | 名称 | 结果 | 覆盖的分支 |
| --- | --- | --- | --- |
| SC-QA-01 | 全量直接通过的一轮耗时等于全量阶段 | 绿 | EXPECT-02：无重跑时整轮＝全量段，摘要卡 10m0s |
| SC-QA-02 | 任务行历史行与复制文本显示整轮耗时 | 绿 | README 界面设计的显示点 2、3（原用例只看了摘要卡） |
| SC-QA-03 | 重跑挂起期间不显示偏小的固定耗时 | **红 → 绿**（开发轮已修复） | EXPECT-03：运行中摘要卡「耗时」应显示「—」，登记轮实测显示「0ms」 |
| SC-QA-04 | 重跑超时收口的一轮耗时覆盖整轮 | 绿 | 每轮重跑触发 10 分钟超时（BUG-20261204-006）后的整轮 |
| SC-QA-05 | lint 失败自动提 Bug 的一轮耗时与账本一致 | 绿 | lint 失败提 Bug 分支，Bug 正文耗时与账本一致 |
| SC-QA-06 | 输出截断自动提 Bug 的一轮耗时与账本一致 | 绿 | 输出截断提 Bug 分支 |
| SC-QA-07 | npm 启动失败的一轮耗时与账本一致 | 绿 | 子进程启动失败（环境异常）分支 |
| SC-QA-08 | 重跑期间人工终止后迟到结果不改写耗时 | 绿 | 人工终止后迟到回调：aborted 落账值不被改写 |
| SC-QA-09 | 跨天的一轮耗时覆盖整轮 | 绿 | 时钟跨 UTC 零点 |
| SC-QA-10 | 多文件分组重跑的一轮耗时覆盖整轮 | 绿 | 两条失败分布两个文件，每轮两组重跑进程 |

运行命令：

```bash
node --test scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs
```

#### SC-QA-01 全量直接通过的一轮耗时等于全量阶段

- 对应预期行为：EXPECT-02。
- 前置数据：看板空闲、无历史运行；npm 替身挂起全量进程。
- 入口操作：创建任务 → 手动运行 → 全量挂起推进 10 分钟后以通过 TAP、退出码 0 放行。
- 明确预期：终态 ok、不重跑（0 轮、未启动重跑进程）、不提 Bug；`durationMs` 与整轮（600000ms）差 ≤1000ms；全局面板摘要卡「耗时」显示 10m0s（页面渲染「10m0 秒」同义）。
- 独立观测：账本 `runtime/cron/runs.json`；页面摘要卡文本；Bug 目录为空。
- 不应发生的变化：无失败时不进入重跑与提 Bug 阶段。
- 实际文件 / 方法：`scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs` · `test_SC_QA_01_pass_without_rerun_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_01_pass_without_rerun_duration"}
```

#### SC-QA-02 任务行、历史行与复制文本显示整轮耗时

- 对应预期行为：EXPECT-01（README 界面设计显示点 2、3）。
- 前置数据：第一轮失败重跑两轮（整轮 20 分钟）；随后第二轮全量通过（10 分钟），让第一轮进入历史行。
- 入口操作：创建任务 → 手动运行 → 全量 10 分钟后放行失败 TAP → 两轮重跑各推进 5 分钟后放行（仍失败）→ 打开任务模块「定时任务」页签看任务行 → 再手动运行一轮全量通过 → 打开全局面板看历史行 → 点「复制结果与输出」。
- 明确预期：任务行「最近一次」说明含「耗时 20m0」；历史行（第一轮）含「耗时 20m0」；复制文本含「耗时：10m0s」（最新一轮）。
- 独立观测：任务行文本、历史行文本、剪贴板文本（`i_clipboard`）。
- 不应发生的变化：第一轮进入历史后耗时数值不变。
- 实际文件 / 方法：同上文件 · `test_SC_QA_02_display_points_show_whole_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_02_display_points_show_whole_duration"}
```

#### SC-QA-03 重跑挂起期间不显示偏小的固定耗时（红灯）

- 对应预期行为：EXPECT-03（账本 `durationMs` 为空时界面「耗时」显示「—」，不显示偏小固定值）。
- 前置数据：全量失败后进入第一轮重跑并挂起，已推进全量 10 分钟 + 重跑 5 分钟。
- 入口操作：创建任务 → 手动运行 → 全量 10 分钟后放行失败 TAP → 重跑挂起推进 5 分钟 → 读账本与全局接口 → 打开全局面板看摘要卡。
- 明确预期：账本 `durationMs` 为空；全局接口最近一次展示面 `durationMs` 为 null；运行中的摘要卡「耗时」显示「—」，不出现只含全量段的 10m0。
- 独立观测：账本记录、`GET /api/cron/global` 响应、页面摘要卡文本。
- 红灯现象（2026-12-06 登记轮实测，开发轮已修复转绿）：账本与接口的 `durationMs` 都为空，但页面摘要卡显示「触发 12-04 17:30 · 耗时 0ms」而不是「—」。原因是 `scripts/web/app.js` 的 `f_cronDuration` 用 `Number(ms)` 转换，`Number(null)` 得 0，走了「不足 1 秒显示 ms」分支。修复为该函数开头先判空（`ms == null` 显示「—」），真实的数值 0 仍显示「0ms」；修复后本用例通过（2026-12-06 复测，qa-branches 文件 10 条全绿）。
- 实际文件 / 方法：同上文件 · `test_SC_QA_03_running_shows_no_misleading_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_03_running_shows_no_misleading_duration"}
```

#### SC-QA-04 重跑超时收口的一轮耗时覆盖整轮

- 对应预期行为：EXPECT-01（重跑超时分支）。
- 前置数据：重跑替身挂起且始终不放行。
- 入口操作：创建任务 → 手动运行 → 全量 10 分钟后放行失败 TAP → 两轮重跑各推进 10 分钟触发 BUG-20261204-006 的超时。
- 明确预期：两轮都执行、注记含「未取得结果」、终态 failed；`durationMs` 与整轮（1800000ms＝全量 10 分 + 两轮超时各 10 分）差 ≤1000ms。
- 独立观测：账本记录的 `rerun.rounds`、`rerun.output`、`durationMs`、`finishedAt`、`startedAt`。
- 不应发生的变化：超时收口不得少记重跑段耗时。
- 实际文件 / 方法：同上文件 · `test_SC_QA_04_rerun_timeout_covers_whole_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_04_rerun_timeout_covers_whole_duration"}
```

#### SC-QA-05 lint 失败自动提 Bug 的一轮耗时与账本一致

- 对应预期行为：EXPECT-01（lint 失败提 Bug 分支）。
- 前置数据：npm 替身以 lint 报错输出、退出码 1 放行（没有任何 TAP 行）。
- 入口操作：创建任务 → 手动运行 → 全量挂起推进 10 分钟后放行。
- 明确预期：终态 failed、lint 失败、测试未运行、自动提 1 条 Bug；`durationMs` 与整轮（600000ms）差 ≤1000ms；Bug 正文「当次运行」行耗时与账本 `durationMs` 差 ≤1000ms。
- 独立观测：账本记录；`data/bugs/<BUG-ID>/README.md`。
- 实际文件 / 方法：同上文件 · `test_SC_QA_05_lint_failure_duration_matches_ledger`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_05_lint_failure_duration_matches_ledger"}
```

#### SC-QA-06 输出截断自动提 Bug 的一轮耗时与账本一致

- 对应预期行为：EXPECT-01（输出截断提 Bug 分支）。
- 前置数据：npm 替身以超过 12 万字符的报错输出、退出码 1 放行，保存范围内没有任何用例行。
- 入口操作：创建任务 → 手动运行 → 全量挂起推进 10 分钟后放行。
- 明确预期：终态 failed、lint 结果记未知、自动提 1 条 Bug；`durationMs` 与整轮（600000ms）差 ≤1000ms；Bug 正文「当次运行」行耗时与账本 `durationMs` 差 ≤1000ms。
- 独立观测：账本记录；`data/bugs/<BUG-ID>/README.md`。
- 实际文件 / 方法：同上文件 · `test_SC_QA_06_truncated_output_duration_matches_ledger`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_06_truncated_output_duration_matches_ledger"}
```

#### SC-QA-07 npm 启动失败的一轮耗时与账本一致

- 对应预期行为：EXPECT-01 边界（子进程启动失败，外部环境异常）。
- 前置数据：npm 替身挂起后直接发 `error` 事件（模拟找不到 npm）。
- 入口操作：创建任务 → 手动运行 → 全量进程发 error。
- 明确预期：终态 failed、测试未运行、账本记「npm test 启动失败」、不提 Bug；`durationMs` 与整轮差 ≤1000ms（不为空、不为负）。
- 独立观测：账本记录的 `lint.error`、`test.ran`、`bugIds`、`durationMs`。
- 实际文件 / 方法：同上文件 · `test_SC_QA_07_spawn_error_duration_matches_ledger`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_07_spawn_error_duration_matches_ledger"}
```

#### SC-QA-08 重跑期间人工终止后迟到结果不改写耗时

- 对应预期行为：README「已人工终止的轮次沿用现有 aborted 落账值」＋ EXPECT-03。
- 前置数据：第一轮重跑挂起，已推进全量 10 分钟 + 重跑 5 分钟。
- 入口操作：任务行「终止」→ 对话框确认 → 终止落账后才放行重跑闸门 → 再推进 1 分钟。
- 明确预期：账本记 aborted，`durationMs` 与整轮（900000ms＝终止时刻 − 开始时刻）差 ≤1000ms；迟到的重跑结果放行后记录逐字段不变；不产生新记录、不自动提 Bug、无残留运行中状态。
- 独立观测：账本记录深比较；Bug 目录；`GET /api/cron-tasks` 的 `running`。
- 实际文件 / 方法：同上文件 · `test_SC_QA_08_abort_during_rerun_keeps_aborted_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_08_abort_during_rerun_keeps_aborted_duration"}
```

#### SC-QA-09 跨天的一轮耗时覆盖整轮

- 对应预期行为：EXPECT-01（时钟跨天边界）。
- 前置数据：虚拟时钟纪元 2026-12-04T23:55:00.000Z；重跑第一轮转通过。
- 入口操作：创建任务 → 手动运行 → 全量 10 分钟后放行失败 TAP → 重跑推进 5 分钟后放行通过 TAP。
- 明确预期：终态 ok，结束时刻已落在次日；`durationMs` 与整轮（900000ms）差 ≤1000ms。
- 独立观测：账本记录的 `finishedAt`、`startedAt`、`durationMs`。
- 实际文件 / 方法：同上文件 · `test_SC_QA_09_cross_midnight_covers_whole_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_09_cross_midnight_covers_whole_duration"}
```

#### SC-QA-10 多文件分组重跑的一轮耗时覆盖整轮

- 对应预期行为：EXPECT-01（重跑按文件分组分支）。
- 前置数据：两条无法归属的失败用例分布在两个文件，重跑每轮两组进程、共两轮四组。
- 入口操作：创建任务 → 手动运行 → 全量 10 分钟后放行两条失败的 TAP → 四组重跑依次推进 5 分钟后放行（仍失败）。
- 明确预期：共四组重跑进程、两轮；终态 failed；`durationMs` 与整轮（2400000ms＝全量 10 分 + 四组各 5 分）差 ≤1000ms。
- 独立观测：账本记录；重跑替身收到的调用次数。
- 不应发生的变化：分组重跑不得少记任何一组的耗时。
- 实际文件 / 方法：同上文件 · `test_SC_QA_10_multi_file_rerun_covers_whole_duration`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs","method":"test_SC_QA_10_multi_file_rerun_covers_whole_duration"}
```
