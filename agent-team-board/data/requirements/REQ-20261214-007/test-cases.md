# 测试用例 — REQ-20261214-007 全量测试增加失败用例重跑机制（发版 main 全量测试与开发合回后全量测试），参考定时任务

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本单新登记 8 条红灯用例（发版侧 5 条、开发侧 3 条），当前全部为有效断言红灯。实测红灯形态（2026-12-14，工作区实跑）：

- 发版侧（`node --test scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs`，5 例 8.3 秒全部失败，无等待悬挂、无环境错误形态）：SC-01 失败于「重跑转通过后应置为已发布」（当前首轮失败即终止发布）；SC-02 / SC-03 失败于「重跑应恰好两轮（实际 0）」；SC-04 失败于「首轮失败后应发起失败用例重跑（实际 0）」；SC-05 失败于「总预算耗尽应按超时口径收尾」（当前页面为失败口径、无重跑超时）。失败诊断均为 ERR_ASSERTION / expect 断言失败并点名实际值。
- 开发侧（`node --test scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`，3 例 0.43 秒全部失败）：SC-06 失败于「失败用例重跑应恰好发起一次（实际 0）」；SC-07 失败于「重跑应恰好两轮（实际 0）」；SC-08 失败于「首轮失败后应发起失败用例重跑（等待 5000 个事件循环轮次后实际 0）」。失败诊断均为 ERR_ASSERTION。

| 规格维度 | 用例 | 文件与方法 | 说明 |
| ---- | ---- | ---- | ---- |
| SPEC-01 只重跑失败用例 | SC-01（主）/ SC-06 | ui 文件 `testRerunPassPublishesWithTrace`；bin 文件 `testDevRerunPassLeavesPassedTrace` | 首轮 npm test 恰一次；重跑恰一次，参数 `--test-name-pattern ^用例名$` + 失败文件；发版侧重跑 cwd＝首轮隔离工作树、开发侧＝项目根 |
| SPEC-02 最多两轮 | SC-01（转通过后无第二轮）/ SC-02 / SC-03 / SC-06 / SC-07 | 见具体用例节 | 转通过移出失败集（恰 1 次）；仍失败 / 未取得结果止于两轮（恰 2 次） |
| SPEC-03 重跑通过才算通过 | SC-09（挂靠 SC-01 / SC-06） | ui `testRerunPassPublishesWithTrace`（主映射） | 发版侧置为已发布（后续动作照常）；开发侧 fulltest 留痕 passed |
| SPEC-04 仍有失败才算失败 | SC-02 / SC-07 | ui `testRerunStillFailsAfterTwoRounds`；bin `testDevRerunStillFailsAfterTwoRounds` | 发版失败＋自动 Bug（名单为仍失败用例）；开发侧留痕 failed |
| SPEC-05 未取得结果按仍失败 | SC-03 | ui `testRerunMissingResultsKeepsFirstFailure` | 重跑输出无该用例结果 → 仍失败、保留首轮错误、注记「第 1 轮重跑未取得结果」 |
| SPEC-06 重跑留痕可见 | SC-10（挂靠 SC-01 / SC-02 / SC-06 / SC-07） | ui `testRerunPassPublishesWithTrace`（主映射） | 页面 / loop check 可见用例名、轮次、首轮错误（通过）或仍失败轮次 |
| SPEC-07 进度可见 | SC-04 / SC-08 | ui `testRerunProgressVisibleAndVoidsOnMainMove`；bin `testDevRerunProgressVisibleInLoopCheck` | 发版页面「正在重跑 · 第 1 轮 · 文件 1/1」；loop check 的 fulltest.rerun 进度对象 |
| SPEC-08 发版侧重跑位置与作废规则 | SC-11（挂靠 SC-01 位置 / SC-04 作废） | ui `testRerunProgressVisibleAndVoidsOnMainMove`（主映射） | 重跑 cwd＝首轮隔离工作树；重跑窗口内 main 变更 → 作废、不提 Bug |
| SPEC-09 总耗时与超时上限 | SC-05 | ui `testBudgetExhaustedDuringRerunTimesOut` | mainTestTimeoutMs=3000、重跑挂住 → 超时口径收尾＋超时 Bug；已发起的重跑可观测 |
| SPEC-10 首轮超时或作废不进入重跑 | 豁免专用用例 | — | 见具体用例节豁免说明 |
| SPEC-11 进程组终止与中断恢复 | SC-12（挂靠 SC-05 detached 断言） | ui `testBudgetExhaustedDuringRerunTimesOut` | SC-05 断言重跑 spawn `detached === true`；服务重启恢复场景豁免（见具体用例节说明） |

