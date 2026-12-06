# 用例 — BUG-20261204-001 全量用例报错修复

## 用例统计

- **条目形态说明**：本条是「验证全量套件整体状态」的验收型条目。登记时只有标题，README 无带编号规格，**不做规格映射核对**；用例按 README 的预期行为（EXPECT-01～03）分组，均为黑盒验收用例，形态是「在仓库根目录跑全量 `npm test` 并核验结果与过程合规」，不新增可执行测试文件、不登记 code-ref-js（开发阶段按需登记）。
- 总用例数：16（C01～C07 手工验收用例；QA-01～QA-09 可执行补充用例，见文末「QA 补充用例」节）。
- 分组与数量：EXPECT-01 全量通过 → C01、C02；EXPECT-02 归属边界 → C03、C04、C05；EXPECT-03 过程合规 → C06、C07。
- QA 补充（2026-12-06，AI 测试轮）：本条实际改了产品代码 3 处（均在 scripts/lib/refine-store.mjs 的分析 loop），原有 C01～C07 都是「跑全量 + 查记录」的验收用例，没有直接打到这 3 处修复的分支。新增 9 条可执行黑盒用例补这部分，编号 QA-01～QA-09，代码在专属文件 scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs。
- 涉及对象：仓库根 `npm test`（含 pretest 的全仓 lint）、修复后的测试文件与本文档处置记录；不指向单一方法。
- 用例影响：本轮分析未新增、未修改、未淘汰任何可执行用例（只做手工分析与文档，不动 scripts/ 下文件）。修复阶段改写/淘汰用例时，须回填本文档「用例影响」并列明文件与方法。
- 基线数据（2026-12-04，dev HEAD 5180a6e9 实测）：1363 例，通过 1094、失败 269、退出码 1。失败六类分布见 README「问题现象」。

## 具体用例

### EXPECT-01 全量套件通过

#### 正常流程

##### C01 修复后全量 npm test 除点名外部归属外全部通过

- 对应预期：EXPECT-01。
- 前置：dev 分支工作区干净；本条修复已合入。
- 操作：在仓库根目录执行 `npm test`（约 10 分钟，超时给足）。
- 预期：输出统计 `# fail` 为 0，或仅剩逐条点名的归属其他条目的失败（当前已知最多 1 个：BUG-20261203-006 登记用例「整理后仍有未提交业务文件时停止合回」，且该条必须注明归属与依赖原因）；六类历史失败（批次命令残留、旧建轮界面、litenvi-node 接口、守护正则、未定位堆）中本条范围内的用例全部转绿。
- 独立观测：进程退出码；输出末尾 `# tests / # pass / # fail` 统计。

##### C02 退出码为 0

- 对应预期：EXPECT-01。
- 前置：同 C01。
- 操作：同 C01，单独记录进程退出码。
- 预期：退出码 0（若只剩点名的外部归属失败且看板口径接受，则以测试报告记录的口径为准并留痕）。
- 独立观测：`echo $?` 或等价的进程退出码记录。

### EXPECT-02 明确归属边界

#### 正常流程

##### C03 归属 BUG-20261203-006 的用例保持原样且被点名

- 对应预期：EXPECT-02 边界第 1 条。
- 前置：BUG-20261203-006 仍未复工（闸门修正版未进 dev）。
- 操作：核对 scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs 中「BUG-20261203-006 整理后仍有未提交业务文件时停止合回」的用例代码未被本条改动（`git log`/`git diff` 核对该用例函数 testStopsMergeWithUncommittedBusinessFile 无修改）；再查本条 test-report.md 是否把它列为「已知外部失败」并注明归属 006。
- 预期：用例代码与断言逐字未变；测试报告点名归属；本条没有恢复 a611646b 撤回的闸门代码（scripts/lib/worktree.mjs 无相关新增）。

##### C04 litenvi-node 相关修复未私改平级仓

