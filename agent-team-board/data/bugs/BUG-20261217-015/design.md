# 设计 — BUG-20261217-015 经 run autocommit 合入的条目没有合回后全量测试记录，loop 空闲后 fulltest --rerun 被拒

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261212-010（并发开发合回后由 ATB 启动全量测试并记录真实结果）。全量测试的发起和留痕都是随这一单加进来的，并且只在 `loop mergeback` 的流程里触发；不经这条流程的合入（`run autocommit` 重试等）从该单落地起就没有全量测试留痕入口，`fulltest --rerun` 的相位检查也只放行待全量测试相位。来源单号经 `atb show BUG-20261212-010` 核验真实存在（状态 done）。

## 根因分析

**相关位置**（行号以 2026-12-17 工作区 `atb/BUG-20261217-015` 分支为准）：

- `scripts/lib/batch.mjs` 第 1639 行 `f_runRoundFullTest`：发起项目根全量测试并留痕（真实结果 / 被测提交 / 日志写 `loop.fulltestRun`）。
- `scripts/lib/batch.mjs` 第 1908 行 `i_loopMergeback`：唯一会在结束后调用 `f_runRoundFullTest` 的流程（第 1952 行把相位置为 fulltest，第 1956 行发起测试）。
- `scripts/lib/batch.mjs` 第 1972 行 `i_loopFulltest`：第 1975 行的相位检查只放行 fulltest 相位——空闲（相位字段缺失）下连 `--rerun` 也被拒，报错「当前不在『待全量测试』相位」。
- `scripts/lib/batch.mjs` 第 882 行 `i_retryAutoCommit`：`atb run autocommit` 的实现，合回成功后只更新运行账本（autoCommit / worktree），**不触碰 loop 相位、不发起全量测试**。
- 其余不经 mergeback 的合入路径同样不发起：`f_finishRun`（batch.mjs 第 733 行附近，并发度 = 1 的上报即合回，直接调 `i_mergeBack`）、`confirm-store.mjs` 的确认补交（`i_mergeBackAsync`）、`manual-closeout.mjs`。

**成因（调用链）**：全量测试的发起被耦合在 `i_loopMergeback` 这一条流程里；`i_retryAutoCommit` 既是 mergeback 内部逐条合回的实现（`f_mergebackOne` 调用），也是 `atb run autocommit` 的对外重试入口——它在对外入口上合回成功后什么都不做，loop 相位保持空闲、`fulltestRun` 不更新。之后 `i_loopFulltest` 的相位检查把空闲下的补测也一并拒掉，两条合起来：凡不经 mergeback 收尾的合入，账本里永远没有覆盖它的全量测试留痕，想补也补不了。批量开发「合回后的全量测试已留痕归档」的结束条件对这类合入不可满足。

**修复方向（定稿）**：放开 `atb loop fulltest --rerun` 的补测入口（README EXPECT-01 ~ EXPECT-03），不在合入路径上挂自动发起。取舍依据：

1. 合入入口有多条（autocommit 重试、并发度 1 上报即合回、确认补交），逐条挂自动发起要在每条路径里处理「与 mergeback 收尾全量测试重复发起」的去重，改动面大且容易漏；
2. `atb run autocommit` 是合回失败后的重试入口，若在它内部静默拉起一次最长 30 分钟的全量测试，重试命令的耗时行为会变得不可预期；
3. 补测入口一处放开即可覆盖全部合入路径与「合入已发生、事后想补」的场景（本 Bug 的实际场景就是事后补），且无新合入时拒绝的护栏天然防住无意义复测（EXPECT-03）。

放行条件与判定依据见 README「预期行为」：空闲 + 无待合回/合回失败 + dev HEAD 与最近一次留痕的被测提交不一致（无任何留痕视为有未覆盖合入）；放行后相位进入待全量测试，复用现行发起核心与归档门槛，待全量测试相位内的现行行为一律不变。

**邻近观察（不在本单修）**：经 `run autocommit` 合入的并发模式运行，其 `run.merge.state` 仍是 `pending`（`i_retryAutoCommit` 不更新 merge 状态），`loop check` 的待合回计数不为零；此时补测入口按 EXPECT-03 维持拒绝，调度方应走 `atb loop mergeback` 让合回流程收尾（其收尾全量测试会覆盖最终 dev）。该状态残留本身是另一处账本不一致，本单不扩大范围，如需处理另登记条目。

