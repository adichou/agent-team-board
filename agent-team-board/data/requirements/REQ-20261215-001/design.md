# 设计 — REQ-20261215-001 全量测试首轮失败、重跑转通过的用例也要自动提 Bug

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

全量测试的重跑机制（REQ-20261214-007）把「首轮失败、重跑转通过」的用例按整轮通过处理，只留痕不提单；偶发失败因此没人跟（事件实例：BUG-20261215-008）。本单要求这类用例和「重跑后仍失败」一样自动登记 Bug。分析与现状梳理见下方「分析备忘」。

## 分析备忘（2026-12-15 分析轮：三处入口现状与影响面）

三处全量测试入口的转通过留痕与提 Bug 现状（文件均在 `scripts/lib/`）：

| 入口 | 转通过留痕现状 | 失败自动提 Bug | 转通过自动提 Bug |
| --- | --- | --- | --- |
| 每日定时测试（cron-tasks.mjs） | `run.rerun.passedOnRerun`（f_rerunFailures 记录 name/file/firstMessage/round） | 有：f_ensureAutoBug（REQ-20261030-001 SPEC-09，含去重追加、退回已接受、创建留痕提交） | 无：重跑全部转通过时 `ok=true`，走 `bug={bugIds:[],error:null}` 分支，不提单 |
| 开发合回 dev 后全量测试（batch.mjs `f_runRoundFullTest`，BUG-20261212-010 起由 ATB 自动发起） | `loop.fulltestRun.rerun` + 日志尾部摘要（f_appendRerunLog：轮次、逐个转通过用例的首轮错误、注记） | 无（失败按留痕人工处置） | 无（本单新增） |
| 发布前 main 全量测试（build-main-test.mjs `i_runMainTest` + build-publish.mjs `f_mainTestStep`） | `mainTest.rerun`（重跑全部转通过时 status 仍为 passed，rerunTrace 随记录返回） | 有：i_ensureMainTestBug（REQ-20261201-009，按版本号去重） | 无：status=passed 直接 `f_stepDone`（人工答复「不登记」，2026-12-15 维持现状，见 README 范围决策留痕） |

可复用的既有件（均已在生产使用，转通过通路建议复用同一套基础设施、使用自己的识别标记，不与失败类混用）：

- `f_ensureAutoBug`（cron-tasks.mjs）：找可承接自动 Bug（README 标记行 + 「- 失败用例：」行匹配）→ 有则 `f_appendBugRecord` 追加 + `f_returnAppendedBugToAccepted` 退回已接受，无则 `i_createItem` 新建待接受 Bug + `i_commitItemCreation` 留痕提交。注意其去重匹配键是「失败用例：」行，转通过类 Bug 需要自己的标记行与匹配键（如「- 转通过用例：」）。
- `i_createItem`（core.mjs）+ `i_commitItemCreation`（git-flow.mjs）：建单（待接受）与创建留痕提交，两条既有自动提 Bug 通路都走这两个函数。
- `passedOnRerun` 元素已含 name / file / firstMessage / round——Bug 内容所需字段基本齐备；被测提交与日志路径需从运行现场带出（定时任务 run 记录现无被测提交字段，需在收尾时读项目根 HEAD）。

实施接线点（开发阶段细化，供预估影响面）：

- 定时任务：`f_startRun` 收尾处 `ok=true` 且 `rerun.passedOnRerun` 非空时逐用例提单；run 记录补被测提交与提单留痕字段（沿用 bugIds 字段则页面「关联 Bug」直接可读）。
- 合回通路：`f_runRoundFullTest` 写留痕记录后提单（passed 且 rerun.passedOnRerun 非空）；提单结果并入 fulltestRun 留痕。
- 发布通路：人工答复「不登记」（2026-12-15），不接线提单，`f_mainTestStep` 维持现状。
- 共通：转通过类自动 Bug 的新建正文与追加记录建议抽成独立函数（现象段「重跑转通过，属偶发失败」、字段清单），与 f_ensureAutoBug 失败类并行，识别标记互不混用。去重识别按 README SPEC-06 定稿口径：统一标记行「- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）」（两条通路共用）、「- 转通过用例：<用例名>」登记行为匹配键；承接范围 = 未关闭且未合入 dev（复用 i_committedItemIndex 合入判定），追加后按 f_returnAppendedBugToAccepted 既有规则退回已接受。

既有测试族（用例设计的装配参照，红灯用例沿用同款边界替身）：

