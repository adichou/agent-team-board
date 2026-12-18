# 用例 — BUG-20261218-012 合回后全量测试在 pretest lint 阶段失败时被记为通过

## 用例统计

- 总数：2 条登记红灯用例（本轮新增，EXPECT-02），另引用 4 个既有护栏文件作回归面（不随本单登记，分析轮实跑 16 条全绿）。
- 按预期行为分布：
  - EXPECT-01（非 0 退出不得记为通过）：0 条新用例——豁免，见「### EXPECT-01」节（BUG-20261217-013 已落地并有登记护栏，本单作基线复跑）。
  - EXPECT-02（「测试未执行」轮次可一眼区分）：SC-01、SC-02，2 条。
  - EXPECT-03（notice 与真实结果一致，不出现「真实通过」）：0 条新用例——豁免，见「### EXPECT-03」节；SC-02 的基线断言一并覆盖。
  - EXPECT-04（申报一致性归档校验对这一支生效）：0 条新用例——SC-02 的基线断言覆盖，见「### EXPECT-04」节。
- 文件与方法：
  - `scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · `testNoTestOutputTraceSaysTestsNotRun`（SC-01）
  - `scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · `testNoticeSaysTestsNotRunAndArchiveGateHolds`（SC-02）
- 当前红绿结果（2026-12-18，分析轮在条目工作区实跑，litenvi-node 1.2.0 / atb-eslint-plugin 1.2.0，工作区经 `npm ci` 装配）：
  - `npx eslint --max-warnings 0 scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` → 0 错误 0 警告。
  - `node --test scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` → 2 条均为真实断言红灯：SC-01 红在「留痕 reason 只有『npm test 退出码 1』，没有『测试未执行』」、SC-02 红在「notice 写『真实失败』但没有『测试未执行』」——正是本单 EXPECT-02 要补的行为；两条用例的基线断言（status=failed、reason 含退出码 1、日志原文保留、npm test 恰好一次且在项目根、notice 写真实失败且无真实通过、pass 申报被拒、fail 申报归档、loop 回空闲）当前全过。
  - 回归护栏现状：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs` → 16 条全绿（判定、notice 前缀、申报门槛、重跑与补测的既有口径）。
- 用例影响说明（被改动入口的反查清单）：本单改动点为 `scripts/lib/batch.mjs` 三个协作函数——`f_runRoundFullTest`（npm 分支「非 0 退出且输出无任何 TAP 用例行」时加「测试未执行」标记、reason 追加说明，保留「命令 退出码 N」前缀）、`f_fulltestNotice`（带标记时「真实失败」后附说明，不带标记的 notice 一字不变）、`f_writeFullTestLog`（日志头追加 ATB 注记，原样输出保留）。status 取值、归档门槛、重跑 / 补测语义、Swift 通路、退出码 0 路径都不变。反查全部调用该通路的既有测试文件（检索 `loop mergeback` / `loop fulltest` / fulltest 留痕相关用例），逐个核对：

| 测试文件 | 受影响用例 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| `scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` | SC-01、SC-02 | 不受影响 | SC-01 断言 status=failed、reason 含「退出码 1」、日志含 `✖ 1 problem`——本单保留 reason 既有前缀、日志原样输出，只追加内容；SC-02 断言 notice 含「真实失败」不含「真实通过」、fail 申报归档——本单只追加说明，两断言仍成立。分析轮实跑 2/2 绿 |
| `scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` | SC-01～SC-07 | 不受影响 | 退出码 0（通过分支不动）、start-failed（启动失败通路不动）、带 not ok 的 TAP 失败形状（有用例行，不加「测试未执行」标记，notice 不变）——无用例命中新标记条件 |
| `scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` | SC-01～SC-08 | 不受影响 | 全部以带 TAP 输出（含用例行）的重跑形状为输入，不命中「无任何用例行」条件；重跑转通过按通过留痕的口径不动 |
| `scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs` | SC-01～SC-03 | 不受影响 | 补测与归档门槛路径：失败形状为 TAP（failTap 有 not ok 行）或退出码 0，不命中新标记条件；申报校验逻辑本单不动 |
| `scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs` | SC-03、SC-04 | 不受影响 | 重跑转通过（通过路径）与首轮全过，均不进入「非 0 退出且无用例行」分支 |
| `scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` | SC-01、SC-02 | 不受影响 | npm test 装配为退出码 0 + PASS TAP；断言的 unmerged notice 变体本单不强制改动，即使开发顺手带上「测试未执行」，该文件断言的是「未合回 / 不写已逐条处理完」关键词，仍成立 |
| 定时任务通路用例（`scripts/tests/ui/tasks/cron-*.test.mjs`） | cron 阶段判定 | 不受影响 | `scripts/lib/cron-tasks.mjs` 的「lint 失败，测试未运行」专门路径本单不动 |
| 发版侧用例（`build-main-test` 相关） | main 全量测试 | 不受影响 | `scripts/lib/build-main-test.mjs` 核查无此问题（README 影响面节），本单不改该文件 |
| UI 面板用例（`scripts/tests/ui/tasks/loop-panel-*.test.mjs` 等） | fulltest 字段展示 | 不受影响 | 断言面板裁剪与字段形状，不锁定 reason 文案内容；reason 属文本字段，展示沿用既有渲染 |

- 分区与装配：用例放 `bin` 分区（真实入口为 package.json 声明的 atb CLI，经 mock agent 终端边界执行 `atb …`）；helper 链 `scripts/tests/lib/mock-agent.mjs`（spawn atb 经 lite-child_process）、`scripts/tests/lib/atb-git-proxy.mjs`（lite-cmd-git 真 Git 观测）；环境门面 litenvi-node 1.2.0（lite-fs 内存卷 exclude 仓库真实源码、lite-child_process、lite-cmd-os、lite-process），npm test 经 `mgr.t_defineUserCommand` 打桩（业务侧 npm 边界），测试数据用真实 pretest 失败形状（npm 脚本标题行在前、ESLint 错误与汇总在后、无任何 TAP 用例行，且形状不含「测试未执行」字样——日志里出现该说明只能来自 ATB 写入）。

## 场景登记

- SCEN-01 pretest 阶段失败（无任何 TAP 用例结果）的全量测试轮，留痕与日志如实写明「测试未执行」，调度方不读日志原文也能识别这轮没跑测试（对应：EXPECT-02 SC-01）
- SCEN-02 「测试未执行」轮次的调度话术与申报归档保持真实一致：notice 写「真实失败」并附「测试未执行」，pass 申报被拒、fail 申报归档放行、loop 回空闲（对应：EXPECT-02 SC-02 / EXPECT-03 SC-02 / EXPECT-04 SC-02）
- SCEN-03 非 0 退出不得记为通过、notice 不出现「真实通过」：判定与文案口径已在 BUG-20261217-013 落地并有登记护栏，本单作基线复跑不另立用例（对应：EXPECT-01、EXPECT-03）

## 具体用例

### EXPECT-01 npm test 非 0 退出时，无论有没有 TAP 输出，都不能记为通过

这一轮留痕为 failed，reason 点名命令与退出码。已由 BUG-20261217-013 落地并有登记用例，本单作基线复跑，不重复登记：

豁免专用用例：判定行为已有登记护栏——`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` SC-01（`testNoTapNonZeroExitRecordedAsFailed`，断言无 TAP 输出的非 0 退出留痕 failed、reason 含「退出码 1」、日志原文保留）；该护栏与本单 SC-01 的基线断言部分逐条同形，分析轮实跑护栏 16 条全绿，随本单开发轮一并复跑。

### EXPECT-02 「测试未执行」的轮次要能一眼区分

npm test 非 0 退出且输出中没有任何 TAP 用例结果（测试进程未启动，如 pretest lint 失败）时，留痕 reason、`loop mergeback` 返回与 `atb loop check` 的 notice、以及全量测试日志都要如实写明「测试未执行」；留痕状态仍为 failed、reason 仍保留「命令 退出码 N」的既有前缀。验收：`fulltest.reason` 同时含「退出码 1」与「测试未执行」；notice 含「真实失败」与「测试未执行」、不含「真实通过」；日志原文保留 pretest 失败输出且有 ATB 写入的「测试未执行」说明。

#### 正常流程（按复现步骤回归）

##### SC-01 pretest 失败留痕与日志写明测试未执行

- 对应预期：EXPECT-02（README 预期行为 EXPECT-02 逐字）。
- 前置数据：Git 世界的 npm 看板项目 + 1 条经完整上报的待合回条目；npm test 打桩为退出码 1、输出为 pretest / eslint 标题行 + ESLint 错误清单 + `✖ 1 problem`（无 not ok、无 TAP 汇总行，形状不含「测试未执行」字样）。
- 真实入口操作：`atb loop mergeback`（ATB 在项目根自动发起恰好一次 npm test）→ `atb loop check --json`。
- 独立观测与预期：外部命令账本里 npm test 恰好一次且 cwd 为项目根；check 的 fulltest.status=failed 且 reason 含「退出码 1」（基线）；reason 含「测试未执行」（本单新行为）；logPath 在 `runtime/dispatch/` 下、原文含 `✖ 1 problem`（基线）且含 ATB 写入的「测试未执行」说明（本单新行为）。
- 实际文件/方法：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · `testNoTestOutputTraceSaysTestsNotRun`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs",
  "method": "testNoTestOutputTraceSaysTestsNotRun"
}
```