全部 8 条均为真实行为用例，无占位、无未覆盖计通过的条目。护栏不登记：首轮通过 / 跳过时零重跑（由既有 main-full-test 用例族的命令顺序断言锁定，实现不得增加额外步骤）、定时任务侧重跑行为不变（本单不改 cron-tasks.mjs，既有 cron 用例族护栏）。

执行命令（单文件）：

- 发版侧：`node --test scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs`
- 开发侧：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`

文件分区与入口（atb/no-undeclared-entry-in-test）：

- 发版侧在 UI 分区（`scripts/tests/ui/build/`），经 lite-build-util `i_openBuild` 真实启动 `atb serve` 并导航到版本发布步，从页面「发布」→「确认发布」触发真实发布流程；首轮 `npm test` 与重跑 `node --test` 分别在 npm / node 命令边界打桩（与定时任务重跑用例族同款装配），命令账本（参数 / cwd / detached / 次数）作独立观测面。
- 开发侧在 bin 分区（`scripts/tests/bin/tasks/`），atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 全量测试留痕；`loop check` 经人工终端边界核对（SC-08 在重跑挂住期间并发核对，检验进度先落账再执行的口径）。

### 既有用例影响（修订登记）

排查范围：全部断言 main 全量测试 / 合回后全量测试行为的既有用例——`ui/build/main-full-test-req-20261201-009.test.mjs`（13 例）、`ui/build/publish-failure-names-bug-20261203-010.test.mjs`、`ui/build/main-test-bug-return-req-20261207-001.test.mjs`、`ui/build/main-test-precheck-req-20261214-005.test.mjs`、`bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs`（7 例）、`bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs`、cron 重跑用例族（`ui/tasks/cron-rerun-*.test.mjs` 等）。逐项核对结论：**零修订**。依据：

- 通过 / 跳过 / 超时 / 作废形态无重跑介入：首轮通过或跳过时不发生任何重跑（SPEC-01），首轮自身超时或作废不进入重跑（SPEC-10）——这些用例的命令账本、顺序断言与最终状态断言全部不变（main-full-test 的 SC-01 命令顺序 `[建树,安装,测试,清理]`、SC-05 作废、SC-08 / SC-11 / SC-12 超时口径）。
- 失败形态的重跑兜底不改变终态：main-full-test 的失败用例族（SC-02 / SC-03 / SC-12 / SC-13）与 publish-failure-names、main-test-bug-return 的测试世界只有 npm 替身、没有 node 重跑替身——实现后重跑环节取不到该用例的结果，按 SPEC-05「未取得结果按仍失败」收尾，最终仍是失败 + 提 Bug + 失败详情展示（保留首轮错误信息），与既有断言逐条吻合；这些用例读取 `run.mainTest` 只取既有字段（bugIds、failures 名单），不是整对象 deepEqual，新增 rerun 字段不命中其断言。
- dev-loop-fulltest 的 SC-04 / SC-06 失败形态：其 TAP 只有 `not ok` 行、没有 location / at 文件位置——实现后无法按文件发起重跑（或发起后取不到结果），同样按仍失败留痕 failed，被拒断言（手填通过不放行）与归档口径不变；SC-01 / SC-03 / SC-05 通过与启动失败形态无重跑，SC-07 并发度护栏不触及全量测试内部。
- cron 用例族不受影响：本单不修改 cron-tasks.mjs，定时任务侧重跑行为与其用例保持原样。

## 场景登记

| 编号 | 场景 | 去向 |
| ---- | ---- | ---- |
| SCEN-01 | 首轮 1 例失败，重跑转通过 → 发布成功、逐用例留痕 | （对应：SPEC-01 SPEC-02 SPEC-03 SPEC-06 SPEC-08 SC-01） |
| SCEN-02 | 重跑两轮仍失败 → 失败口径提 Bug、最新错误留痕 | （对应：SPEC-02 SPEC-04 SPEC-06 SC-02） |
| SCEN-03 | 重跑取不到该用例结果 → 按仍失败、保留首轮错误、注记诊断 | （对应：SPEC-05 SC-03） |
| SCEN-04 | 重跑进行中进度可见；重跑期间 main 变更 → 作废不提 Bug | （对应：SPEC-07 SPEC-08 SC-04） |
| SCEN-05 | 总预算在重跑期间耗尽 → 超时口径收尾；重跑独立进程组启动 | （对应：SPEC-09 SC-05；SPEC-11 挂靠 detached 断言） |
| SCEN-06 | 开发侧重跑转通过 → fulltest 留痕 passed 与 rerun 子对象 | （对应：SPEC-01 SPEC-02 SPEC-03 SPEC-06 SC-06） |
| SCEN-07 | 开发侧重跑两轮仍失败 → failed 留痕与轮次、notice 写明 | （对应：SPEC-02 SPEC-04 SPEC-06 SC-07） |
| SCEN-08 | 开发侧重跑进行中 loop check 带轮次 / 文件进度 | （对应：SPEC-07 SC-08） |
| SCEN-09 | 首轮自身超时或作废时不发生重跑 | （处置：SPEC-10 豁免——既有用例族护栏，见具体用例节） |
| SCEN-10 | 服务重启恢复时重跑阶段按中断处理、清理隔离目录 | （处置：SPEC-11 豁免——机制面由 SC-05 detached 断言锁定） |
| SCEN-11 | 定时任务侧重跑保持原样 | （处置：范围外——本单不改 cron-tasks.mjs，既有 cron 用例族护栏） |
| SCEN-12 | 首轮通过 / 跳过时零重跑 | （处置：护栏——既有 main-full-test 用例族命令顺序断言锁定，不登记） |

## 具体用例

### SPEC-01 只重跑失败用例

**SPEC-01 只重跑失败用例**：前置条件：首轮全量测试（`npm test`）正常结束且按现有 TAP 解析（i_parseTapFailures）得到失败用例清单。操作：把失败用例按所属测试文件分组，逐文件执行 `node --test --test-name-pattern <整组正则> <文件>` 重跑（参数以数组传递、不经 shell 拼接；正则为逐用例 `^用例名$` 转义后以 `|` 连接，与定时任务同口径）。预期结果：只重跑失败用例、不重跑全量（全量 `npm test` 在本轮只执行一次）；重跑命令的工作目录——发版侧为首轮的 main 隔离工作树，开发侧为项目根。首轮通过或跳过时不发生任何重跑。

#### 正常流程

##### SC-01 重跑转通过后发布成功且重跑留痕可见（发版侧）

- 对应规格：SPEC-01（主断言）＋ SPEC-02（转通过后无第二轮）＋ SPEC-03（发布成功）＋ SPEC-06（留痕）＋ SPEC-08（重跑位置）。前置数据：main 提交真实形状清单（scripts.test 已配置）与九份发布文档，dev 指向同一提交。
- 真实入口操作：发布步点「发布」→「确认发布」；首轮 npm test 替身返回 1 条 not ok（带文件位置），重跑 node --test 替身返回该用例通过。
- 明确预期与独立观测：置为已发布（红灯点：当前首轮失败即终止）；命令账本独立核对——npm test 恰 1 次、重跑恰 1 次、参数含 `--test-name-pattern` 与 `^SC-R01 负载敏感用例$` 与失败文件、重跑 cwd＝隔离工作树；顺序为建树→安装→首轮→重跑→清理；通过行含「重跑 1 轮后 1 个用例转通过」、用例名、「第 1 轮转通过」与首轮错误信息；不提 Bug。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunPassPublishesWithTrace`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunPassPublishesWithTrace"
}
```

##### SC-06 重跑转通过后 fulltest 按通过留痕且带重跑留痕（开发侧）

- 对应规格：SPEC-01 ＋ SPEC-02 ＋ SPEC-03 ＋ SPEC-06。前置数据：内存 Git 世界 1 条已计划条目经完整上报成为待合回。
- 真实入口操作：`atb loop mergeback`（首轮 npm test 替身返回 1 条失败 TAP，重跑替身返回该用例通过）→ `atb loop check --json`。
- 明确预期与独立观测：fulltest 状态 passed 且 rerun 子对象为 `{ rounds: 1, passedOnRerun: [{ name, round: 1 }], notes: [] }`（红灯点：当前留痕 failed、无 rerun 子对象）；npm test 恰 1 次且在项目根；重跑恰 1 次、参数为精确正则与失败文件、cwd＝项目根；notice 含「重跑 1 轮后 1 个用例转通过」。
- 实际文件/方法：scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs `testDevRerunPassLeavesPassedTrace`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs",
  "method": "testDevRerunPassLeavesPassedTrace"
}
```

