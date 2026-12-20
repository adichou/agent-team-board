# 设计 — REQ-20261212-004 Node 一侧源码直接调用全局定时器的写法迁移到 lite-timer，为升级 lint 规则做准备

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

配套的 lint 规则（atb-eslint-plugin REQ-20261211-001）发版后，`npm run lint` 会报出 Node 一侧所有「直接调用全局 setTimeout / clearTimeout / setInterval / clearInterval」的位置。本单先把仓库里这一类调用统一改成从 `litenvi-node/lite-timer.mjs` 显式导入同名函数（lite-timer 没被测试 mock 时原样转发原生定时器，线上行为不变），同时按人工确认的「选甲」口径撤掉测试侧所有往源码头部注入 lite-timer 导入的模块加载钩子——显式导入与注入并存会因重复声明直接报语法错误，所以两者必须同一次改。

README「需要先定的问题」已由人工确认（2026-12-17）：**选甲**——全部源码只有一种写法，规则不提供按文件豁免。该决定与范围修正（撤钩子不限点名文件、按实际搜索列全）已写入本工作区的条目 README，无需再补。

**开源选型（REQ-20260909-015）**：本单不引入任何新的开源库——litenvi-node 已是仓库声明的依赖（1.2.0，MIT），本单只是把调用面接到它已有的 lite-timer 门面上，无自研、无复制源码，不需要 licenses.md。

## 现状盘点（2026-12-17 复核，逐处核对）

对 `scripts/atb.mjs`、`scripts/server.mjs`、`scripts/lib/` 做了文本搜索并逐处核对（README 的盘点是 2026-12-12 做的，与当前代码有三处出入，见「与旧盘点的差异」）。

### 源码侧定时器调用（17 个文件，51 处）

| 文件 | setTimeout | clearTimeout | setInterval | clearInterval | 现状 | 本单处理 |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| scripts/atb.mjs | 1（f_sleepMs） | 0 | 0 | 0 | 已显式导入 `setTimeout` | 不改 |
| scripts/lib/git-flow.mjs | 1（提交锁轮询） | 0 | 0 | 0 | 已显式导入 `setTimeout` | 不改 |
| scripts/lib/refine-verification.mjs | 1 | 1 | 0 | 0 | 已显式导入 `setTimeout, clearTimeout` | 不改 |
| scripts/lib/build-publish.mjs | 1 | 1 | 0 | 0 | 已显式导入 `setTimeout, clearTimeout`（旧盘点归「两者皆无」，已过时） | 不改 |
| scripts/server.mjs | 4（确认进度节流、轮询空闲补做、关停强退、关停等待） | 1 | 0 | 0 | 无导入，deferred-mergeback 用例经钩子注入 | 加 `setTimeout, clearTimeout, Date` |
| scripts/lib/scheduler.mjs | 5 | 5 | 0 | 0 | 无导入，dispatch-world 钩子注入 | 加 `setTimeout, clearTimeout` |
| scripts/lib/codex-adapter.mjs | 3（取消宽限、超时中断、settle 轮询） | 2 | 0 | 0 | 无导入，dispatch-world 钩子注入 | 加 `setTimeout, clearTimeout` |
| scripts/lib/cron-tasks.mjs | 4（lint 段、测试段、空闲补做循环、常驻补做定时器） | 4 | 0 | 0 | 无导入，40+ 用例钩子注入 | 加 `setTimeout, clearTimeout, Date` |
| scripts/lib/beta-apple.mjs | 2（f_sleep、子进程看门狗） | 2 | 0 | 0 | 两者皆无 | 加 `setTimeout, clearTimeout` |
| scripts/lib/beta-flow.mjs | 1（f_sleep） | 0 | 0 | 0 | 两者皆无 | 加 `setTimeout` |
| scripts/lib/confirm-store.mjs | 1（核验子进程看门狗） | 2 | 0 | 0 | 两者皆无 | 加 `setTimeout, clearTimeout` |
| scripts/lib/case-run.mjs | 1（deps.timers 兜底） | 1 | 0 | 0 | 两者皆无 | 加 `setTimeout, clearTimeout` |
| scripts/lib/case-coverage.mjs | 1（deps.timers 兜底） | 1 | 0 | 0 | 无定时器导入，coverage-date 用例注入 `Date` | 加 `setTimeout, clearTimeout, Date` |
| scripts/lib/build-publish.mjs | — | — | — | — | 已迁移 | 不改 |
| scripts/lib/perf-log.mjs | 0 | 0 | 1（阻塞心跳，常驻、不清除） | 0 | 两者皆无 | 加 `setInterval` |
| scripts/lib/test-rerun.mjs | 1（重跑看门狗；旧盘点漏了这个文件） | 1 | 0 | 0 | 两者皆无 | 加 `setTimeout, clearTimeout` |
| scripts/lib/scheduled-release.mjs | 0 | 0 | 0 | 0 | 无定时器调用，只有 Date（f_PROCESS_START_MS 等）；scheduled-release 用例经钩子注入 | 加 `Date` |
| scripts/lib/development-testing.mjs | 0 | 0 | 0 | 0 | 只在适配器 requiredEntries 清单里列了 lite-timer.mjs，不是调用 | 不改 |

