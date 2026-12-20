# BUG-20261216-006 用例说明

本单是既有用例的断言口径修订：REQ-20261215-001 已把「重跑转通过」改为自动登记 Bug（实现提交 0af1e6cc8，行为有新规格用例覆盖），本单把这 5 处漏改的旧断言修到与已确认规格一致。下文先给统计与影响，再按预期行为逐项列出用例说明；按 `--no-red-tests` 口径不登记 code-ref-js 引用（原因见「红灯用例登记」），用例以「文件 + 具名方法」定位。

## 用例统计

- **修订规模**：5 处断言，分布在 4 个既有测试文件的 5 个用例内；无新增测试文件、无新增用例方法、无删除用例。
- **红灯用例登记**：无（`refine done --no-red-tests` 声明）。原因：本单修复对象是「旧断言与已确认规格不同步」，被断言的行为（重跑转通过自动登记 1 条待接受 Bug、正文带「- 转通过用例：」登记行、运行记录关联字段）已由 REQ-20261215-001 实现并落在 dev；修订后的断言与该实现一致、当轮即转绿，不存在「本单新行为未实现」的红灯用例，也无护栏用例需要登记。
- **执行结果（2026-12-16，refine-6 实测）**：修订后 4 个文件关联用例全部通过——cron-duration-whole-round 3/3、cron-rerun-paths 4/4、cron-stage-run 6/6、cron-stage-verdict 5/5，合计 18 例 0 失败；修订前同命令复现 5 处红灯（失败位置与 README 现象表逐处一致），红灯→绿灯由本轮断言修订独立解释，未改任何业务代码。
- **执行命令**（限定本单范围，可直接执行）：
  - `node --test scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs`
  - `node --test scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`
  - `node --test scripts/tests/ui/tasks/cron-stage-run-req-20261204-001.test.mjs`
  - `node --test scripts/tests/ui/tasks/cron-stage-verdict-bug-20261207-003.test.mjs`
  - `npm run lint`（0 错误 0 警告）
- **用例影响（修订清单，全部为「修改」）**：

| 用例 | 实际文件 / 具名方法 | 对应预期行为 | 受影响断言 | 修订动作与原因 |
| --- | --- | --- | --- | --- |
| SC-02 重跑转通过轮耗时覆盖整轮 | `scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` · `test_SC_02_rerun_passed_covers_whole_duration` | EXPECT-01、EXPECT-02 | `f_bugDirs(f).length === 0`（原 228 行，「场景前提：重跑转通过不提 Bug」） | 改为断言登记 1 条 + Bug 正文「- 转通过用例：SC-B-01 无法归属的失败用例」登记行；场景注释同步；耗时口径断言不动 |
| SC-BUG6-QA01 重跑在时限内转通过后越过时限不再终止或改写账本 | `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` · `testRerunWithinLimitNotKilledLater` | EXPECT-01、EXPECT-02 | `run.bugIds deepEqual []` 与 `f_bugDirs(f) deepEqual []`（原 192–193 行） | 改为断言登记 1 条、`run.bugIds` 与实际登记目录一致、正文登记行存在；时限与账本不改写断言不动 |
| SC-BUG6-QA02 首轮重跑超时后第二轮在时限内转通过 | `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` · `testSecondRerunPassesAfterFirstTimeout` | EXPECT-01、EXPECT-02 | `run.bugIds deepEqual []` 与 `f_bugDirs(f) deepEqual []`（原 236–237 行） | 同 QA01；超时收口与摘要断言不动 |
| SC-11 重跑后通过时失败重跑记重跑后通过 | `scripts/tests/ui/tasks/cron-stage-run-req-20261204-001.test.mjs` · `testRerunPassedStageConclusion` | EXPECT-01、EXPECT-02 | `f_bugCount(f) === 0`（原 527 行，「既有行为不变：重跑后通过不自动提 Bug」） | 改为断言登记 1 条 + 正文「- 转通过用例：SC-11 偶发失败用例」登记行；阶段结论与展示断言不动 |
| SC-03 重跑后通过时结论行与重跑结果读起来一致 | `scripts/tests/ui/tasks/cron-stage-verdict-bug-20261207-003.test.mjs` · `testRerunPassedVerdictStaysConsistent` | EXPECT-01、EXPECT-02 | `f_bugCount(f) === 0`（原 357 行） | 改为断言登记 1 条 + 正文「- 转通过用例：SC-03 偶发失败用例」登记行；结论行一致性与配色断言不动 |