- 对应预期：EXPECT-02 边界第 2 条。
- 前置：修复方案含 litenvi-node 相关 17 个失败的处置。
- 操作：核对 /Users/adichou/Documents/src/litenvi-node 工作区没有因本条产生的改动（`git -C ../litenvi-node status`）；核对条目文档中是否留下了「需要改依赖仓时先向用户说明并征得同意」的留痕（若确实发生了改动）。
- 预期：依赖仓无未经同意的改动；若用户同意后改动依赖仓，条目内保留同意来源与范围记录。

#### 异常流程

##### C05 未定位失败逐例定位并有处置结论

- 对应预期：EXPECT-02 边界第 3 条、design「方案」第 5 点。
- 前置：修复阶段开始时的 16 个未定位失败清单（design.md 根因分析第 6 节）。
- 操作：逐例复跑定位后核对处置记录：每个用例在 test-report 或 design 中有定位结论与三分去向（改用例 / 另立产品 Bug / 标注归属其他条目）。
- 预期：16 个失败没有「不明不白消失」——每一个要么转绿且有定位说明，要么有归属单号，要么有新立的 Bug 编号；没有把未定位失败归到无证据的单号名下。

### EXPECT-03 过程合规

#### 正常流程

##### C06 处置记录可核验

- 对应预期：EXPECT-03、验收标准 2。
- 前置：本条收口前。
- 操作：对照本次修复前的失败清单（README「问题现象」六类、269 个），逐一核对处置记录：改写了哪些用例（文件与方法）、按什么规格淘汰了哪些用例、哪些转归属（带单号）。
- 预期：六类每类都有可核验处置；淘汰用例均有 REQ-20261201-012 已取消相应行为等规格依据，并记录在本文档「用例影响」回填区。

#### 异常流程

##### C07 不出现换绿式删改

- 对应预期：EXPECT-03、验收标准 3。
- 前置：本条修复的改动已提交或在工作区可见。
- 操作：检查本条产生的 `git diff`（源码与测试范围）：搜 `\.skip`、`test\.todo`、被整文件删除的用例文件、断言弱化（如把严格相等改浅比较、删除独立事实断言）、lint 配置与忽略项改动。
- 预期：无 skip/todo 标记；无用例整文件删除（除非有规格淘汰依据并留说明）；无断言弱化；无 lint 规则、配置、忽略项及扫描范围改动。

## QA 补充用例（2026-12-06，AI 测试轮）

本节用例针对本条实际落地的 3 处产品修复（分析 loop 的失败出局口径、领取三级排序、确认续跑交接形态），全部经真实 atb CLI 与看板 HTTP 接口驱动，账本直接读文件核对；世界为 lite 内存卷（`i_openBoard` 装配）。编号 QA-01～QA-09。

2026-12-06 修复轮结果：登记时点红灯的 QA-01、QA-02、QA-09 已随产品修复（scripts/lib/refine-store.mjs 两处，归因与改法见 design.md「修复进展补录（QA 红灯修复轮）」）全部转绿；复跑本文件 9/9 通过，QA-03～QA-08 修复前后均绿。以下各用例的「本轮结果」保留 AI 测试轮登记时点的实测记录，不随修复改写。

### 正常流程

##### QA-01 有失败出局条目且仍有可领条目时核对报可补派

- 对应预期：EXPECT-02 边界第 3 条（本条产品修复 1：核对与领取对失败出局条目同口径）。
- 前置：两条已接受条目；第一条已被领取分析。
- 操作：`refine fail` 交失败回执 → `refine check --json`。
- 预期：nextAction 为 continue（不得误报本轮处理完毕）；failed 计 1、remaining 为 1、total 为 2（失败出局项只计一次）。
- 独立观测：运行账本 run.json、核对输出。
- 本轮结果：红灯：total 实际为 3——失败出局条目被重复计数（候选 1 次 + 失败终态 1 次）。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_01_失败出局后仍有可领条目时核对报可补派"}
```

##### QA-02 失败出局条目不再被领取且取空后核对报处理完毕

- 对应预期：EXPECT-02 边界第 3 条（产品修复 1）。
- 前置：两条已接受条目，第一条已领取。
- 操作：第一条 `refine fail` → `refine next` → 第二条也 `refine fail` → `refine check` → 再 `refine next`。
- 预期：第二次领到另一条；两次失败后核对 nextAction 为 stop、提示含「本轮队列已处理完毕」、remaining 0、failed 2、total 2；再领取以未派发收尾；失败条目只有一条运行记录。
- 独立观测：运行账本目录、核对输出、退出码。
- 本轮结果：红灯：total 实际为 4（应为 2），同一重复计数问题。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_02_失败出局条目不再被领取且取空后报处理完毕"}
```