合计迁移 12 个文件、新增 12 条显式导入语句；4 个文件此前已迁移、保持不动。`bin/`、`hooks/`、`commands/`、`scripts/` 根层（state-guard.mjs 等）搜索无定时器调用；`scripts/web` 是浏览器代码，按规格不在本单范围。

逐处核对说明：51 处全部是全局定时器调用，没有同名自定义函数遮蔽。两处需要解释——`case-run.mjs` / `case-coverage.mjs` 的调用在 `deps.timers` 兜底默认值里（`deps.timers || { set: (fn, ms) => setTimeout(fn, ms), … }`），调用形态仍是裸名全局调用，迁移后兜底默认值改走 lite-timer，测试传入替身的路径不变。

### 测试侧注入钩子（48 个文件）

「往源码头部注入 lite-timer 导入」的钩子按 `node:module` register 逐文件搜索，目标与处理：

| 钩子所在文件 | 注入目标 | 注入内容 | 处理 |
| ---- | ---- | ---- | ---- |
| scripts/tests/ui/tasks/ 下 41 个 cron-*.test.mjs | scripts/lib/cron-tasks.mjs | `{ setTimeout, clearTimeout, setInterval, clearInterval, Date }`（cron-tick-idle、cron-tick-log、cron-skip-reason、cron-idle-catchup-stop 四个文件是「计数壳」变体：注入模块里包一层触发计数） | 删 register 导入、模块常量、注入串与 register 调用；保留 liteTimer 导入与 t_mock / t_advanceMs 时序代码；同步修订头注与用例注释里的「注入」措辞 |
| scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs | cron-tasks.mjs | 同上 | 同上 |
| scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs | cron-tasks.mjs + scripts/server.mjs | 同上 | 只删注入（两处）与随之不再需要的常量（f_CRON_MODULE / f_SERVER_MODULE / f_TIMER_PREPEND / register 导入）；t_mock / t_advanceMs / i_driveServeTicks 等待驱动代码原样保留（REQ-20261217-008 边界：它自己写的等待循环本单不动） |
| scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs、scheduled-release-auto-create-req-20261210-013.test.mjs、scheduled-release-skip-reason-bug-20261212-005.test.mjs | scripts/lib/scheduled-release.mjs | `{ setTimeout, clearTimeout, setInterval, clearInterval, Date }` | 同 cron 系（该模块实际只用 Date） |
| scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs | scripts/lib/case-coverage.mjs | `{ Date }` | 同上 |
| scripts/tests/lib/dispatch-world.mjs | scripts/lib/scheduler.mjs + scripts/lib/codex-adapter.mjs | 同一 prepend 里两条导入：`{ liteProcess as process }`（进程遮蔽）+ `{ setTimeout, clearTimeout, setInterval, clearInterval, Date }`（定时器遮蔽） | 只删 lite-timer 那一行；`liteProcess as process` 遮蔽保留（见「Date 与 process 口径」）；f_timerPrepend 更名 f_processPrepend、注释同步 |

搜索到 `from 'node:module'` 的测试文件共 52 个，其中 4 个不是本单范围、不动：`scripts/tests/config/eslint.config.test.mjs`（lite-timer 只作为 lint 规则探针的输入样例，不是注入）；`scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs`、`serve-guard-slow-load-bug-20261217-005.test.mjs`、`scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs`（BUG-20261217-005 的加载延迟钩子，注入的是 setImmediate 延迟，不含 lite-timer 导入）。`scripts/tests/lib/lite-board.mjs`、`serve-clock.mjs` 只是 lite-timer 的消费方（serve 启动等待的探测与推进），没有注入，且属 REQ-20261217-008 重做范围，本单一律不动。

## 方案

### 改法