### SPEC-02 最多两轮

**SPEC-02 最多两轮**：某一轮重跑里转通过的用例移出失败集、不再进入下一轮；一轮里把当前失败集的全部文件组处理完才算一轮，最多 2 轮；两轮后仍有失败的才算最终失败。已无失败用例时不再发起重跑（重跑子进程次数恰好与轮次、剩余失败文件数对应）。

转通过口径由 SC-01（恰 1 次）锁定，仍失败与未取得结果口径由 SC-02 / SC-03 / SC-07（恰 2 次）锁定。

#### 正常流程

（转通过止于一轮：挂靠 SC-01 的重跑次数断言，见 SPEC-01 节。）

#### 异常流程

##### SC-02 重跑两轮仍失败按失败口径提 Bug 并更新为最新错误（发版侧）

- 对应规格：SPEC-02 ＋ SPEC-04 ＋ SPEC-06。前置数据：同 SC-01 夹具；重跑替身按调用序号返回两轮各自带新错误信息的同名 not ok。
- 真实入口操作：点「发布」→「确认发布」，等待流程落定。
- 明确预期与独立观测：失败收尾（版本未发布、已提 BUG-）；npm test 恰 1 次、重跑恰 2 次（红灯点：当前实现重跑为 0 次）；失败行注记「重跑 2 轮后仍失败 1 个用例」、详情为第 2 轮最新错误；Bug 标题为仍失败用例数口径、正文含用例名；工作树清理。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunStillFailsAfterTwoRounds`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunStillFailsAfterTwoRounds"
}
```

