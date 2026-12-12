# BUG-20261212-010 用例清单

本单修复「并发合回后的全量测试依赖子代理自发执行、留痕不核验真实测试」：合回完成后 ATB 应在项目根自动发起一次 `npm test` 并留痕真实结果，无真实结果或申报不一致时手填留痕不放行。本文先给出用例统计、影响与执行事实，再按预期行为（EXPECT-01 ~ EXPECT-06）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：6 条登记用例（黑盒：从 `atb loop mergeback` / `atb loop fulltest` 真实 CLI 入口驱动完整并发合回流程，核对 npm 命令账本、Git 提交、loop check 响应与日志落盘四处独立事实），全部为本轮新登记，登记时全部红灯（ERR_ASSERTION，红灯点见「红灯与执行事实」）。另有 1 条护栏用例 SC-07（并发度 = 1 不自动启动全量测试）随同文件守护边界不变式，按「护栏用例不登记」口径不列入本单登记、不计入总数。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-02（兼验 EXPECT-04 的「无真实结果不放行」）；EXPECT-03 → SC-03；EXPECT-04 → SC-04（SC-02 兼验其中「未执行不放行」分支）；EXPECT-05 → SC-05；EXPECT-06 → SC-06（兼验 EXPECT-04 的「申报一致才归档」分支）。每条规格一条专用用例。
- **测试文件与方法**：`scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs`：`testMergedRoundStartsFullTestOnce`（SC-01）、`testStartFailureRecordedRoundStaysPending`（SC-02）、`testRealResultCommitLogRecorded`（SC-03）、`testMismatchedHandFilledPassRejected`（SC-04）、`testRepeatedCheckAndMergebackDoNotRestart`（SC-05）、`testFailRetestAndArchiveByRealResult`（SC-06）、`testConcurrencyOneDoesNotAutoStart`（SC-07，护栏不登记）。
- **环境与边界**：litenvi-node lite 链（内存卷 + lite-child_process + lite-cmd-git 真 Git），经 mock agent 完整执行 atb CLI；npm test 边界用用户级命令装配（退出码与输出可配置），**命令账本（调用次数、argv、工作目录）是外部命令观测面**——ATB 是否真的发起了进程、发起几次、在哪个目录发起，都从账本核对，不信 CLI 返回文本；被测提交用 Git 独立核对；日志与 fulltest 留痕经 `loop check --json` 响应（公开观测面）与内存卷文件核对。「npm test 无法启动」场景经**卸载内置 npm 的卷内文件**真实到达（mock-agent 装载即注册 litenvi 内置 npm，仅不注册用户级挡不住解析；卸载与回填都在 SC-02 用例内完成，见下文与返工定稿轮说明）。不 Mock 业务函数、不预置业务结果。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-06（本单新增 6 条） | `scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` 上列 6 个方法 | 落实 EXPECT-01 ~ EXPECT-06 全部新行为 | 合回后测试发起（谁发起、发起几次、在哪发起）、留痕内容（真实结果 / 被测提交 / 日志）、留痕放行门槛、复测入口 | 新增：现有实现不发起任何 npm test、`loop fulltest` 不核验真实结果，与本单期望行为相悖 | 见下方「运行命令」 |
| SC-05、SC-06（REQ-20261212-001） | `scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` 的 `testMergebackSerialSkipsFailure`、`testFulltestRecordReturnsIdle` | 源单 SPEC-07「合回子代理在项目根运行 npm test」被本单改为「ATB 自动发起」 | 两条用例的合回路径在本单修复后会触发 npm test 边界：样例世界原只装配 `npm run lint`，`npm test` 会按未装配失败回包，使真实结果记为失败、SC-06 的通过留痕被拒 | 修订：仅扩展该文件夹具 `f_lintCommand` 的 npm 装配（增加 `npm test` 退出码 0 分支）与头注释，**两条用例的场景、输入与断言一字未改**，修订前后实测均全绿（见「红灯与执行事实」） | `node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` |
| SC-01 ~ SC-04、SC-07（REQ-20261212-001 同文件） | 同上文件的其余 5 条用例 | 无行为变化 | 这些用例不进入合回相位（SC-01/02/03/04）或不涉并发（同文件全部用例均在并发 > 1 世界）；SC-07 护栏另立（见下） | 保留：逐条核对不受本单影响，实测不受影响 | 同上 |
| SC-02（返工定稿轮 run-20261213-035133-f14b 修订） | `dev-loop-fulltest-bug-20261212-010.test.mjs` 的 `testStartFailureRecordedRoundStaysPending` | EXPECT-02 行为口径不变（启动失败单独留痕、待处理保留、重新合回可重试） | 仅准备数据：由「不注册 npm 命令」改为「上报周期完成后卸载内置 npm 的卷内文件、重试前回填恢复」；断言与预期一字未改 | 修订：开发轮 run-20261213-986 查明 mock-agent 装载即注册 litenvi 内置 npm，「不注册用户级 npm」不能使命令不可解析，夹具前提失效（证据 runtime/dispatch/runs/run-20261213-986/sc02-evidence.md）；修订是让启动失败真实可达，不是放宽预期 | `node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` |