1. **源码侧**：每个迁移文件在 litenvi 导入区加一行显式导入，只导入该文件实际用到的绑定（不多导未用的）：
   - `import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs'`（scheduler、codex-adapter、beta-apple、beta-flow、confirm-store、case-run、test-rerun）
   - `import { setTimeout, clearTimeout, Date } from 'litenvi-node/lite-timer.mjs'`（server.mjs、cron-tasks、case-coverage）
   - `import { setInterval } from 'litenvi-node/lite-timer.mjs'`（perf-log，心跳从不清除，无需 clearInterval）
   - `import { Date } from 'litenvi-node/lite-timer.mjs'`（scheduled-release，无定时器调用）
   导入位置与既有显式导入文件一致（放在 litenvi 门面导入区）。不改任何定时逻辑的间隔、顺序、清除行为——只换绑定来源。
2. **注释同步**：`cron-tasks.mjs` 文件头「定时器与时钟一律使用裸 …（REQ-20261208-006 定下的做法）」段改写为新口径（显式导入，REQ-20261212-004 起）；`scheduled-release.mjs` 文件头同款段落同步改写；撤钩子的 48 个测试文件里描述注入机制的头注与用例注释逐处改为如实描述（模块显式导入，测试只 t_mock / t_advanceMs）。
3. **测试侧**：按上表撤掉 48 个文件里的注入（register 导入、目标模块常量、注入串、register 调用），保留 liteTimer 导入与全部 t_mock / t_advanceMs / 驱动等待代码。
4. **新增一个用例文件**：`scripts/tests/bin/tasks/timer-explicit-import-req-20261212-004.test.mjs`（bin 分区，lite 进程内真实 atb CLI 为入口），两条用例：
   - SC-01：冻结 lite-timer 时钟后，进程内真实 `atb --help` 正常启动退出（退出码 0、输出用法）——atb 链上已迁移模块（confirm-store、git-flow、test-rerun 等）在显式导入形态下加载无误、冻结时钟不阻塞 CLI。
   - SC-02：逐个动态导入本单迁移的 12 个 lib 模块，全部加载成功——防「重复声明」类语法事故（曾发生注入串插到 shebang 前把 server.mjs 改成语法错误的同类风险）。`server.mjs` 不进这份清单：它模块顶层无条件 `server.listen` 并注册信号处理器，在测试进程里导入会占端口，它的加载由 serve 启动类用例（serve-boot-frozen-clock 等，在本单受影响回归清单里）经真实入口覆盖。
5. **README 规格**：`### 规格` 四项加 `SPEC-01～SPEC-04` 编号（分析侧补稳定编号，文字不改），用例文档按同编号逐项映射；`### 盘点（2026-12-12）` 表后补一段「2026-12-17 复核」说明（差异见下），以 design.md 为细账。

### Date 与 process 口径（本单关键决定）

- **定时器四个函数**：全部迁移文件显式导入（规格 1 的主体）。
- **Date 分两档**：
  - **显式导入 Date**：cron-tasks.mjs、case-coverage.mjs、scheduled-release.mjs——判定依据是「既有用例确实经 lite-timer 控制这个模块的时钟」：41 个 cron 用例冻结/推进时钟驱动 cron-tasks 的到期判定（cron 表达式算下一个到点用的是 Date.now），coverage-date 用例给 case-coverage 注入 Date，scheduled-release 三个用例给该模块注入的绑定里也有 Date。这些模块不导入 Date，用例会退回「定时器在虚拟时钟、Date 在真实时钟」的混线状态，断言会错。
  - **保持裸 Date（原生）**：scheduler.mjs、codex-adapter.mjs、server.mjs 及其余迁移文件。仓库既有显式导入先例（atb.mjs、git-flow、refine-verification、build-publish 都用裸 Date，不从 lite-timer 导入）。**server.mjs 曾计划随定时器一起导入 Date（最初分析），实施中改为不导入**，实证依据：健康接口把 `startedAt`（进程启动时刻）与磁盘代码 mtime（恒为真实时间）比较判断「版本过旧自动重启」，若 startedAt 落到虚拟时钟，冻结时钟的 serve 用例里每个正常服务都会被误判为过旧、走进自动重启分支并挂在冻结的重试等待上（serve-boot-frozen-clock-bug-20261211-009 EXPECT-02 由此挂死，见实施记录）。deferred-mergeback 用例注入期对 server.mjs 一并注入 Date 的原因（「独立补做定时器落在哪个模块由开发决定」）在迁移后不再成立：补做定时器落在 cron-tasks.mjs（显式导入，虚拟时钟可控），server.mjs 的定时器（轮询触发的 0ms 延迟、确认进度节流、关停等待）都不依赖虚拟 Date。回归验证：deferred-mergeback、serve-boot 两用例、serve 系全部通过。
  - 线上行为两种形态都成立：lite-timer 未 t_mock 时 Date 是透传原生的 Proxy（now / 无参构造 / Date() 转发原生，其余静态面原样）。
  - 注入撤掉后「globalThis.Date 即真实时钟」在全仓库成立，不再有遮蔽例外。