（SC-03 的两轮断言同口径：重跑两轮都取不到结果时同样止于两轮，见 SPEC-05 节；SC-07 为开发侧同构断言，见 SPEC-04 节。）

### SPEC-03 重跑通过才算通过

**SPEC-03 重跑通过才算通过**：两轮内全部首轮失败用例转通过，本次全量测试按通过处理——发版侧照常继续后续发布动作（写回版本号、打包、推送 main 与 dev、发布确认），页面上该步按通过收尾；开发侧 fulltestRun 按真实通过留痕（状态 passed），归档口径与首轮通过一致。

#### 正常流程

##### SC-09 重跑通过才算通过的通过收尾断言（挂靠 SC-01 / SC-06）

- 对应规格：SPEC-03。通过收尾断言（发版侧置为已发布、版本落盘 confirmedAt、不提 Bug；开发侧 fulltest passed）随 SC-01 与 SC-06 逐例断言，SC-01 为主映射（本条不设独立测试，避免同一操作序列重复跑两遍）。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunPassPublishesWithTrace`（SC-06 内含同款开发侧断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunPassPublishesWithTrace"
}
```

### SPEC-04 仍有失败才算失败

**SPEC-04 仍有失败才算失败**：两轮后仍有失败用例，按现有失败口径处理——发版侧：发布停止、自动登记 Bug（仍失败用例的名单与**最新一次**错误信息；同版本未完成的此类 Bug 只追加记录，现有去重口径不变）；开发侧：fulltestRun 留痕 failed，调度员按真实结果留痕归档。