##### SC-02 失败轮次 notice 写明测试未执行且申报校验保持

- 对应预期：EXPECT-02（notice 部分）与 EXPECT-03 / EXPECT-04（基线部分）。
- 前置数据：同 SC-01 的世界装配。
- 真实入口操作：`atb loop mergeback` → 读返回 notice → `atb loop fulltest --result pass --summary`（误报）→ `atb loop fulltest --result fail --summary "pretest lint 失败，测试未运行（样例）"` → `atb loop check --json`。
- 独立观测与预期：notice 含「真实失败」且不含「真实通过」（基线）且含「测试未执行」（本单新行为）；pass 申报退出码非 0 且提示「不一致」（基线）；fail 申报退出码 0 归档成功（基线）；归档后 nextAction 不是 fulltest、notice 提示可开新一轮（基线）。
- 实际文件/方法：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · `testNoticeSaysTestsNotRunAndArchiveGateHolds`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs",
  "method": "testNoticeSaysTestsNotRunAndArchiveGateHolds"
}
```

### EXPECT-03 notice 文案与真实结果一致，不出现「真实通过」

失败轮次的 notice 写「真实失败」而不是「真实通过」。已由 BUG-20261217-013 落地，本单 SC-02 的基线断言（notice 含「真实失败」、不含「真实通过」）一并覆盖，另引用既有护栏：

豁免专用用例：既有护栏 `scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` SC-02（`testFailedTraceNoticeAllowsFailArchive`）已断言同形态 notice 写「真实失败」不写「真实通过」；本单 SC-02 基线断言同形复验，分析轮实跑护栏全绿。

### EXPECT-04 「申报须与真实结果一致」的归档校验对这一支同样生效

这类轮次 `--result pass` 被拒（与真实结果不一致）、`--result fail` 可归档，归档后合回清单收起、loop 回空闲。校验逻辑按账本状态通用生效（已落地），本单不新增专用用例，由 SC-02 的基线断言覆盖（与 EXPECT-02 共用同条用例）：

##### SC-02 申报一致性校验对「测试未执行」轮次保持生效（与 EXPECT-02 共用）

- 对应预期：EXPECT-04（README 预期行为 EXPECT-04 逐字）。
- 前置数据、真实入口操作、独立观测与预期：同上 SC-02（pass 被拒含「不一致」、fail 归档成功、loop 回空闲均为基线断言）。
- 实际文件/方法：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · `testNoticeSaysTestsNotRunAndArchiveGateHolds`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs",
  "method": "testNoticeSaysTestsNotRunAndArchiveGateHolds"
}
```