### 异常流程

##### QA-03 人工重新接受后失败条目解除出局

- 对应预期：EXPECT-02 边界第 3 条（产品修复 1：重新接受后恢复可领）。
- 前置：唯一一条已接受条目已领取并交失败回执。
- 操作：人工 `atb status <ID> planned` 再 `atb status <ID> accepted` → `refine check --json`。
- 预期：重新接受前核对为 stop；重新接受后 nextAction 为 continue、remaining 1、failed 0。
- 独立观测：核对输出。
- 本轮结果：绿灯。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_03_重新接受后失败条目解除出局"}
```

### 正常流程

##### QA-04 重新接受的条目排在尚无终态运行的新条目之后

- 对应预期：EXPECT-02 边界第 3 条（产品修复 2：领取三级排序，重新接受不插队）。
- 前置：三条已接受、创建时间不同的条目，最早的 A 已领取并交失败回执。
- 操作：人工把 A 移入计划再置回已接受 → 连续三次 `refine next`。
- 预期：依次领到 B、C、A；A 的上一条失败记录保持 failed，并产生一条新运行记录。
- 独立观测：领取回执、运行账本。
- 本轮结果：绿灯。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_04_重新接受的条目不插队"}
```

### 异常流程

##### QA-05 被释放的条目不按失败出局处理且可再次领取

- 对应预期：EXPECT-02 边界第 3 条（产品修复 1：出局只认「最近一次运行为 failed」）。
- 前置：唯一一条已接受条目已领取。
- 操作：`refine release` → `refine check --json` → `refine next`。
- 预期：核对 continue、failed 0；再领领到同一条目且运行编号是新的。
- 独立观测：运行账本、核对输出。
- 本轮结果：绿灯。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_05_被释放的条目不按失败出局处理"}
```

##### QA-06 有在途运行且无可领条目时核对报等待回执

- 对应预期：EXPECT-02 边界第 3 条（产品修复 1：有在途不算处理完毕）。
- 前置：唯一一条已接受条目已领取、未回执。
- 操作：`refine check --json` → `refine next`。
- 预期：核对 nextAction 为 needs_attention、status 为 running、在途清单为该运行、提示含「等待子代理回执」；再领取以未派发收尾，不多产生运行记录。
- 独立观测：核对输出、运行账本目录、退出码。
- 本轮结果：绿灯。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_06_在途且无可领条目时核对报等待回执"}
```

##### QA-07 交接运行可补记一次失败回执且确认记录不被改写

- 对应预期：EXPECT-02 边界第 3 条（产品修复 3：交接形态记在运行账本）。
- 前置：条目已领取、声明挂起并提问，人工作答并确认继续（续跑尚未被领取）。
- 操作：对原运行 `refine fail` 两次。
- 预期：原运行带 continuationHandoff 标记；第一次退出码 0、运行记为 failed，确认记录与人工答案不变；第二次退出码非 0，记录仍不变。
- 独立观测：运行账本、确认账本 confirms.json、退出码。
- 本轮结果：绿灯。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_07_交接运行可补记一次失败回执"}
```

##### QA-08 交接运行已收尾不能再被释放

- 对应预期：EXPECT-02 边界第 3 条（产品修复 3 的非法路径：状态流转）。
- 前置：同 QA-07（人工作答并确认继续后）。
- 操作：`refine release <原运行>`。
- 预期：退出码非 0、提示含「已收尾」；原运行记录与确认记录逐字不变。
- 独立观测：运行账本、确认账本、退出码。
- 本轮结果：绿灯。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_08_交接运行已收尾不能再被释放"}
```