#### 异常流程

##### SC-07 重跑两轮仍失败按失败留痕并写明轮次（开发侧）

- 对应规格：SPEC-02 ＋ SPEC-04 ＋ SPEC-06。前置数据：同 SC-06 夹具；重跑替身按调用序号返回两轮各自带新错误信息的同名 not ok。
- 真实入口操作：`atb loop mergeback` → `atb loop check --json`。
- 明确预期与独立观测：fulltest 状态 failed、rerun 为 `{ rounds: 2, passedOnRerun: [] }`（红灯点：当前无 rerun 子对象）；npm test 恰 1 次、重跑恰 2 次；notice 含「重跑 2 轮后仍失败 1 个用例」。
- 实际文件/方法：scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs `testDevRerunStillFailsAfterTwoRounds`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs",
  "method": "testDevRerunStillFailsAfterTwoRounds"
}
```

（发版侧失败口径由 SC-02 覆盖，见 SPEC-02 节。）

### SPEC-05 未取得结果按仍失败

**SPEC-05 未取得结果按仍失败**：重跑子进程启动失败、进程级错误、被终止（超时）或输出里取不到该用例的 ok / not ok 结果时，相关用例按仍失败处理并**保留首轮错误信息**，同时生成重跑注记写明「第 N 轮重跑未取得结果」与现场诊断（重跑组数、启动失败数、非零退出数、空输出数、首组输出摘要——与定时任务 f_rerunDiagnose 同口径）；注记随该次全量测试结果留痕可见。

#### 异常流程

##### SC-03 重跑未取得结果按仍失败并保留首轮错误（发版侧）

- 对应规格：SPEC-05（两轮上限同 SPEC-02 挂靠）。前置数据：同 SC-01 夹具；重跑替身返回退出码 0 但零用例的输出（无该用例的 ok / not ok 行）。
- 真实入口操作：点「发布」→「确认发布」，等待流程落定。
- 明确预期与独立观测：重跑恰 2 次（红灯点：当前为 0 次）；失败收尾 + 已提 BUG-；结果含「重跑未取得结果」注记且写明第 1 轮；页面与 Bug 正文都保留首轮错误信息；工作树清理。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunMissingResultsKeepsFirstFailure`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunMissingResultsKeepsFirstFailure"
}
```

### SPEC-06 重跑留痕可见

**SPEC-06 重跑留痕可见**：重跑转通过的用例逐条留痕——用例名、所属文件、首轮错误信息、第几轮转通过——并记录重跑总轮数。发版侧落在发布运行记录的 main 全量测试结果行（页面可见）；开发侧落在 loop 状态的 fulltestRun，经 `atb loop check`（含 `--json`）可查。转通过的用例不得被当作首轮就通过。

#### 正常流程

##### SC-10 重跑留痕可见断言（挂靠 SC-01 / SC-02 / SC-06 / SC-07）

- 对应规格：SPEC-06。留痕断言随四例逐例断言——SC-01 断言通过留痕四要素（重跑轮次、用例名、「第 1 轮转通过」、首轮错误信息，主映射），SC-02 / SC-07 断言仍失败轮次与最新错误留痕，SC-06 断言 rerun 子对象（rounds / passedOnRerun / notes）；本条不设独立测试。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunPassPublishesWithTrace`（其余三例内含同款留痕断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunPassPublishesWithTrace"
}
```

### SPEC-07 进度可见

**SPEC-07 进度可见**：重跑开始、当前第几轮、处理到第几个文件（文件序号/文件总数）即时落账——发版侧写进发布运行记录（页面 main 全量测试行显示「正在重跑 · 第 N 轮 · 文件 i/总数」），开发侧写进 loop 状态（`atb loop check` 的 fulltest 字段在重跑进行中带重跑进度）。

落账先于该文件的重跑执行（先落账再执行，SC-08 挂住期间核对可读到进度）。

#### 正常流程

##### SC-04 重跑进度页面可见且重跑期间 main 变更作废发布（发版侧，进度为主断言）

- 对应规格：SPEC-07（主断言）＋ SPEC-08（作废窗口）。前置数据：同 SC-01 夹具；重跑替身挂起等外部放行。
- 真实入口操作：点「发布」→「确认发布」；等重跑发起；读发布页进度文案；main 追加提交后放行重跑（转通过）。
- 明确预期与独立观测：重跑挂住期间页面出现「正在重跑 · 第 1 轮 · 文件 1/1」（红灯点：当前不发生重跑，页面无该文案）；放行后发布作废（不是通过也不是普通失败）——版本未发布、提示重新点发布、不提 Bug；首轮与重跑各恰 1 次；工作树清理。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunProgressVisibleAndVoidsOnMainMove`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunProgressVisibleAndVoidsOnMainMove"
}
```

##### SC-08 重跑进行中 loop check 带轮次与文件进度（开发侧）

- 对应规格：SPEC-07。前置数据：同 SC-06 夹具；重跑替身挂起等外部放行。
- 真实入口操作：`atb loop mergeback`（不等待）→ 重跑发起并挂住后，经人工终端 `atb loop check --json` 并发核对 → 放行重跑 → 等待 mergeback 结束。
- 明确预期与独立观测：挂住期间 fulltest 状态 running 且 rerun 进度为 `{ round: 1, fileIndex: 1, fileCount: 1 }`（红灯点：当前无重跑、无进度对象；进度先落账再执行，看到重跑发起即可读到）；放行后 fulltest passed、rerun rounds＝1；重跑 cwd＝项目根。
- 实际文件/方法：scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs `testDevRerunProgressVisibleInLoopCheck`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs",
  "method": "testDevRerunProgressVisibleInLoopCheck"
}
```