**没有确认的部分**：`f_runRoundFullTest` 在 force 模式下对「运行中」旧记录的取代窗口按现行实现沿用（先写记录后执行、进程内串行），未做跨进程并发推演；空闲补测与 mergeback 同时发起的竞态由现行 impl-sem 锁与相位检查兜底，未单独验证。

## 方案

**开源选型（REQ-20260909-015）**：本单为流程放行条件调整，全部复用现有自研模块（batch.mjs 的发起核心与账本读写），不引入任何新依赖，无需 licenses.md。

**实现要点（已按此实施，开发轮 2026-12-17）**：

- `i_loopFulltest`（scripts/lib/batch.mjs，相位检查分支化，行号以实施后工作区为准）：fulltest 相位走现行逻辑；非 fulltest 相位下先分两类——不带 `--rerun` 的归档路径维持现行拒绝；带 `--rerun` 时再分三类：① 相位为 mergeback 或账本有待合回 / 合回失败（`f_mergeRuns` 里 state 为 pending / failed 且未 closed）的未归档运行 → 拒绝并提示先执行 `atb loop mergeback`（合回完成后 ATB 会自动发起全量测试）；② 空闲、清单已清、dev HEAD 与最近一次留痕的被测提交一致 → 维持拒绝（错误说明点名「没有未覆盖的新合入，无需补测」），不发起任何测试进程；③ 空闲、清单已清、dev HEAD 与留痕被测提交不一致或无任何留痕（`fulltestRun.commit` 优先，归档 `fulltest.commit` 兜底）→ 放行：`f_saveLoopState` 先置相位 fulltest，再走现行 `f_runRoundFullTest` 的 force 发起与返回形态。
- 被测提交比较只在「留痕与当前 dev HEAD 都读得到」时拒绝；任一侧读不到（`f_devHeadCommit` 返回 null 或留痕无 commit 字段）不阻塞补测，与留痕「读不到时留空」现行口径一致（README「未覆盖范围」第 2 条）。
- dev HEAD 读取复用 `f_devHeadCommit`；「最近一次留痕的被测提交」读取 loop 状态现有字段，不新增账本结构。
- 相位进入 fulltest 后，领取拦截、check 呈现（`nextAction: fulltest` 与 fulltest 字段）、归档门槛全部走现行代码，不需要新增呈现逻辑。

**实施与验证记录（开发轮 2026-12-17，工作区 atb/BUG-20261217-015）**：业务改动仅 scripts/lib/batch.mjs 的 `i_loopFulltest`（如上分支化），未改任何测试文件与既有用例。验证：`npm run lint`（eslint . --max-warnings 0）退出码 0；本单用例 `node --test scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs` 4 条全绿（SC-01/02/03 由红灯转绿，护栏 SC-04 保持绿，复跑一次仍全绿）；受影响既有用例 6 文件 32 条全绿（dev-loop-fulltest-bug-20261212-010 7 条、dev-loop-fulltest-rerun-req-20261214-007 3 条、dev-loop-concurrency-req-20261212-001 6 条、deps-consistency-bug-20261215-004 3 条、swift-mode-routing-req-20261216-012 4 条、swift-stack-req-20261215-002 9 条）。

## 风险与边界

- **不影响既有合回路径**：mergeback 收尾的自动发起（非 force，已完成结果不重复发起）与 fulltest 相位内的 `--rerun` / 归档行为一律不变；既有用例 `dev-loop-fulltest-bug-20261212-010`、`dev-loop-fulltest-rerun-req-20261214-007`、`dev-loop-concurrency-req-20261212-001` 的断言均在此范围内（分析轮已逐文件核对，见条目 test-cases.md 用例影响）。
- **被测提交比较的语义**：dev HEAD 与留痕被测提交不一致即视为「有未覆盖的合入」——人工直接在 dev 上的提交同样触发放行，这与「对当前 dev 的全量测试留痕」的目的（覆盖最终 dev）一致，不区分提交来源。
- **无留痕的首次补测**：从未有任何全量测试留痕的项目允许首次补测（判定依据是留痕缺失本身），并发度 1 的项目由此获得与并发模式同等的留痕归档能力；不改变「并发度 1 不自动发起全量测试」的既有护栏（BUG-20261212-010 SC-07）——自动发起仍只在 mergeback 流程内发生。