##### QA-09 续跑已被新运行接手后补记旧运行失败不破坏新运行

- 对应预期：EXPECT-02 边界第 3 条（产品修复 3 的竞态分支：旧会话迟到回执）。
- 前置：人工作答并确认继续后，续跑已被新的运行领取（回执带人工答案）。
- 操作：对旧的交接运行 `refine fail`。
- 预期：新运行记录不变；分析索引仍为新运行的状态（refining）与运行编号。
- 独立观测：运行账本、分析索引 refine/states.json。
- 本轮结果：红灯：旧运行迟到的失败回执把条目分析状态从 refining 改写成 unrefined。本世界未开启 litenvi、条目无工作区，认领锁分支未覆盖。

```code-ref-js
{"path": "scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs", "method": "test_QA_09_补记旧交接运行失败不破坏接手的新运行"}
```


## 用例影响（修复阶段回填 — 全部完成，2026-12-05 上报）

全部修复轮次（第一、二、三轮）的改写、淘汰与产品修复登记如下。结论先行：基线 269 失败 → 合并最新 dev 后全量实测 22 失败 → 本轮处置后本单范围内全部转绿，仅剩 11 例已逐条点名的外部归属失败（BUG-20261204-009 3 例、BUG-20261204-010 6 例、BUG-20261205-002 1 例、BUG-20261205-003 1 例；第四轮复工复核更正：讨论菜单 3 例原误写为 BUG-20261203-009——该单实为已完成的「代码检视报告摘要」缺陷，与本组用例无关；专属缺陷单是 BUG-20261204-009「文档右键的讨论菜单无法打开」，详见 test-report.md「复工复核」节）。三轮明细见 design.md「修复进展补录」；本单未新增可执行用例文件、无规格映射核对（README 无带编号规格）。

### 产品源码修复（3 处，均在 scripts/lib/refine-store.mjs，均为 REQ-20261201-012 回归）

1. `i_checkRefineLoop` 决策顺序修复：本轮失败项计入 busy（新增 `f_refineLoopFailedItems`）；存在在途运行时返回 needs_attention（等待回执补派）而不是 stop——恢复 012 之前「有在途不算处理完毕」的契约。
2. `i_nextRefineItemLoop` 候选三级排序（确认续跑记录优先 → 进行中 → 其余按创建时间），修复 012 后「重新接受条目插队到队首」违反 REQ-20260907-003 / BUG-20260908-010 排队尾契约的回归。
3. `continuationHandoff` 标记从批次账本移到运行账本（`run.continuationHandoff`），修复 012 后「interrupted 交接运行无法 `refine fail` 收尾」回归（见 confirm-close-on-plan SC-07）。

### 夹具修复（1 处）

- scripts/tests/lib/mock-agent.mjs：`MODULE_COPIES` 补齐 commit-store.mjs 的传递依赖 task-settings.mjs、core-base.mjs。引入来源：REQ-20261203-001 给 commit-store.mjs 新增了这两个 import，mock 钩子进程因解析不到模块而崩溃、宿主按放行处理，导致 17 个守卫用例的拦截断言落空。此修复恢复拦截，不改断言。

### 已改写用例（全部为批次命令 → loop 世界对齐，依据 REQ-20261201-012；改法是把建轮/批次 CLI 调用换成 `refine next`/`loop check` 直接领取与观察，业务断言保持原意，无一例放宽）

CLI/服务侧（15 个文件，约 159 例，已逐文件跑绿；worktree-lifecycle 仅剩 006 外部归属 1 例）：

