# 测试用例 — REQ-20261212-004 Node 一侧源码直接调用全局定时器的写法迁移到 lite-timer，为升级 lint 规则做准备

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单是写法迁移（行为不变），红绿落在两处：迁移后既有用例在虚拟时钟下照常通过；撤掉注入钩子后源码自带显式导入、模块加载无误。

## 用例统计

- 总用例数：1 条本单新增（SC-01），另以 SC-02 汇总既有受影响用例的回归口径（用例本体登记在各自条目文档，不在本单重复登记）。
- 对应规格：SPEC-01 → SC-01；SPEC-02 → SC-02；SPEC-03、SPEC-04 为豁免（见条目内说明）。
- 涉及文件与方法：`scripts/tests/bin/tasks/timer-explicit-import-req-20261212-004.test.mjs`（`testTimerExplicitImportCliBootsUnderFrozenClock`）；受影响回归涉及 `scripts/tests/ui/tasks/cron-*.test.mjs`（41 个文件）、`scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs`、`scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs`、`scripts/tests/ui/build/scheduled-release-*.test.mjs`（3 个文件）、`scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`、`scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs` 等。
- 用例影响与变更说明：
  - **新增** SC-01（迁移护栏：冻结时钟下真实 CLI 正常启动 + 本单 11 个迁移模块逐个真实加载，防「重复声明」类语法事故——此前注入串曾把 server.mjs 改成语法错误，撤钩子换显式导入的同一次改动需要这层兜底）。
  - **受影响的既有用例（断言一律不改）**，按被改模块反查调用方列全：
    - cron-tasks.mjs 显式导入 + 撤 42 处注入 → `scripts/tests/ui/tasks/` 下 41 个 cron-*.test.mjs 全部用例 + `scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs`：时钟控制从「注入遮蔽」换成「源码显式导入」，t_mock / t_advanceMs 装配不变，行为应逐位一致。回归结果全部通过；其中 cron-tick-idle 的触发计数改经 ticks.log 逐次留痕（每次到期检查恰写一行，同强度观察，断言保持 ≤10 不变）。
    - cron-manual-dev-mergeback SC-MD-05：冻结时钟且不推进的用例，此前的空闲补做触发依赖 server.mjs 未注入时的原生 0ms 延迟，迁移后该延迟落虚拟时钟——落终态后补一行 `t_advanceMs(5000)` 驱动（装配适配，断言与最终事实口径未改），已保持绿。
    - server.mjs 显式导入 + 撤 1 处注入（时间读取保持全局真实时钟，理由见 design.md「Date 口径」）→ `scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs`（t_mock / 驱动等待保留原样，只删注入）；serve / CLI 链经真实入口加载 server.mjs 的用例一并回归：`scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs`、`scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs`、`scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs`、`scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs`、`scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs`、`scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`、`scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`、`scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs`、`scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs`——全部通过。
    - scheduled-release.mjs 显式导入 Date + 撤 3 处注入 → `scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs`、`scheduled-release-auto-create-req-20261210-013.test.mjs`、`scheduled-release-skip-reason-bug-20261212-005.test.mjs`——全部通过。
    - case-coverage.mjs 显式导入 + 撤 1 处注入 → `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`——通过。
    - scheduler.mjs / codex-adapter.mjs 显式导入 + 撤 dispatch-world 注入的 lite-timer 行 → `scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs`（i_installDispatchHook 唯一调用方，不 mock 时钟，透传形态不变；`liteProcess as process` 进程遮蔽保留）——通过。
    - 无注入、无 mock 的迁移文件（beta-apple、beta-flow、confirm-store、case-run、perf-log、test-rerun）→ 未 mock 即透传原生，消费它们的用例行为零变化，抽代表回归：`scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`（test-rerun 看门狗路径）、`scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` 与 `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`（git-flow / refine-verification 提交锁轮询）、`scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs`（confirm-store）、`scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs`（case-run）——全部通过。
    - **修订（hold 已答复，2026-12-17 分析轮）**：`scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs` 的预期 3（`testIdleCatchUpLoopStopsWhenNothingDeferred`，用例属 BUG-20261212-008）停表断言上界从估算的 ≤2 改为实测的 ≤3。撤注入计数壳后该断言经 `liteTimer.t_pendingCount()` 只读查询；本轮实测：停表后虚拟时钟上稳定剩 3 个与补做无关的常驻句柄——①perf-log 阻塞心跳（server.mjs 启动顶层 `i_startPerfBlockWatch()` 的 1 秒 setInterval，常驻不清除）、②派发执行器取单循环（server.mjs 启动恢复核对 `f_schedulerFor(p)` 建即 `s.start()`，scheduler.mjs 按 ATB_TICK_MS 缺省 4 秒自排）、③本例 cron 任务的到期检查自排句柄（`i_ensureCronLoop` 按下一到点时刻自排）——不播种延后标记的对照运行停表后同样剩 3，再推进 24 小时计数不变；三个来源已写进用例预期 3 说明，断言强度不弱化（补做循环若仍按兜底节奏自排，计数涨到 4 及以上即红）。依据 hold q1 人工答复修订；该接口依赖缺口见「未覆盖范围」。
    - **修订（人工决定的范围补充，2026-12-17 分析轮）**：5 个测试文件里 9 例「让路排空」由裸 `setImmediate` 固定轮次改为 `expect.poll` 等可观察条件，断言语义不变——能等到业务信号的让路点直接轮询该信号；守「不可发生的变化」的让路点，每轮尝试先做一次真实往返（ui 文件经真实回环 socket 请求一次定时任务列表、refine-autocommit 经虚拟子进程完整执行一次只读 `atb show`）再核对不变式，迟到的收尾若回归会在往返期间落定并被断言观察到：

      | 用例（单号） | 文件/方法 | 修订点 |
      | ---- | ---- | ---- |
      | SC-BUG6-QA01～QA04（BUG-20261204-006） | `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`：`testRerunWithinLimitNotKilledLater` / `testSecondRerunPassesAfterFirstTimeout` / `testAbortDuringRerunIgnoresLateTimeout` / `testAbortAfterPassOutputStaysAborted` | 共 5 处让路：3 处负向守卫（越过时限不改写账本、终止后不起第二轮）改「真实回环往返 + 不变式」轮询；2 处正向条件（第一轮重跑被结束、账本落 aborted）直接 `expect.poll` |
      | SC-BUG6-06（BUG-20261204-006） | `scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs`：`testRerunTimeoutEndsHungProcess` | 共 3 处让路：1 处负向守卫（未到时限不得提前收口）改「真实回环往返 + 不变式」轮询；2 处正向条件（第一/第二轮挂住的重跑被结束）直接 `expect.poll` |
      | SC-08（REQ-20261214-007） | `scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`：`testDevRerunProgressVisibleInLoopCheck`（共用 helper `f_waitFor` 随改，唯一调用方即本例） | helper 内部 5000 轮 setImmediate 让路改为 `expect.poll` 轮询同一条件（重跑次数 ≥ 期望值），断言与失败消息不变 |
      | SC-09（BUG-20261125-001） | `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`：`testParallelRefineCommitsSerialized` | 20 轮 setImmediate 让路改为「只读 `atb show` 往返 + `commitEnteredSecond` 仍为 false」轮询；负向断言原样保留在轮询之后 |
      | 多实例恢复（BUG-20260922-004） | `scripts/tests/bin/tasks/confirm-multi-instance.test.mjs`：`test_新实例完成确认后旧测试失败不能回退结果` | 1 次 setImmediate 让路删除，既有「确认记录落 resolved」轮询前移承担让路，再断言两次确认各执行一次测试；断言集合不变（评估点后移到落定之后） |

      修订原因：lint 规则同样不许测试代码直接用系统定时器（README「范围补充：测试代码里的裸 setImmediate」，人工决定并入本单）；`confirm-multi-instance.test.mjs` 文件多单共用，本轮只动 BUG-20260922-004 那一例。
  - **本轮（2026-12-17 分析）验证结果**：上面 9 例修订涉及的 6 个测试文件逐个 `node --test` 单跑全部通过（合计 34 例 0 失败，含同文件未修订用例的连带回归）；6 个改动文件 eslint 0 错误 0 警告；全仓 `npm run lint` 0 错误 0 警告（本地链接 litenvi-node 现场，只读执行）。执行命令逐文件见各行修订说明所在文件的路径，形如 `node --test scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`。
  - **收口轮（2026-12-17 合并 fix-timer 后）实跑结果**：本地链接 litenvi-node（hold q2 授权，package.json 与锁文件核实不变）后全量重跑受影响清单，全部 0 失败——单跑 26 个文件合计 119 例（守护用例、deferred-mergeback 冲突合成版、6 个修订文件 34 例、serve 系 8 文件 21 例、cron-shutdown-paths 3、closeout-timeout 2、scheduled-release 6、coverage-report-date 4、report-coverage-prompt 1、refine-verification 31、confirms-legacy-cache 3、test-runner-selection 11）；cron 系 48 个文件 11 批并行合计 234 例（ui/tasks 现存全部 cron 文件，比分析轮多 7 个系 fix-timer 同步带来的新文件，一并覆盖）；关键五文件并行一轮 18 例。全仓 `npm run lint` 0 错误 0 警告（退出码 0）。冲突解决、残留扫描与已知缺口（未做本地链接的环境跑 cron-idle-catchup-stop 预期 3 会红）详见 design.md「合并收口轮」。
  - **合回前验证失败的排查结论（2026-12-17）**：人工重试 report 时收口挂在「合回前验证失败（2 条）」——SC-CR-01（cron-run-trigger）与 SC-07（dev-loop-fulltest-rerun）。排查结论：**两条用例本体没有问题（断言零改动，本单也未改验证器）**，失败原因是验证子进程把调用方命令行的 `ATB_DIR` 原样继承给被测进程，`i_dataDirFrom` 首行短路令夹具世界的板根指到主仓真实板目录；该缺陷已单独登记 BUG-20261217-026，在其自己条目按先红后绿修复（面板发起的合回重试不带 ATB_DIR，不会复现）。原文与逐字复现记录见 design.md「合回前验证失败的排查与结论」。两种依赖环境的实测是本单的有效验证证据（均为真实 `node --test` 退出码）：npm 版 1.2.0——lint 0 错 0 警，cron-run-trigger 10、dev-loop-fulltest-rerun 3、timer-explicit-import 1、cron-rerun-paths 4、cron-rerun-timeout 1、refine-autocommit 12、confirm-multi-instance 13 全绿，cron-idle-catchup-stop 1 红（`t_pendingCount is not a function`，即授权缺口本身）；本地链接——同清单全部通过且 idle-catchup-stop 1/1 绿，lint 0 错 0 警。未发版接口（`t_pendingCount`）的使用面复核确认仅 idle-catchup-stop 预期 3 一处，其余用例不依赖。
  - **未覆盖范围**：`scripts/web`（浏览器代码，规格明确排除）；「治理具体用例耗时」（README 已列另行立项）；新规则发版前的正式 lint 验收（SPEC-03 豁免说明，临时只读验证结果见 design.md 实施记录）；cron-idle-catchup-stop 的停表观察依赖 `liteTimer.t_pendingCount()`——npm 正式版 litenvi-node 1.2.0 没有该接口（上游已实现未随版发布），人工授权本单本地链接（`npm install --no-save ../litenvi-node`，package.json 与锁文件保持不变）验证并收口，未做本地链接的环境（CI、其他机器）跑该用例会红，属人工授权的已知缺口（先例：BUG-20261212-008 SC-06），上游发版、本仓库升级依赖后消除。