护栏说明（不登记、不占分组计数）：并发度 = 1 的「上报即合回、不自动启动 `npm test`、不留痕 fulltest」由本单新文件的 SC-07（`testConcurrencyOneDoesNotAutoStart`，登记时为绿）守护；并发 = 1 其余现行行为（领取互斥、check 口径）沿用 REQ-20261212-001 第二轮分析固定并发 = 1 的既有用例与本文件既有断言，本单不改这些路径。其余既有用例逐一核查确认不受影响：全仓测试中只有 `dev-loop-concurrency-req-20261212-001.test.mjs` 涉及 `loop mergeback` / `loop fulltest`（全文件检索证据），定时测试（`ui/tasks/cron-*`）与发布 main 全量测试（`ui/build/*`）走各自独立边界，不经本单路径。

### 运行命令

```bash
# 本单 6 条登记用例（登记时全部红灯；修复后应全绿）
node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs
# 受影响既有用例（夹具修订后实测全绿）
node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不改规则）：

```bash
node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs
```

### 红灯与执行事实（2026-12-13 分析轮）

- 本单 6 条登记用例实测全部红灯（ERR_ASSERTION，非环境错误），红灯点与本单缺陷一一对应：SC-01/SC-03/SC-05 `loop check` 无 `fulltest` 字段、npm 账本 0 次调用（ATB 不发起测试）；SC-02 启动无留痕、手填通过现行可放行；SC-04 无真实失败留痕且不一致申报现行被接受；SC-06 无失败留痕、`--rerun` 入口不存在。实际执行：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` 退出码 1，6 fail / 1 pass（SC-07 护栏为绿）。
- 受影响的 REQ-20261212-001 文件夹具修订后实测：6 条用例全绿、lint 0 错误 0 警告（断言未改，修订前后均绿，说明装配扩展不改变其验证口径）。
- 本单新文件 lint（`--max-warnings 0`）0 错误 0 警告。

### 返工定稿轮执行事实（2026-12-13，开发轮 run-20261213-986 交回后）