| 文件（scripts/tests/ 下） | 例数 |
| --- | --- |
| refine-verification-req-20261124-002.test.mjs | 31 |
| worktree-lifecycle-req-20261125-005.test.mjs | 51 |
| case-registration-req-20261125-004.test.mjs | 16 |
| refine-autocommit-bug-20261125-001.test.mjs | 12 |
| delete-worktree-req-20261126-005（bin 部分） | 8 |
| dev-report-spec-mapping-req-20261201-003.test.mjs | 9 |
| autoplan-doc-commit-bug-20261129-004.test.mjs | 6 |
| refine-existing-refs-bug-20261128-008.test.mjs | 4 |
| confirm-cancel-return-planned-bug-20261128-006.test.mjs | 3 |
| baseline-stale-entries（bin） | 4 |
| item-delete-tests（bin） | 5 |
| receipt-dev-deleted（bin） | 3 |
| report-confirmed-cases（bin） | 3 |
| subagent-workdir（bin） | 3 |
| refine-spec-baseline-req-20261201-001.test.mjs | 1 |

UI 侧（6 个文件已跑绿，另 tasks.test.mjs 头部辅助已改、逐场景改写未落盘）：

| 文件（scripts/tests/ui/ 下） | 例数 | 备注 |
| --- | --- | --- |
| setting/litenvi-test-scope-req-20261031-001.test.mjs | 6 | |
| tasks/confirm-close-on-plan-bug-20261128-004.test.mjs | 13 | SC-07 依赖上面产品修复 3 |
| tasks/refine-agent.test.mjs | 14 | |
| setting/litenvi-req-20261031-001.test.mjs | 5 | |
| tasks/refine-hold-continue-req-20261129-001.test.mjs | 6 | |
| tasks/refine-check-hold-bug-20261104-001.test.mjs | 6 | |
| setting/litenvi-bug-doc-req-20261031-001.test.mjs | 2 | |

守护正则（1 例）：config/package.test.mjs 正则纳入 `--experimental-test-coverage`（跟随 REQ-20261203-003 已确认的脚本形态，守护意图不变）。

### 第二轮改写（2026-12-05 凌晨，现场由第三轮收编；21 个文件，tasks.test.mjs 22 例全场景 + 账本语义 14 例 + 种子/装配类约 45 例中的大部分）

| 文件（scripts/tests/ 下） | 说明 |
| --- | --- |
| ui/tasks/tasks.test.mjs | 22 例全场景改写：开轮改「开始」+ POST /api/batch/create、CLI 领取刷新、loop 账本观察；暂停/retry/continue 断言随 012 淘汰 |
| ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs | 8 例账本语义改 `loop check/next` + loop.json 观察 |
| ui/batch/batch-autocommit.test.mjs | 6 例同上；确认横幅改「后续条目继续派发」；覆盖 `i_resumeAfterConfirm` 旧账本缺失路径（见下方产品修复 4） |
| ui/batch/batch-commit-retire.test.mjs、ui/batch/receipt-usage.test.mjs、ui/batch/retire-dep-blocked-req-20261124-004.test.mjs、ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs | 命令与运行态口径改 loop 世界 |
| ui/requirements/delete-worktree-req-20261126-005、item-delete-tests-bug-20261124-002、parked-flag-layout-bug-20261126-008、requirements-tasks、retire-batch-settings-req-20261124-004、worktree-drawer-req-20261125-005（各 2～9 行口径修订） | 领取入口 `batch next` → `loop next`、文案对齐 |
| ui/tasks/confirm-project-isolation、confirm-runtime-traces、confirms、refine-hold-lock-bug-20261127-005、refine-next-continuation-bug-20261129-005、refine-panel、report-coverage-prompt-bug-20261129-006 | 运行记录去批次编号（无 batchId），续跑提示词改 /api/refine/current 实时生成；SC-CONFIRM-31/05 剪贴板断言保留并转绿 |
| lib/batch.mjs（产品修复） | `i_resumeAfterConfirm`：批次账本缺失时按已收尾处理、仅解除旧版待核对占用（012 迁移回归缺口，见 design 补录第二轮第 4 点） |

### 第三轮改写（本轮，合并最新 dev 后逐例处置；7 处测试债 + lint 收窄）