## 具体用例

### SPEC-01 Node 一侧源码显式导入定时器

Node 一侧源码里需要定时器的地方，一律从 `litenvi-node/lite-timer.mjs` 导入同名函数后使用，不再直接调用全局的 `setTimeout`、`clearTimeout`、`setInterval`、`clearInterval`。

#### 正常流程

##### SC-01 冻结时钟下真实 CLI 正常启动且迁移模块逐个加载成功

- 对应规格：SPEC-01（写法统一后的装载面：显式导入与撤注入并存落地后无重复声明等语法错误）。
- 前置数据：内存卷临时项目目录（lite-fs exclude 透传真实仓库源码与 litenvi 安装源）；lite-timer 时钟先于 CLI 启动冻结（与 cron 系页面用例同序）。
- 入口操作：lite 进程内真实 `atb --help`（模拟 Agent 宿主终端发起，bin 分区入口）；随后测试进程内逐个 `await import()` 迁移文件（scheduler、codex-adapter、cron-tasks、beta-apple、beta-flow、confirm-store、case-run、case-coverage、perf-log、test-rerun、scheduled-release；server.mjs 模块顶层无条件 listen，不进本清单，其加载由 serve 启动类用例经真实入口覆盖）。
- 预期：CLI 退出码 0、输出含用法说明、自行退出不依赖真实时间推进；每个迁移模块导入不抛错（重复声明、语法错误会在这里爆出），且抽查的具名导出（如 cron-tasks 的 `i_ensureCronLoop`、scheduled-release 的 `i_scheduledReleaseTick`）存在——证明加载到的是真实模块。
- 独立观测：子进程退出码与 stdout；逐模块的 import Promise 与导出成员。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/timer-explicit-import-req-20261212-004.test.mjs",
  "method": "testTimerExplicitImportCliBootsUnderFrozenClock"
}
```

### SPEC-02 线上行为不变

线上行为不变：没有 mock 时 `lite-timer` 原样转发原生定时器，所有定时逻辑的间隔、顺序、清除行为与改动前一致。

#### 正常流程

##### SC-02 迁移回归：受影响的既有用例在「虚拟时钟」与「未 mock 透传」两种形态下保持绿

- 对应规格：SPEC-02（行为不变的主要证据是受影响既有用例不改断言照常通过，见「用例统计」的完整清单）。
- 虚拟时钟形态：cron 系用例冻结 / 推进 lite-timer 时钟驱动 cron-tasks 到期判定（撤注入后由源码显式导入承接），代表证据为定时运行触发用例——冻结时钟下到期不提前触发、拨动后才运行并落账本：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs",
  "method": "test_SC_CR_01_空闲时到期触发执行npm_test并落账本"
}
```