## 未覆盖范围

- UC-01 「无 TAP 输出」的其他变体形状（输出被截断、有 TAP 用例行但无汇总行等）不单列用例：本单「测试未执行」标记的判定口径与定时任务通路一致（输出中没有任何 `ok` / `not ok` 用例行）；有 TAP 用例行、只是没有汇总行的轮次属于「测试跑过」，不加标记、不写「测试未执行」，其留痕形态由既有护栏覆盖。（结论：不处理——输出截断形态在定时任务通路已有专门处理（BUG-20261201-003），合回通路的同一判定分支已由本单用例覆盖，变体形状不改变「测试未执行」标记的口径边界）
- UC-02 Swift 分支与发版侧 / 发布流程 / 定时任务三条通路不写新用例：核查确认这三处对「非 0 退出且无 TAP」的判定与文案已正确（见 README 影响面与 design.md 调用链核查表），本单不改这些文件；Swift 留痕护栏由既有 Swift 用例覆盖。（结论：不处理——不在本单改动面，已有护栏覆盖）
- UC-03 「旧全局构建执行合回全量测试」的场景无法在本单用例内复现验证：执行构建解析（PATH → /usr/local/bin/atb）是宿主环境属性，内存世界装配的是仓库当前代码；该通道的防误判由 BUG-20261218-013（构建一致性校验）承接，重新发布 npm 包并升级全局安装是人工操作。（结论：不处理——环境通道缺口已单独登记 BUG-20261218-013，本单文档如实写明限制）