- **交回原因（开发轮已查明，直接采用）**：SC-02 红灯属**夹具前提失效**，不是实现缺口——原夹具以「不注册 npm 命令」模拟启动失败，但测试世界 mock-agent 装载即注册 litenvi 内置 npm（恒可解析），首次 mergeback 内置 npm 真实执行 demo 的 `node --test` 退出 1，留痕 failed 而非 start-failed，断言不可达。证据：`runtime/dispatch/runs/run-20261213-986/sc02-evidence.md`。
- **修订内容**：SC-02 准备数据改为「上报周期完成后卸载内置 npm 的卷内文件（/mock-cmd 系统卷条目）」——删掉卷内文件后命令解析不再命中，spawn 按真实 ENOENT 失败，启动失败语义真实到达。两处安排见测试内注释：卸载放在上报周期之后（测试世界的 atb 装配本身要经内置 npm 安装，夹具期卸载会破坏装配）；/mock-cmd 是持久卷根，重试合回前回填卷内空文件恢复，不污染同进程后续用例。SC-02 全部断言与预期一字未改。
- **实测（工作区，均实际执行）**：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` 退出码 0，7 pass / 0 fail（SC-02 转绿，连跑 3 次结果一致）；`node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` 退出码 0，6 pass / 0 fail；两文件 `eslint --max-warnings 0` 退出码 0（0 错误 0 警告）。

### 未覆盖范围

- **运行中窗口的双进程防护**：单进程内 ATB 发起测试后同步等待结束，「运行中不重复发起」在进程内天然成立；另一会话同时触发合回的跨进程场景需要双 CLI 并行与真实长跑测试，本单用「已完成结果不重复发起」（SC-05）覆盖同一守卫逻辑的账本判定，运行中窗口不做双进程模拟。
- **执行中断**（合回 CLI 进程被杀、测试无退出结果）：中断后无真实结果 → 手填不放行由 EXPECT-04 门槛覆盖（与启动失败同一判定路径 SC-02），中断现场本身不单独模拟。
- **无 test 脚本的项目**：规格定为按真实退出结果留痕（不设跳过），样例世界的 npm 边界按已配置 test 脚本模拟，npm 对缺失脚本的真实退出行为不由本单用例断言。
- **任务面板渲染**：本单无新增界面控件，面板按现行方式呈现 status 与 notice 文本；`fulltest` 字段的页面展示属后续需求（README 界面说明），不在本单断言。

## 具体用例

### EXPECT-01 合回完成即由 ATB 自动启动一次全量测试：【前置环境】并发度大于 1，atb loop mergeback 把待合回清单处理完毕。【操作或触发】合回结束。【预期结果】ATB 自身在项目根（合回后的 dev 版本）发起恰好一次 npm test，无需合回子代理下达测试命令；发起时把被测提交（合回后的 dev 提交）与运行状态一并留痕，loop check 响应的 fulltest 字段可查运行状态与被测提交。

核心场景：现有实现合回后只把相位切到待全量测试、把跑测试的命令留给子代理，npm 命令账本为零次调用；修复后发起动作收归 ATB，且发起事实（次数、目录、被测提交）可在命令账本与 Git 上独立核对，不依赖 CLI 自述。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs","method":"testMergedRoundStartsFullTestOnce"}
```

#### 正常流程

##### SC-01 合回完成后 ATB 自动在项目根发起一次全量测试

- 准备数据：内存 Git 世界的项目（最小清单含 test 脚本），1 条已计划条目经完整上报（loop next → claim → 工作区写实现文件 → report → receipt reported）成为待合回；npm 边界装配 `npm test` 退出码 0。
- 入口操作：合回子代理执行 `atb loop mergeback --by merger --json`。
- 预期：mergeback 退出码 0；npm 命令账本中 argv 首参为 test 的调用恰好 1 次、cwd 等于项目根；`loop check --json` 的 `fulltest` 字段 status 为 passed、commit 等于合回后 dev HEAD（Git rev-parse 独立观测）。
- 独立观测：npm 命令账本（次数 / argv / cwd）、Git rev-parse、loop check 响应三处互证，不采信 CLI 返回文本中的自述。

### EXPECT-02 启动失败单独留痕并保留待处理状态：【前置环境】同 EXPECT-01，npm test 进程无法启动。【操作或触发】ATB 发起全量测试。【预期结果】ATB 留痕启动失败与错误原因（loop check 响应 fulltest 字段为启动失败状态并带原因，notice 同步说明）；atb loop mergeback 命令本身正常结束（退出码 0）；本轮保持待全量测试的待处理状态——合回清单不归档、loop 不回空闲、新一轮不能开启；重新执行 atb loop mergeback 可重试启动，重试成功后按真实结果留痕。