- **未受影响核查（按被改行为反查全部断言调用点）**：全仓 `scripts/tests/` 以「转通过 + 不提 Bug / bugIds / bugDirs / bugCount」反查，其余同字样断言逐处核对均为不同场景、与新规格一致，不修订——人工终止的运行（登记只发生在整轮按通过收尾，cron-rerun-paths QA03/QA04）、无保留失败与全量通过轮（无转通过用例不建单，REQ-20261215-001 异常流程；cron-stage-qa SC-16、cron-duration-qa-branches）、预期红灯排除用例（cron-run-failure:386）、发布前 main 全量测试（REQ-20261215-001「不在范围」，人工答复不登记；main-test-rerun-req-20261214-007）、各文件「触发前无任何 Bug」基线断言。合回通路的同行为用例（dev-loop-fulltest-rerun 3 例）已随 REQ-20261215-001 的 test 提交 d196a0cb3 修订并在失败轮全绿，不在本单重复登记。

## 具体用例

### EXPECT-01 五处旧断言按 REQ-20261215-001 新口径修订且所在用例全部转绿

完整预期文字（README 预期行为 EXPECT-01）：「定时测试首轮失败、失败用例重跑转通过」的运行收尾时自动登记 1 条待接受 Bug（REQ-20261215-001 SPEC-01 已确认），上表 5 处断言按此口径修订：每处改为断言「重跑转通过后自动登记 1 条 Bug」并校验 Bug 正文带「- 转通过用例：<用例名>」登记行（写法参照已修订的 SC-CR-08）；QA01、QA02 同步校验运行记录的关联 Bug 字段（run.bugIds）指向实际登记的转通过 Bug，不再断言空数组。验收条件：修订后 5 处所在用例全部通过；断言的是登记事实（Bug 目录数 / 正文登记行 / 运行记录关联字段），不是只把断言删掉。

#### 正常流程

##### SC-1 首轮失败、第 1 轮重跑时限内转通过：登记 1 条转通过 Bug，运行记录关联该单

- 对应用例：`scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` 的 `testRerunWithinLimitNotKilledLater`（SC-BUG6-QA01）。
- 前置数据：npm 替身退出码 1、一条失败 TAP（用例名「SC-B-01 无主失败用例」）；重跑目标文件在重跑启动前已带转通过标记。
- 入口与操作：页面创建定时任务并手动触发，首轮失败进入第 1 轮重跑，重跑自然转通过后整轮落账；再推进虚拟时钟越过重跑时限。
- 预期与独立观测：账本 ok、保留失败为空；数据卷 `agent-team-board/data/bugs/` 实际登记 1 条 BUG 目录（不再断言 0 条）；运行记录 `run.bugIds` 与登记目录一致；Bug 正文匹配「- 转通过用例：SC-B-01 无主失败用例」登记行；越过时限后账本记录逐字段不变、无第二轮重跑。
- 修订前该用例在 `run.bugIds` 断言处红灯（实际 `['BUG-20261216-001']` ≠ `[]`），修订后转绿。

##### SC-2 第一轮重跑超时未取得结果、第二轮时限内转通过：同样登记 1 条

- 对应用例：`scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` 的 `testSecondRerunPassesAfterFirstTimeout`（SC-BUG6-QA02）。
- 前置数据：npm 替身退出码 1、一条失败 TAP；重跑目标文件第一轮挂住（看不到标记）、第二轮启动前写入转通过标记。
- 入口与操作：页面创建并触发运行；虚拟时钟推进到第一轮重跑时限（挂住进程被结束），第二轮在时限内转通过后整轮落账。
- 预期与独立观测：两轮重跑、摘要写明第一轮未取得结果且不写第二轮未取得结果、不写已人工终止；重跑阶段记 passed-after-rerun；登记 1 条转通过 Bug、`run.bugIds` 与登记目录一致、正文登记行带用例名（第 2 轮转通过，登记轮次以正文「- 转通过轮次：第 2 轮」承载，由既有实现写入）。
- 修订前该用例在 `run.bugIds` 断言处红灯，修订后转绿。

##### SC-3 无法归属的偶发失败第 1 轮重跑转通过（闸门挂起 + 虚拟时钟）：登记 1 条且正文登记行带用例名

- 对应用例：`scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` 的 `test_SC_02_rerun_passed_covers_whole_duration`（SC-02）。
- 前置数据：npm 替身挂起全量（失败 TAP，「SC-B-01 无法归属的失败用例」）、重跑替身第一轮返回通过 TAP；虚拟时钟全量 10 分 + 重跑 5 分。
- 入口与操作：页面创建定时任务并手动触发，全量段放行后进入重跑，重跑转通过落 ok 终态。
- 预期与独立观测：登记 1 条转通过 Bug 且正文匹配「- 转通过用例：SC-B-01 无法归属的失败用例」；本用例真正要测的整轮耗时口径不变——durationMs ≈ finishedAt − startedAt（±1 秒）＝900000ms。
- 修订前该用例在「场景前提：重跑转通过不提 Bug」断言处红灯（1 !== 0），修订后「场景前提」变为断言登记成功，转绿。