### SPEC-08 发版侧重跑位置与作废规则

**SPEC-08 发版侧重跑位置与作废规则**：重跑必须在首轮那份 main 隔离工作树（`.atb-main-test/<项目>/<运行编号>`）里执行，不能用项目目录的当前工作区；隔离工作树的生命周期延伸到重跑结束，全部结束后照常清理。main 变化作废规则与首轮一致并覆盖重跑窗口：首轮结束按现有规则复核一次（main 已变则作废、不进入重跑），重跑全部结束后再复核一次——重跑期间 main 有新提交同样作废本次发布、不提 Bug、隔离工作树清理。

#### 正常流程

##### SC-11 重跑位置与作废窗口断言（挂靠 SC-01 位置断言 / SC-04 作废断言）

- 对应规格：SPEC-08。位置断言（重跑 cwd＝worktree add 的目标目录、清理顺序最后一步）随 SC-01 断言；作废窗口断言（重跑挂住期间 main 追加提交、放行后发布作废而非通过、不提 Bug、工作树清理）随 SC-04 断言，SC-04 为主映射（本条不设独立测试，位置与作废已在两例中分别覆盖完整操作序列）。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testRerunProgressVisibleAndVoidsOnMainMove`（SC-01 内含同款位置断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testRerunProgressVisibleAndVoidsOnMainMove"
}
```

### SPEC-09 重跑时间计入总耗时与超时上限

**SPEC-09 重跑时间计入总耗时与超时上限**：首轮加全部重跑的总耗时计入该次全量测试的耗时（发版侧 mainTest.durationMs；开发侧 fulltestRun 耗时）；总时限沿用现有配置（发版侧 mainTestTimeoutMs，缺省 30 分钟；开发侧 30 分钟同口径）：重跑只能使用剩余预算，预算耗尽时终止正在进行的重跑子进程（按进程组整组终止），相关用例按 SPEC-05 未取得结果处理；已取得的重跑结果（含已转通过留痕）照常生效。