- 未 mock 透传形态：不冻结时钟的用例里迁移模块定时器保持原生行为（重跑看门狗、提交锁轮询等），代表证据为全量测试重跑用例：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs",
  "method": "testDevRerunStillFailsAfterTwoRounds"
}
```

- 说明：本条不新增断言，是既有用例的回归口径汇总；两处引用是与 SPEC-02 对应的代表用例定位，完整清单逐个执行的结果记入 test-report 与 design.md 实施记录。

### SPEC-03 用带新规则的插件版本跑 lint 无报错

本单完成后，用带新规则的插件版本跑 `npm run lint`，Node 一侧没有“直接调用全局定时器”的报错。

豁免专用用例：新规则（atb-eslint-plugin REQ-20261211-001）尚在并行开发、未发版，本单不改 package.json 依赖版本、无法把该验收做成常驻用例；本轮如插件工作区已有实现则以仓库外临时 ESLint 配置做一次只读验证并把结果记入 design.md 实施记录，正式核验待规则发版后补跑 `npm run lint`。

### SPEC-04 不升级插件的依赖版本

本单不升级插件的依赖版本（升级在迁移验收通过之后单独做），所以验收第 3 条用临时方式验证：在不改 `package.json` 的前提下临时装入带新规则的插件跑一次 lint。

豁免专用用例：属护栏口径——package.json / package-lock.json 在本单零改动由提交差异直接可见，依赖登记一致性另有 config 分区守护用例（`scripts/tests/config/package.test.mjs`）覆盖，不为「没有发生改动」新增护栏用例。