### EXPECT-02 修订只改「提不提 Bug」口径，不弱化用例原有业务验收

完整预期文字（README 预期行为 EXPECT-02）：5 个用例各自的业务主体断言原样保留且保持通过；用例注释（场景 / 输入 / 预期 / 单号）随新口径同步修订；只改 `scripts/tests/` 下这 4 个测试文件，不改 `scripts/lib/` 等业务代码。验收条件：4 个文件里除这 5 处外的其余断言逐条未动；git diff 不含 `scripts/lib` 与页面代码；修订后各用例的业务断言与修订前一致。

#### 正常流程

##### SC-4 同一批用例修订后业务主体断言逐条保留并保持通过，改动范围仅限测试断言与注释

- 对应用例：上表 5 个修订用例整体承载，核对方式为修订后重跑 4 个文件（18 例全绿，业务断言与修订前同一批）加 `git diff` 范围核对——diff 仅含 4 个测试文件里 5 处断言及对应注释，无 `scripts/lib`、页面代码改动。
- 覆盖的既有业务验收（每条都来自修订前已存在的断言，本轮未动）：整轮耗时覆盖重跑段（whole-round SC-02）；时限内转通过后越过时限不改写账本、无第二轮（QA01）；第一轮超时收口、第二轮转通过、摘要口径（QA02）；失败重跑记重跑后通过、汇总记通过、阶段列表展示（stage-run SC-11）；结论行「本轮结论 通过」与重跑结果读起来一致、不出现矛盾结论（verdict SC-03）。
- 测试数据沿用各文件既有真实形状 TAP 桩（失败块带 code/message/at 结构，长度未超保存上限的场景与超限场景各有用例），本轮未改桩数据。

### EXPECT-03 同口径旧断言无残留，全量测试不再因本根因红灯

完整预期文字（README 预期行为 EXPECT-03）：全仓 `scripts/tests/` 逐处核查「转通过不提 Bug」类断言，除本单修订的 5 处外，其余同字样断言分属不同场景且与新规格一致，保持不变；4 个测试文件按复现步骤命令复跑全部通过（合计 18 例 0 失败），全量测试不再出现这 5 例失败（另一失败例 SC-BUILD-PUBLISH-03 属 BUG-20261216-007，不在本单范围）。验收条件：`node --test` 跑 4 个文件退出码 0；`npm run lint` 0 错误 0 警告；后续全量测试日志不再出现上表 5 例失败。

#### 正常流程

##### SC-5 全仓反查无漏改：其余「不提 Bug」断言逐处核对口径正确

- 对应核查：grep「转通过」并核对全部「不提 Bug / bugIds 空数组 / Bug 计数为 0」断言的所在场景（详见统计节「未受影响核查」清单）——人工终止不登记、无转通过用例不建单、预期红灯排除不登记、发布前 main 通路按人工答复不登记、运行前基线为 0。
- 结论承载：design.md「根因分析」第 3 点逐处记录核查依据；本块不新增可执行用例（被核查对象是「没有更多漏改」这一事实，由反查记录与全量测试转绿共同验收）。
- 豁免专用用例：本条是反查型验收，事实面由统计节清单与 design.md 根因分析留痕，单独再写一条可执行用例只会重复断言其他用例已覆盖的场景。

## 场景登记

- SCEN-1 定时测试首轮失败、第 1 轮重跑时限内转通过：整轮 ok、自动登记 1 条转通过 Bug（正文带「- 转通过用例」登记行）、运行记录关联该单、越过时限账本不变。（对应：EXPECT-01 SC-1）
- SCEN-2 第一轮重跑超时未取得结果、第二轮时限内转通过：超时收口口径不变，整轮 ok 并同样自动登记 1 条转通过 Bug。（对应：EXPECT-01 SC-2）
- SCEN-3 重跑转通过轮的既有业务验收保持不变：整轮耗时覆盖重跑段、时限与账本不改写、阶段结论与结论行展示一致；修订不弱化断言、不改业务代码。（对应：EXPECT-02 SC-4）
- SCEN-4 同口径旧断言残留核查：其余「不提 Bug」断言场景逐处核对无漏改，合回通路用例已随源单修订全绿。（对应：EXPECT-03 SC-5）

场景覆盖说明：本单对象是既有回归断言，无新增控件与界面（步骤二不适用）；合回通路（REQ-20261215-001 SPEC-02）的转通过登记行为由源单自身用例覆盖且已全绿，属「已覆盖、不重复登记」，未覆盖范围节无登记项。