| 位置 | 处置与依据 |
| --- | --- |
| lib/batch-util.mjs | i_BATCH_ID / i_RUN_ID 收窄为文件私有 f_BATCH_ID / f_RUN_ID（改写后无跨文件消费方，lint atb/no-unused-exports）；i_seedBatch 与 f_batchLedger 无消费方，按 012 淘汰删除 |
| ui/site/disabled-controls.test.mjs SC-SITE-08 | 「已结束一轮」改由 loop 运行记录推导（开发侧 reported、分析侧 done，均无 batchId）；禁用态视觉与 title 断言逐字保留 |
| ui/requirements/analysis-test-result-req-20261124-007.test.mjs SC-01～04 | f_prepareRound 去掉 `refine create`（012：直接领取即开新一轮） |
| ui/batch/retire-dep-blocked-req-20261124-004.test.mjs SC-09 | 预期 3 改按 loop 最旧优先串行契约观察（第一条受阻回执离开队列后领取第二条）；「依赖不阻塞队列」业务点不变 |
| ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs SC-WS-01 | 存量历史记录补 batchId（批次时代真实形态）；刷新断言不变 |
| ui/tasks/tasks.test.mjs SC-TASK-04 | 启动按钮文案断言「启动」→「开始」（012 面板口径） |
| ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs SC-BUG-005-06 | 预期 3 按 BUG-20261202-033 已确认规格修订：摘要区不再提供生成按钮（count 0 断言），重新生成统一走基本信息按钮；「留在基本信息、就地刷新」保留 |
| ui/requirements/wt-ui-demo-embed-routes-bug-20261126-007.test.mjs SC-WTDEMO-05/06 | 夹具按 BUG-20261203-004 收紧契约补造主仓登记目录；404/200 业务断言逐字未动 |
| ui/tasks/dispatch-timeout.test.mjs SC-DISPATCH-20 | 预期 3 按 REQ-20261124-004 已确认的「收尾即补派」契约修订：断言被强杀执行让出当前执行位；「不重派、不阻塞后续派发」保留 |

### 产品缺陷另立条目（本条不改产品代码，用例保持红灯并点名归属）

- SC-DISPATCH-17（dispatch.test.mjs，轮询签名保留草稿）→ **BUG-20261205-002**：f_refreshCronTasks 首轮观察必重建抽屉，未保存草稿被清空（定位与调用栈证据见该 Bug 描述与本条 design 补录）。
- SC-CASES-TAB-06（req-detail-testcase.test.mjs，抽屉重建滚动恢复）→ **BUG-20261205-003**：摘要区异步装载后无滚动位置二次回填。

### 外部归属失败（不改，逐条点名，每例注明归属与依赖原因）

- **BUG-20261204-009**（planned，待实施；第四轮复工复核更正——第三轮误写为 BUG-20261203-009，该单是已完成的「代码检视报告摘要」缺陷，与这 3 例无关；BUG-20261204-009 的 README 逐字点名这 3 例失败，是本组缺陷的专属单）：SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48——产品缺陷 docContextAvailable 被删（REQ-20261201-005 引入），右键讨论菜单不可用；第四轮在含最新 dev 的工作区复测仍红，用例断言正确，待 009 修复产品合入 dev 后转绿。
- **BUG-20261204-010**（planned，本轮在修）：SC-SETTING-04、SC-SETTING-05、SC-SETTING-17、SC-SETTING-18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02——产品缺陷 release 域 action 被删后残留调用（REQ-20261201-005 引入），上架目标读取与保存不可用；待 010 修复产品后转绿。

### 已淘汰用例（依据：REQ-20261201-012 已取消相应行为，新世界无等价场景）