- **process 不在导入范围**：dispatch-world 钩子的 prepend 里还有一条 `import { liteProcess as process }`（把 scheduler / codex-adapter 的裸 `process.kill` / `process.env` 遮蔽到虚拟进程面）。它不是 lite-timer 导入、不与本单显式导入冲突，删掉会让这两个模块的存活探测落到真实 OS 进程表（测试行为变化、有误伤风险），所以保留——撤的范围严格限定在 lite-timer 导入的注入。

### 与旧盘点的差异（README 盘点表已过时的三处）

1. build-publish.mjs 已在 2026-12-12 之后完成显式导入（旧表归「两者皆无」），本单不动它。
2. test-rerun.mjs（旧盘点不存在，REQ-20261215-001 / REQ-20261214-007 引入）有 2 处看门狗调用，属「两者皆无」，本单迁移。
3. server.mjs 不是「既没导入也没注入」——deferred-mergeback-server-timer 用例对它注入（README 已在范围修正里预告，本次复核确认）；另外 scheduler / codex-adapter 的注入器是 dispatch-world 共享装配，唯一消费方是 report-coverage-prompt 用例，且从不 mock——撤掉后无用例受影响，但仍按选甲一并迁移源码、撤掉钩子。

### 受影响的既有用例（改完必须保持绿）

迁移与撤钩子影响的是「这些用例的时钟装配方式」，不改断言。按被改模块反查调用方，全部受影响用例清单：

- **cron-tasks.mjs（显式导入 + 撤 42 处注入）**：ui/tasks/cron-*.test.mjs 41 个文件全部用例 + bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs。它们的 t_mock / t_advanceMs 装配不变，时钟控制从「注入遮蔽」变为「源码显式导入」，行为应逐位一致。
- **server.mjs（显式导入 + 撤 1 处注入）**：bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs；另 serve-boot-frozen-clock（ui/board 008、bin/tasks 009）、serve-assembly-slow-load、serve-guard-slow-load、serve-beta-mode、serve-command-module-mode、serve-probe-recovery、closeout-timeout 等经 serve/CLI 链加载 server.mjs 的用例——它们不注入 server.mjs，此前 server.mjs 的定时器在它们的冻结时钟下是原生的，迁移后变成跟随 lite-timer（未 mock 的用例仍透传，行为一致；008 / 009 冻结时钟下 server.mjs 的定时器从「真实」变「虚拟」，这两例冻结在 serve 启动等待窗口内、server.mjs 自身定时器无到期断言，行为不受影响——回归验证）。
- **scheduled-release.mjs（显式导入 Date + 撤 3 处注入）**：ui/build/scheduled-release-skip、scheduled-release-auto-create、scheduled-release-skip-reason 三文件。
- **case-coverage.mjs（显式导入 + 撤 1 处注入）**：ui/requirements/coverage-report-date-req-20261110-001.test.mjs。
- **scheduler.mjs / codex-adapter.mjs（显式导入 + 撤 dispatch-world 注入的 lite-timer 行）**：ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs（i_installDispatchHook 唯一调用方，不 mock 时钟，透传形态不变）。
- **其余迁移文件（beta-apple、beta-flow、confirm-store、case-run、perf-log、test-rerun）此前无注入、无 mock**：消费它们的既有用例（serve-beta-mode、confirms-legacy-cache、test-runner-selection、dev-loop-fulltest-rerun、dev-loop-rerun-pass、dev-loop-fulltest-pretest-fail、refine-verification、refine-autocommit 等）看到的定时器从未被虚拟化，迁移后未 mock 仍透传原生，行为零变化——抽代表进回归清单（dev-loop-fulltest-rerun 覆盖 test-rerun 看门狗路径、refine-verification / refine-autocommit 覆盖提交锁轮询、confirms-legacy-cache 覆盖 confirm-store、serve-beta-mode 覆盖 beta-flow / beta-apple 装载、test-runner-selection 覆盖 case-run）。

不跑全量 `npm test`（仓库有一个会外溢真实环境的用例，REQ-20261217-008 在修）；上表文件逐个跑。

### 风险与边界