异常流程：进程无法启动（样例世界卸载内置 npm 的卷内文件，spawn 按真实 ENOENT 失败，等价真实环境的命令不存在）不能让流程卡死、也不能静默放行——失败要单独留痕并给出重试路径。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs","method":"testStartFailureRecordedRoundStaysPending"}
```

#### 异常流程

##### SC-02 启动失败留痕待处理保留且重试可启动

- 准备数据：同 SC-01 的待合回世界（npm 不注册用户级命令）；**上报周期完成后卸载内置 npm 的卷内文件**（mock-agent 装载即注册 litenvi 内置 npm，删掉卷内文件后 npm test 进程无法启动，spawn 按真实 ENOENT 失败；重试前回填卷内空文件恢复持久系统卷，不污染同进程后续用例）；启动失败后再注册用户级 npm（退出码 0）模拟环境恢复。
- 入口操作：`atb loop mergeback` → `loop fulltest --result pass --summary 手填通过（样例）` → 注册 npm 后再次 `atb loop mergeback`。
- 预期：启动失败时 mergeback 退出码 0；`fulltest` 字段 status 为 start-failed 且 reason 非空、notice 含「启动失败」；合回清单保留（mergeQueue 仍在、mergeFailed 计数为 0，合回本身成功）；无真实结果时手填通过留痕被拒（退出码非 0）、check 保持 fulltest 动作；重试合回后 `fulltest` 字段转为 passed。
- 独立观测：loop check 响应与留痕退出码；重试的启动事实由命令账本复核（重试后账本含 1 次 test 调用）。

### EXPECT-03 真实退出结果与测试日志留痕可查：【前置环境】同 EXPECT-01，npm test 进程正常启动并结束。【操作或触发】测试进程结束。【预期结果】ATB 记录真实退出结果（通过 / 失败，以进程真实退出码为准）与被测提交，测试日志原文落盘在 runtime/dispatch/ 下、路径随留痕可查，三者均可经 loop check 响应查到；手填摘要不能替代真实结果。

留痕内容必须可独立核对：结果来自进程真实退出码（样例世界由命令边界回包决定），被测提交与 Git 一致，日志原文落盘可读。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs","method":"testRealResultCommitLogRecorded"}
```

#### 正常流程

##### SC-03 真实退出结果被测提交与日志留痕可查

- 准备数据：同 SC-01，npm test 装配为退出码 0、stdout 带样例 TAP 输出（`# pass 7`）。
- 入口操作：`atb loop mergeback`。
- 预期：`fulltest` 字段 status 为 passed；commit 等于合回后 dev HEAD；logPath 非空、解析后落在 `runtime/dispatch/` 下，日志文件原文含样例输出标记。
- 独立观测：Git rev-parse 核对被测提交；内存卷读取日志文件核对原文；不调用 ATB 内部函数计算期望值。

### EXPECT-04 没有真实结果时手填留痕不放行下一轮：【前置环境】loop 处于待全量测试相位，该轮没有已完成的真实测试结果（未执行、运行中、执行中断或启动失败），或申报结果与该轮最近一次真实结果不一致。【操作或触发】执行 atb loop fulltest --result pass|fail --summary <文本>。【预期结果】留痕被拒绝并说明原因：本轮合回清单不归档、loop 不回空闲、新一轮不能开启；申报结果与真实结果一致时才按既有流程归档放行。