#### 异常流程

##### SC-05 总预算在重跑期间耗尽按超时收尾且重跑整组终止（发版侧）

- 对应规格：SPEC-09 ＋ SPEC-11（detached 机制面挂靠）。前置数据：发布配置 mainTestTimeoutMs=3000；首轮快速失败，重跑替身挂住不返回。
- 真实入口操作：点「发布」→「确认发布」，等待流程落定（预算 3 秒内在重跑挂住期间到点）。
- 明确预期与独立观测：页面显示「测试超时未完成」与已提 BUG-（红灯点：当前首轮失败即按失败收尾、无重跑超时）；重跑 spawn 账本可见且 `options.detached === true`（独立进程组，终止按组投递不留孤儿）；Bug 标题为「发布前 main 全量测试失败（v1.2.3，测试超时）」；版本未发布；工作树清理。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testBudgetExhaustedDuringRerunTimesOut`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testBudgetExhaustedDuringRerunTimesOut"
}
```

（说明：单文件重跑 10 分钟时限沿用定时任务常量口径，与本例的总预算超时同一终止机制——机制面已由本例锁定，10 分钟常量值不在用例内单独计时验证。）

### SPEC-10 首轮超时或作废不进入重跑

**SPEC-10 首轮超时或作废不进入重跑**：首轮全量测试自身超时（现有 timeout 口径）或因 main 变化作废（现有 voided 口径）时，不发生任何重跑，按现有口径收尾（发版侧：运行失败/作废、自动提 Bug 或作废提示；开发侧：按真实结果留痕）。

豁免专用用例：本条是「重跑入口只在首轮 failed 后触发」的负面护栏——当前实现与实现后的正确行为都是零重跑，无法构造断言红灯（红灯必须针对本单新行为，本条为既有行为保持）；首轮超时与作废的既有收尾口径由 REQ-20261201-009 既有用例族锁定（scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs 的 SC-05 作废、SC-08 / SC-11 / SC-12 超时），护栏不登记。实现评审核对点：重跑入口判定为「首轮正常结束且失败清单非空」，timeout / voided 分支先行返回。下方引用是本条与重跑入口链的边界挂靠证据（SC-05 里首轮 npm test 恰好一次、失败清单非空之后才发起重跑——首轮未产出失败清单时不发生重跑），不是对本条行为的替代验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testBudgetExhaustedDuringRerunTimesOut"
}
```

### SPEC-11 重跑子进程可整组终止、中断恢复覆盖重跑阶段

**SPEC-11 重跑子进程可整组终止、中断恢复覆盖重跑阶段**：重跑子进程以独立进程组启动（detached，与定时任务、确认测试执行器同构），超时、预算耗尽等终止路径按组投递、不留孤儿进程。发布执行期间界面不可中断（既有口径不变）；服务重启恢复时重跑阶段与首轮测试阶段同样处理——运行记为中断、隔离工作树清理，用户重新发布。

#### 异常流程

##### SC-12 重跑子进程独立进程组断言（挂靠 SC-05 detached 断言）

- 对应规格：SPEC-11。独立进程组机制面断言（重跑 spawn `options.detached === true`）随 SC-05 断言（预算耗尽的终止即按组投递的同一实现路径）；本条不设独立测试。服务重启恢复场景豁免专用用例：恢复路径复用 i_recover 既有中断口径（phase 扩展到重跑阶段属同分支延伸），仓库对该恢复路径无既有自动化用例先例、构造服务重启场景需另起服务生命周期装配，成本与收益不匹配；实现评审核对点：i_recover 的 mainTest 中断分支覆盖重跑进行中形态，重跑终止与 SC-05 的整组终止共用同一实现。本条不因豁免降低实现要求。
- 实际文件/方法：scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs `testBudgetExhaustedDuringRerunTimesOut`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs",
  "method": "testBudgetExhaustedDuringRerunTimesOut"
}
```