- **并存即语法错误**：显式导入落地前必须先（同一次改动里）撤掉对应注入，否则 48 个用例文件加载即崩——落地顺序：源码加导入与测试撤钩子在同一批编辑里完成后才跑测试。
- **漏撤钩子的兜底**：报告前用文本搜索复核「测试文件里不再有 `register(` 拼 lite-timer 导入的形态」「源码 lib/ server.mjs 里不再有裸 setTimeout( 等调用」，两把尺子都过零命中才算干净。
- **REQ-20261217-008 边界**：不改 lite-board.mjs / serve-clock.mjs 的等待逻辑，不动 deferred-mergeback 用例自己的等待循环与 t_mock 驱动；只撤注入与随之不再需要的常量。
- **验收第 3 条（用带新规则的插件版本跑 lint）**：规则尚在并行开发未发版，本轮不改 package.json。插件仓库（/Users/adichou/Documents/src/atb-eslint-plugin，dev 分支）已有实现（提交 7332b31），已按「不改依赖」前提用仓库外临时 ESLint 配置指向该源码完成只读验证，结果见实施记录；插件发版升级后由人工再跑一次 `npm run lint` 正式确认。
- **不升级 atb-eslint-plugin 版本、不跑全量 npm test、不启停看板服务进程、不手工 git commit**（收口提交由 report 后系统完成）。

## 实施记录（2026-12-17，zcode-timers-explicit-import）

### 改了什么

- **源码侧（12 个文件加显式导入）**：`scripts/server.mjs`、`scripts/lib/` 下 scheduler、codex-adapter、cron-tasks、beta-apple、beta-flow、confirm-store、case-run、case-coverage、perf-log（仅 setInterval）、test-rerun、scheduled-release（仅 Date）共 11 个 lib 模块 + server.mjs；cron-tasks.mjs 与 scheduled-release.mjs 的文件头「裸名 + 注入」约定段落改写为新口径。atb.mjs、git-flow、refine-verification、build-publish 四个文件此前已显式导入，未改。51 处调用逐处核对均为全局调用；迁移只换绑定来源，定时逻辑的间隔、顺序、清除行为零改动。
- **测试侧（48 个文件撤注入 + 1 个新增）**：42 个 cron 系用例（41 个 ui/tasks/cron-*.test.mjs + bin/tasks/cron-shutdown-paths）对 cron-tasks.mjs 的注入、deferred-mergeback 对 cron-tasks + server.mjs 的注入、3 个 scheduled-release 用例与 coverage-report-date 对 scheduled-release.mjs / case-coverage.mjs 的注入全部撤掉（register 导入、目标常量、注入串、register 调用）；dispatch-world.mjs 只撤 prepend 里的 lite-timer 导入行，`liteProcess as process` 进程遮蔽保留（重命名 f_processPrepend）。保留全部 t_mock / t_advanceMs / 驱动等待代码。相关头注与用例注释里「注入遮蔽」措辞逐处改为显式导入口径；out-of-scope 的 serve 慢加载三文件（setImmediate 钩子，非 lite-timer 注入）只修了提及旧机制的注释。
- **新增护栏用例**：`scripts/tests/bin/tasks/timer-explicit-import-req-20261212-004.test.mjs`（SC-01：冻结时钟下真实 atb CLI 启动 + 11 个迁移模块逐个动态导入并抽查具名导出）。

### 两处既有用例的装配适配（断言未改）

1. **cron-manual-dev-mergeback SC-MD-05**：该用例冻结 lite-timer 时钟且不推进，此前的「看板轮询触发空闲补做」依赖 server.mjs 定时器未被注入时的原生 0ms 延迟；迁移后该延迟落到虚拟时钟，冻结下不再自走。在落终态后补一行 `t_advanceMs(5000)` 驱动（断言口径不变，仍以工作区记录删除与 dev 前进为最终事实）。
2. **cron-tick-idle 与 cron-idle-catchup-stop 的触发计数**：两用例的「拨快一小时触发 ≤10 次」断言原经注入计数壳（`__cronTimerFires`）观测。cron-tick-idle 改经 ticks.log 逐次留痕计数——每次到期检查恰写一行（BUG-20261211-005 载体），对「到期检查不再按固定间隔空转」这一被测行为是同强度的观察，断言保持绿。cron-idle-catchup-stop 的断言还兼看「补做定时器停表」，**ticks.log 观察不到补做循环自身的空转**，需要 litenvi-node 的 `t_pendingCount()`——该接口上游仓库已实现但**未随 1.2.0 发版**（声明依赖无此能力，本单不改依赖），已按流程声明 hold 待人工决策（见下）。

### 验证结果（真实命令与退出码）

- `npm run lint`：0 错误 0 警告（eslint . --max-warnings 0，退出码 0）。
- 受影响用例回归（node --test <文件>，全部退出码 0）：新增护栏用例 1/1 绿；cron 系 41 个注入用例文件 + cron-shutdown-paths 共 14 批全绿（含 cron-run-trigger 30 例、stage 系 30 例、manual-dev/two-step 14 例、rerun/failure 系 15 例、auto-bug/ai-banner 20 例、slow-case/line 系 20 例、tasks-result 14 例、duration/coverage/dispatch-history 41 例、tick/skip/shutdown 9 例）；scheduled-release 3 文件 + coverage-report-date 10 例全绿；report-coverage-prompt + deferred-mergeback 2/2 绿（后者是 server.mjs + cron-tasks 双模块虚拟时钟的端到端验证）；serve 系（boot 008/009、assembly/guard slow-load、beta-mode、command-module-mode、probe-recovery）24 例全绿；closeout-timeout、confirms-legacy-cache、test-runner-selection 16 例全绿；dev-loop 系 7 例全绿；refine-verification + refine-autocommit 43 例全绿。合计约 250+ 用例通过。
- **遗留红灯（hold 原因）**：cron-idle-catchup-stop-bug-20261212-008 的 `t_pendingCount` 断言在声明依赖（litenvi-node 1.2.0）上不存在该接口，用例失败——属上游能力缺口，不属本单实现缺陷。

### 验收第 3 条的临时验证（不改 package.json）

插件仓库 dev 分支已有新规则实现（提交 7332b31，`atb/no-blacklist-module-imports` 增加全局定时器直接调用检查）。用仓库外临时 ESLint 配置（选项与仓库 eslint.config.mjs 逐字一致，仅插件解析到插件仓库源码）对本仓库 Node 一侧 91 个文件做只读 lint：**迁移后 globalTimer 报错 0 条、其他错误 0 条**；同一配置对迁移前基线（c3bd2f1e）跑出 **43 条 globalTimer 报错**（cron-tasks、scheduler、server、beta-apple、test-rerun 等文件），证明规则真实命中、迁移后清零。验收第 3 条的实质已满足；插件发版、本仓库升级依赖后由人工跑正式 `npm run lint` 复核一遍即可（本单不动依赖版本）。

### 待人工决策（已声明 hold）

cron-idle-catchup-stop-bug-20261212-008 预期 3 的「补做定时器停表不再自排」断言：撤注入计数壳后，在声明依赖上没有同强度观察通道（上游 t_pendingCount 已实现未发版）。候选：改写为 ticks.log 计数（接受该回归点暂不被直接观察，记入未覆盖范围，上游发版后另立单补强）／等 litenvi-node 发版升级依赖后再完成本单收口／交回分析重新设计观察通道。详见 hold 记录。

### hold 答复与本轮分析修订（2026-12-17，refine-2）

人工已在 hold-answers.md 答复两项决策，本轮分析据此完成修订：

1. **停表断言上界（hold q1）**：断言保留、不弱化，继续经 `liteTimer.t_pendingCount()` 观察；上界（原估算 ≤2）改为有实测依据的值，且查清常驻定时器来源写进用例说明。本轮在本地链接现场实测：停表后虚拟时钟上稳定剩 3 个与补做无关的常驻句柄——①perf-log 阻塞心跳（server.mjs 启动顶层的 1 秒 setInterval，常驻不清除）、②派发执行器取单循环（server.mjs 启动恢复核对建即 `s.start()`，scheduler.mjs 按 ATB_TICK_MS 缺省 4 秒自排）、③cron 到期检查自排句柄（`i_ensureCronLoop` 按下一到点时刻自排）；不播种延后标记的对照运行停表后同样剩 3，再推进 24 小时计数不变。上界改为 ≤3、三个来源写进用例预期 3，修订后单跑通过。
2. **依赖缺口（hold q2，候选 B 变体）**：npm 正式版 litenvi-node 1.2.0 无 `t_pendingCount`（上游 REQ-20261217-002 已实现未发版）；人工授权本单本地链接（`npm install --no-save ../litenvi-node`，package.json 与锁文件核实不变）验证收口。未做本地链接的环境跑该用例会红，已在 README 与 test-cases.md 记为人工授权的已知缺口（先例：BUG-20261212-008 SC-06）；上游发版后按登记步骤升级依赖即消除。

**范围补充落地（README「范围补充：测试代码里的裸 setImmediate」）**：5 个文件 9 例「让路排空」改为 `expect.poll` 等可观察条件——正向条件直接轮询业务信号（重跑进程结束数、运行账本状态、确认记录状态）；守「不可发生的变化」的负向守卫每轮尝试先做一次真实往返（ui 文件经真实回环 socket 请求一次定时任务列表、refine-autocommit 经虚拟子进程完整执行一次只读 `atb show`）再核对不变式。让路通道不用原生环境模块（测试文件禁导入 node:fs 等，实测 eslint 黑名单规则拦截后改用上述真实往返）。逐例清单见 test-cases.md。

**本轮验证结果（真实命令）**：6 个改动测试文件逐个 `node --test` 单跑合计 34 例 0 失败；6 文件 eslint 0 错误 0 警告；全仓 `npm run lint` 0 错误 0 警告（本地链接现场，只读执行）。本轮只改条目文档与测试文件，未动业务源码；开发阶段的业务源码改动已随 c3bd2f1e7（收口）与 fd14848b5（停放现场）留在分支历史里，工作区没有未提交的业务源码停放改动。本轮未重新跑既有受影响回归清单（迁移验证结果见上方实施记录，本轮改动不触及时钟装配与断言）。

### 合并收口轮（2026-12-17，zcode-timers-explicit-import-2）

认领工作区把 `fix-timer` 分支（REQ-20261217-008 已合回的看板装配等待重做）合并进来后收尾本单。合并大部分自动完成，1 个文件冲突，人工授权本地链接后重跑了全部关联用例。以下为实测记录。

**冲突怎么解决的**：冲突文件 `scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs`，两单改的是同一文件的不同位置，两个方向都保留——

- REQ-004（本单）：删掉文件头部给 `cron-tasks.mjs` / `server.mjs` 注入 lite-timer 导入的 `register` 钩子（`register` 导入、`f_CRON_MODULE` / `f_SERVER_MODULE` / `f_TIMER_PREPEND` 常量与注册调用整体移除），源码已显式导入，钩子不再需要；头注里「时钟边界经注入」一段改回显式导入的描述。
- REQ-008：`f_startBoard` 里的等待改为共享装配 `i_ensureServer`（真实时钟下 spawn `atb serve`、纯等退出后把时钟冻结回用例起点）；自写的 60 拍拨动循环、`f_freePort` 端口预留、`f_REPO` / `f_LITENVI_ROOT` exclude 常量随共享装配退役，夹具播种移进 `setup()` 回调。

自动合并已把函数体按 REQ-008 版本合成，唯一冲突区是头注两段与两条导入（`register`、`fileURLToPath` 都已无消费方，一并删除）。合成后 `git add` 标记解决，合并不手工提交（合并提交与收口提交由系统在 report 时完成）。

**另外两个重叠文件的核对结论**（自动合并结果逐行对照两侧差异，均语义正确）：

- `serve-assembly-slow-load-bug-20261217-005.test.mjs`（bin/tasks）：REQ-008 的等待重做（守护竞赛、`f_guarded`、`f_GUARD_MS` 退役，`i_waitForServeClose(cli)` 新契约）与 REQ-004 的注释更正（「与 cron-shutdown-paths 的时钟遮蔽注入同机制」→「只在模块边界加观测，不注入任何业务绑定」）同时保留，无旧机制残留。
- `serve-assembly-slow-load-bug-20261217-005.test.mjs`（ui/board）：本单未改过该文件，合并结果与 fix-timer 版本逐字一致。
- `cron-shutdown-paths-bug-20261204-006.test.mjs`：REQ-004 的撤注入（register 导入、注入串删除，头注改显式导入）与 REQ-008 的 `i_waitForServeClose(cli)` 单参调用同时保留。

**残留扫描（收口前复核）**：`scripts/tests` 下不再有往源码注入 lite-timer 导入的 `register` 钩子——现存 4 个含 `register(` 的文件都在范围外且按设计保留（3 个 BUG-20261217-005 慢加载钩子注入的是事件循环轮转，不含 lite-timer 导入；`dispatch-world.mjs` 的 prepend 只剩 `liteProcess as process` 进程遮蔽）。测试代码无裸 `setTimeout` / `setInterval` / `setImmediate` 调用（文本搜索命中均为命令替身回包字符串、ESLint 规则探针样例或上述范围外钩子）。已删除入口 `i_driveServeTicks`、`f_waitForServeClose`、`ATB_SERVE_BOOT_REAL_BUDGET_MS`、`__cronTimerFires` 全仓 0 命中。另补漏 1 处：`scheduled-release-auto-create` 用例注释残留「注入模块遮蔽绑定」措辞，已改为显式导入口径（只改注释，断言不动）。

**本地链接（hold q2 授权）**：工作区执行 `npm install --no-save /Users/adichou/Documents/src/litenvi-node`，`node_modules/litenvi-node` 变为指向本地仓库的符号链接，`t_pendingCount` 可用；`package.json` 与 `package-lock.json` 经 `git status` 核实逐字节未变。

**lint 实测**：`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告，退出码 0（本地链接现场）。

**用例实跑（node --test，全部 0 失败）**：

- 单跑 26 个文件合计 119 例：守护用例 1、deferred-mergeback（冲突合成版）1、6 个修订文件 34（cron-idle-catchup-stop 1、cron-rerun-paths 4、cron-rerun-timeout 1、dev-loop-fulltest-rerun 3、refine-autocommit 12、confirm-multi-instance 13）；serve 系 8 个文件 21（boot 008/009 各 2、assembly-slow-load bin/ui 各 1、guard-slow-load 1、beta-mode 9、command-module-mode 4、probe-recovery 2）；cron-shutdown-paths 3；closeout-timeout 2；scheduled-release 3 文件 6；coverage-report-date 4；report-coverage-prompt 1；refine-verification 31；confirms-legacy-cache 3；test-runner-selection 11。
- cron 系 48 个文件 11 批并行合计 234 例全绿（ui/tasks 现存全部 cron 文件，比分析轮的 41 个多 7 个——fix-timer 同步带来的新文件一并覆盖）。
- 关键五文件并行一轮（守护、deferred-mergeback、cron-idle-catchup-stop、serve-boot-009、confirm-multi-instance）18 例全绿。

**已知缺口（人工授权，先例 BUG-20261212-008 SC-06）**：npm 正式版 litenvi-node 1.2.0 没有 `t_pendingCount`，未做本地链接的环境（CI、其他机器）跑 `cron-idle-catchup-stop-bug-20261212-008` 预期 3 会红；上游发版、本仓库按登记步骤升级依赖后消除。

### 合回前验证失败的排查与结论（2026-12-17，zcode-timers-explicit-import-2）

人工在主仓重试 report 时，收口挂起在「合回前验证失败（2 条）」，原文：

> 合回前验证失败：关联用例未通过（2 条）：SC-CR-01 空闲时到期触发执行npm test并落账本；SC-07 重跑两轮仍失败按失败留痕并写明轮次；运行账本应落盘；期望 true，实际 ~

**排查结论**：两条用例本体没有问题，失败不是本单改动引起的——验证留痕（主仓 `runtime/commits/verification/REQ-20261212-004/` 最新一轮 4 条记录）显示 lint 与守护用例通过、两条失败命令正是逐文件过滤单跑（`node --test --test-name-pattern`）；同样的过滤命令在工作区复跑双绿，与 litenvi 版本无关。真实差异是**调用方环境**：命令行跑 report 时带 `ATB_DIR`（终端自托管场景必需；经看板面板发起的合回重试不带这个变量），验证子进程按 `{...process.env}` 原样继承，而 `scripts/lib/core-base.mjs` 的 `i_dataDirFrom` 首行 `if (process.env.ATB_DIR) return …` 无条件短路——被测 CLI / serve 在内存夹具世界里把板根解析到主仓真实板目录而不是夹具卷。带 `ATB_DIR` 精确复现两条失败且逐字一致（SC-07：`loop next` 找不到夹具 planned 条目，「装配：上报周期应成功」expected true、actual ~；SC-CR-01：运行账本 15 秒不落盘 Expected 1 Received 0）。排查同时确认主仓真实看板未被写入（runs/tasks 最后修改时间均早于验证时刻，runs 里的「夜间全量测试」字样是主仓自身夜间测试的 TAP 输出带进来的用例名）。

**归属**：该缺陷是验证器把调用方环境原样带进被测世界，属产品侧独立问题，已单独登记 **BUG-20261217-026**，在其自己的条目里按先红后绿修复；本单不改验证器（生产源码改动超出本单「定时器迁移 + 测试修订」口径，本轮曾试行的验证器改动已撤回，`scripts/lib` 与停放提交 88a284e38 逐字一致）。本单合回重试经看板面板发起（不带 ATB_DIR），不会复现该失败。

**两种依赖环境的实测（真实命令与退出码，本单的有效验证证据）**：

- npm 版 1.2.0（工作区裸 `npm install` 恢复，清单与锁文件零改动）：lint 0 错 0 警；cron-run-trigger 10/10、dev-loop-fulltest-rerun 3/3、timer-explicit-import 1/1、cron-rerun-paths 4/4、cron-rerun-timeout 1/1、refine-autocommit 12/12、confirm-multi-instance 13/13；cron-idle-catchup-stop 1 红——`liteTimer.t_pendingCount is not a function`，即人工授权缺口本身（该文件其余断言未执行到后续轮次，红因唯一）。
- 本地链接（`npm install --no-save /Users/adichou/Documents/src/litenvi-node`，清单与锁文件零改动）：lint 0 错 0 警；上述文件全部通过且 cron-idle-catchup-stop 1/1 绿。
- 未发版接口使用面复核：本单测试代码仅 `cron-idle-catchup-stop` 预期 3 用 `t_pendingCount`，其余用例（含本轮两条验证失败用例）均不依赖——npm 1.2.0 全绿即证。