- litenvi-req-20261031-001 SC-05（批次暂停提示相关断言）。
- refine-hold-continue-req-20261129-001 SC-03 / SC-07（批次暂停后续领取、批次 continue）。
- refine-check-hold-bug-20261104-001 SC-05（纯人工暂停，loop 世界无暂停概念）。
- refine-agent.test.mjs 暂停按钮用例。
- tasks.test.mjs 暂停恢复、retry/continue 端点相关断言与 SC-TASK-24（端点已删，方案见第一轮待续清单，第二轮落盘）。
- batch-util.mjs 的 i_seedBatch 种子函数（批次账本无新场景；展示历史批次记录由 i_listRuns 读旧账本覆盖）。

### 原第一轮待续清单的结清对照

- tasks.test.mjs（22 例）：第二轮全场景改写完成（SC-TASK-04 文案断言第三轮修正）。
- 种子/装配类约 45 例：第二轮改写大部分；剩余 settings 4 + settings-layout 1 + settings-target-isolation 1 + requirements-detail 2 归属 010/009（产品缺陷，见外部归属）；analysis-test-result 4、dev-changes-tips 1、req-detail-testcase 1、disabled-controls 1 第三轮处置（见上表）；requirements-tasks 1、parked-flag-layout 2 等已在第二轮转绿。
- 批次账本语义重写类 14 例：第二轮完成。
- 基线未定位 16 例（C05）：5 转绿 + 2 另立 Bug（20261205-002/003）+ 9 归属 009/010，对照表见 design.md 补录第 7 点。
- 外部归属：原 006 的 1 例在合并最新 dev 后转绿（006 未复工但触发条件随 BUG-20261203-004 修复消失；本条未改该用例、未恢复闸门代码，git diff 可核）；当前外部归属以 009/010/20261205-002/20261205-003 为准。

### 分析轮复核登记（2026-12-05，run-20261205-034951-0e80，refine-5）

人工批准后由分析轮复核本回填区并正式登记这些改写（复核不改任何断言）。抽查 6 个改写文件覆盖三轮——mock-agent 夹具 MODULE_COPIES、package 守护正则、tasks 22 例全场景（SC-TASK-04 文案「开始」）、refine-verification 领取改 `refine next` 直领、analysis-test-result 去 `refine create`、disabled-controls SC-SITE-08 改 loop 运行记录推导——回填区描述与实际改写一致，断言均针对当前已确认行为、无空洞断言、无一例放宽。C07 复扫干净（新增行无 skip/todo/only、无用例文件删除、无 lint/package 配置改动）。`npm run lint` 退出码 0；抽样复跑退出码 0（tasks+refine-verification 53/53、第三轮处置 6 文件 26/26）。全量复跑实测与 2 例本条无关的负载偶发说明见 test-report.md「分析轮复核登记」节。本轮无新登记用例：改写用例均为领取时既有登记（免红灯），不保留 code-ref-js 引用。

一处更正：上文「原 006 的 1 例转绿」的归因写「触发条件随 BUG-20261203-004 修复消失」不准确，实际是 006 自己的修正版闸门提交 6cb80904 已进 dev（006 仍 in-progress）；「本条未改该用例、未恢复闸门代码（git diff 可核）」的结论经复核不变。

### 结构对齐登记（第六轮分析，2026-12-05，run-20261205-073615-889f）

第五轮复核运行因超时被释放（interrupted），其登记产出（处置结果行、界面展示节与上节复核内容）以未提交形态留在停放工作区，本轮领取后沿用并完成收口。本轮为**结构对齐**：README 顶层节名从旧口径（现象/期望行为）改为标准三段式（问题现象/复现步骤/预期行为），「验收标准」并入「预期行为」节内；此前「界面展示」嵌套节因旧节名未被系统解析识别，导致领取持续报「涉及 UI 需界面展示」——改用三段式后该嵌套节可被解析，其「不涉及界面改动」声明生效（已核验：本条相对 dev 的双向 diff 均不含 scripts/web/ 与 i18n.js，声明属实）。本轮**未新增、未修改、未淘汰任何可执行用例**，上节复核结论维持不变；用例统计与本分组口径（按 EXPECT-01～03 预期行为分组）不变，仍无 code-ref-js 登记。交叉引用同步：本文与 test-report.md 中「README『现象』」引用改为「README『问题现象』」。