- 定时任务自动提 Bug：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs`（浏览器黑盒 + npm 用户命令替身 + node 重跑截获 + lite-timer 时钟）；去重：`cron-auto-bug-dedup-bug-20261214-005.test.mjs`；退回已接受：`cron-auto-bug-return-req-20261207-001.test.mjs`。
- 合回全量测试重跑：`scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`（mock agent + 内存 Git 世界 + npm 输出可配置 + 重跑 node --test 经 mgr 命令注册表打桩）。
- main 全量测试提 Bug：`scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs`。

## 方案

（技术选型、接口设计、影响面——开发阶段按已确认规格补充）

### 实施记录（2026-12-15 开发轮）

**共通通路抽成叶子模块 `scripts/lib/rerun-pass-bug.mjs`**（新文件）：定时测试与合回两条入口共用同一实现。只依赖 lite-fs 与 commit-store（已合入判定复用 `i_committedItemIndex`），不回引 core / batch / cron-tasks——两条通路静态接入都不构成依赖循环（与 tap-parse.mjs / test-rerun.mjs 同一下沉口径）。建单（`i_createItem`）、状态流转（`i_setStatus`）、创建留痕提交（`i_commitItemCreation`）、开发中退回后的工作区停放（`i_parkWorktreeForReturnToAccepted`）经 `i_registerRerunPassBugActions` 注册注入，core.mjs 装载时注册（与 batch 的 `i_registerReturnedItemTransition` 同款机制）。

入口函数 `i_ensureRerunPassBug({ dataDir, projectRoot, intro, runRef, outputLine, commit, cases })`：逐用例登记（每条转通过用例一条 Bug，README SPEC-01 口径）；去重只认统一标记行 `f_MARKER`（「- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）」，两条通路共用）+「- 转通过用例：<用例名>」登记行精确相等（结果摘要等非登记行出现用例名不算命中）；承接范围 = 未完成且未合入 dev；追加后按既有规则把已计划 / 开发中的既有单退回已接受（待接受 / 已接受不动，与 cron-tasks 失败类 `f_returnAppendedBugToAccepted` 同口径）。失败路径不抛错：返回 `{ bugIds, error, returnError }` 由调用方落账，运行结论不改判。

**两条入口接线**：

- 定时任务（cron-tasks.mjs）：测试段发起前用新私有函数 `f_projectHeadCommit`（lite-child_process 门面 spawnSync git rev-parse）捕获被测提交 `testedCommit`——提单留痕提交会推进 HEAD，不能届时再读；收尾处 `ok=true` 且 `run.rerun.passedOnRerun` 非空时经薄包装 `f_ensureRerunPassBug` 调共通函数（intro / runRef / 输出位置按定时任务口径：运行记录编号 + 触发时间、输出在运行记录保存的全量测试输出）。首轮全过与失败路径维持既有口径。run 记录沿用既有 `bugIds` / `bugError` / `bugReturnError` 字段口径，页面「关联 Bug」展示面直接可读，无新增字段。
- 合回通路（batch.mjs `f_runRoundFullTest`）：留痕记录判定 passed 且 `rerun.passedOnRerun` 非空时调共通函数（当次运行编号取全量测试日志文件名——与日志位置同源，SPEC-04 完善口径；输出位置行写日志相对路径原文；被测提交用首轮发起时捕获的 `commit`）。登记结果并入 fulltestRun 留痕（`bugIds` / `bugError` / `bugReturnError` 字段），`f_fulltestView` 把三个字段透出，`atb loop check` 的 fulltest 字段直接可读。发布前 main 全量测试不接线（人工答复「不登记」，`f_mainTestStep` 维持现状）。

**开源选型（REQ-20260909-015）**：本单为看板内部行为接线，复用仓内既有模块（commit-store / git-flow / worktree / core），未引入任何外部开源库，不创建 licenses.md。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

（开发阶段补充。分析轮已知边界：提 Bug 失败不得改判运行结论；「预期红灯排除」用例不参与重跑、不在转通过之列；同一用例同轮只产生一条记录。）

实施轮补充边界：

- **被测提交的时点**：定时任务在测试段发起前捕获项目根 HEAD、合回通路沿用首轮发起时捕获的 `commit`——两处都不取收尾时刻的 HEAD，因为本次提单的创建留痕提交（`i_commitItemCreation`）会推进 HEAD，把提单提交本身当成被测现场会误导排查。
- **登记失败形态（SC-07 实测路径）**：建单写 README 注入 EACCES 时，`i_createItem` 抛错、不落可读正文（Bug 目录可能留有状态文件但无 README，人工按运行记录的失败原因手工补登）；整轮结论不改判，`bugError` 落账。跨运行去重的追加路径写盘失败同样如实带 `error`。
- **混合轮 / 预期红灯排除 / 重跑仍失败**：维持既有通路与判定（`ok=false` 走失败类 `f_ensureAutoBug`，转通过名单非空但 `ok=false` 不触发本单登记——登记只在整轮按通过处理时发生）。
- **核验结果**：`npm run lint` 0 错 0 警；本单关联用例 2 文件全绿（定时侧 5/5、合回侧 2/2）；受影响既有用例 `cron-run-failure-req-20261030-001`（SC-CR-08 修订后转绿）10/10；改动路径上的既有用例 `dev-loop-fulltest-rerun-req-20261214-007` 3/3。新增界面用例稳定性复核：单跑顺序 10 遍全绿，与同族 3 个定时任务用例文件并行一次 23/23 全绿。

### 实施记录（2026-12-16 复工轮：同步冲突解决）

上一轮上报后系统合回时把 dev 并入工作分支，`scripts/lib/batch.mjs` 顶部 import 区与本单改动撞车（本单加 `rerun-pass-bug` 导入，dev 上 BUG-20261215-004 同位置加了 `deps-consistency` 导入），合并中途留下冲突标记，合回失败、条目被人工撤单重排。本轮接手：按「两边新增行都保留」解决该冲突（两处导入在合并结果里各有调用点：`i_ensureRerunPassBug` 在 `f_runRoundFullTest` 的提单接线、`i_depsConsistencyOf` 等在 dev 侧依赖预检），以系统同步操作本应产生的标准合并提交收束合并，未改任何业务逻辑与用例。合并后复验：`npm run lint` 0 错 0 警；本单关联用例 7/7（定时侧 5、合回侧 2）；受影响既有用例 13/13（cron-run-failure 10、dev-loop-fulltest-rerun 3）；dev 带入的同文件用例 `deps-consistency-bug-20261215-004` 3/3；同族 4 文件并行一次 23/23 全绿。