本单修复的核心门槛：留痕入口从「填了就归档」升级为「有真实结果且申报一致才归档」。「未执行 / 启动失败」分支由 SC-02 兼验（启动失败后手填通过被拒），本条专用用例覆盖「申报与真实结果不一致」分支。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs","method":"testMismatchedHandFilledPassRejected"}
```

#### 异常流程

##### SC-04 申报与真实结果不一致时手填留痕被拒

- 准备数据：同 SC-01，npm test 装配为退出码 1（真实失败，stdout 含 `not ok` 样例红灯）。
- 入口操作：`atb loop mergeback` → `atb loop fulltest --result pass --summary 手填通过（样例）`。
- 预期：`fulltest` 字段 status 为 failed（真实失败留痕在先）；不一致申报被拒（退出码非 0）；被拒后 check 仍为 fulltest 动作、留痕保持真实失败——不合回清单归档、不回空闲、新一轮不能开启。
- 独立观测：留痕命令退出码与两次 loop check 响应对比（留痕内容不因手填而改变）。

### EXPECT-05 同一轮在跑的全量测试不重复启动：【前置环境】该轮全量测试已由 ATB 发起（运行中或已有完成结果）。【操作或触发】重复执行 loop check，或重复 / 恢复执行 atb loop mergeback。【预期结果】不再发起新的 npm test 进程（对该轮而言项目根的 npm test 发起次数保持一次）；已完成结果原样呈现，不因核对或恢复调度而重跑。

守卫的是账本判定：同一轮已有运行中记录或已完成结果时，任何重复入口都不得再次发起。运行中窗口的双进程模拟记入「未覆盖范围」，本条用已完成结果验证同一守卫路径。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs","method":"testRepeatedCheckAndMergebackDoNotRestart"}
```

#### 正常流程

##### SC-05 重复核对与恢复调度不重复启动同一轮测试

- 准备数据：同 SC-01（npm test 退出码 0）。
- 入口操作：`atb loop mergeback` → 两次 `loop check` → 再次 `atb loop mergeback`（恢复调度）。
- 预期：首次合回后账本恰好 1 次 test 调用；重复核对与再次合回后仍保持 1 次；`fulltest` 字段原样呈现 passed，不重跑。
- 独立观测：npm 命令账本计数贯穿全程（发起次数只增不减），loop check 响应核对留痕不变。

### EXPECT-06 真实结果驱动流转与红灯处置：【前置环境】该轮已有真实测试结果。【操作或触发】合回子代理按既有红灯处置口径处置并留痕归档。【预期结果】真实通过后可开新一轮：atb loop fulltest --result pass --summary 归档本轮合回清单（计数清零）、loop 回空闲；真实失败时失败结果与日志交给合回子代理按既有规则处置——能直接修复的修复后经 atb loop fulltest --rerun 触发 ATB 复测（复测同样由 ATB 发起并留真实结果，新结果取代旧结果），需要人工确认或重新分析的登记 Bug；处置完毕按真实结果留痕归档后 loop 回空闲，可开新一轮。

完整处置闭环：真实失败 → 不一致申报被拒 → 修复后显式复测（`--rerun`，ATB 再发起一次）→ 新真实结果取代旧结果 → 一致申报归档放行。「登记 Bug 收尾」分支沿用现行登记入口（非本单新行为，不另设断言）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs","method":"testFailRetestAndArchiveByRealResult"}
```

#### 正常流程

##### SC-06 失败经复测后按真实结果归档放行

- 准备数据：同 SC-01，npm test 先装配为退出码 1，复测前把命令边界改为退出码 0（模拟红灯修复）。
- 入口操作：`atb loop mergeback` → `loop fulltest --result pass`（被拒）→ `atb loop fulltest --rerun` → `atb loop fulltest --result pass --summary 红灯已修复，复测通过（样例）`。
- 预期：失败留痕后不一致申报被拒；`--rerun` 后账本共 2 次 test 调用（复测确由 ATB 发起）、`fulltest` 字段转为 passed；一致申报退出码 0，check 计数清零、nextAction 离开 fulltest、notice 含「新一轮」、摘要可查。
- 独立观测：命令账本（复测次数）、两次 loop check 响应（留痕取代与归档清零）、留痕命令退出码。
