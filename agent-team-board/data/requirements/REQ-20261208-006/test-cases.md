# 测试用例 — REQ-20261208-006 界面测试的时钟统一到 page.clock，退役 lite-browser-timer

> TDD 流程：分析阶段登记的红灯用例（功能未实现时断言失败），开发实现后跑绿。全部用真实页面 / CLI / ESLint 引擎驱动生产逻辑，只控制环境边界（时钟、内存卷、命令替身、lint 输入夹具），不做源码字符串检查、不用占位断言。

## 用例统计

- **总数**：登记红灯用例 6 条（第一轮分析 run-20261209-224856-d2ad 登记并核验红灯；第 2 次分析 run-20261210-025001-c967 修订 SC-04 一条；本轮为开发第 2 次交回后的第 3 次分析 run-20261210-042852-f181，修订 SC-01、SC-03 与既有用例 SC-CR-01/SC-CR-02 的观察方式——全部引用块 path/method 与登记时逐字一致，领取时已有登记，`refine done` 不再重复执行红灯核验）+ 护栏用例 2 条（不应报错组 1 条登记前已绿，随测试套件常绿不参与红灯核验；默认 12 MiB 边界护栏 1 条为开发阶段按 design.md 第 4 节定案的证明方案补登记，写出即绿）。
- **规格覆盖**：SPEC-01（1 条）、SPEC-02（1 条）、SPEC-03（1 条）、SPEC-04（1 条）、SPEC-05（复用 SPEC-01 的机制用例，迁移清单归开发阶段）、SPEC-06（红灯 1 条 + 护栏 1 条）、SPEC-07（1 条）、SPEC-08（复用 SPEC-06 的规则用例，迁移口径见 design.md 第 7 节）。
- **涉及文件**：`scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs`（ui 分区，1 法）、`scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs`（ui，1 法）、`scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs`（ui，1 法）、`scripts/tests/ui/requirements/body-limit-knob-req-20261208-006.test.mjs`（ui，1 法）、`scripts/tests/ui/requirements/body-limit-default-req-20261208-006.test.mjs`（ui，1 法，开发阶段新增护栏）、`scripts/tests/config/eslint.config.test.mjs`（config 分区守护名，第一轮追加 3 法：红灯 2 + 护栏 1）。
- **入口与装配**：ui 用例经 lite 链装配（`atb serve` 启动、浏览器导航业务首页 `/?project=...`），环境边界用 litenvi-node（lite-fs 内存卷 / lite-child_process / lite-cmd-mgr 命令替身 / lite-timer 虚拟时钟）；页面时间边界经 Playwright `page.clock`，统一入口为 `lite-board.mjs` 新增的 `pageClock` 选项与既有 `i_pausePageClock`。cron 用例沿既有 register-hook 口径向 `cron-tasks.mjs` 注入 lite-timer 遮蔽绑定并包计数壳（只统计触发次数，不改时钟语义）。规则用例用仓库真实 ESLint 配置（`ESLint.lintText` + 虚拟夹具路径），夹具字符串是检查输入、不真实执行。
- **本轮用例影响（第 3 次分析，开发第 2 次交回修订，run-20261210-042852-f181）**：开发实施面已全部完成（停放提交 5d6c022c），4 条用例失败在「红灯登记时未执行到的断言行 / 旧实现的时序假设」上，断言预期值均与规格一致，按开发交回证据（`agent-team-board/runtime/dispatch/runs/run-20261210-890/` 下三份失败日志与三个探针脚本）只修订观察方式、不改断言内容：
  - **SC-01 预装时钟后推进两轮各触发一轮主轮询**（`scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs` / `testPageClockDrivesBoardPolling`，引用块 path/method 不变）：推进后「立即读」`/api/board` 请求账目改为 `expect.poll` 等落账再断言（每轮 ≥上一读数 +1 的预期不变）；连接态 `#pollState` 的即时 `getAttribute('title')` 读改为 web-first 自动等待断言（「不为连接中…」预期不变）。依据：探针 probe-ledger-timing.mjs / probe-pageclock-poll.mjs 实测——`clock.runFor(2000)` 返回即读账目为 0，真实等待约 100 毫秒后落账为 1（请求落账发生在真实 socket 往返之后）；账目入账又早于回包送达页面，连接态标题同样需要等待窗口。对应规格 SPEC-01 文字不变。
  - **SC-03 超旋钮请求被拒且未超旋钮提交照常**（`scripts/tests/ui/requirements/body-limit-knob-req-20261208-006.test.mjs` / `testBodyLimitKnobRejectsSmallOverLimit`，引用块不变）：标题草稿的 `getAttribute('value')` 读取改为 `toHaveValue`（预期值「小上限超限需求」不变）。依据：失败日志实测 `actual: null`——`fill` 只写输入框 property，`getAttribute('value')` 读 HTML value 属性恒为 null；既有 body-limit 同场景用例即用 `toHaveValue`。对应规格 SPEC-03 文字不变。
  - **SC-CR-01 空闲时到期触发执行npm test并落账本 / SC-CR-02 在途时按小时延后留痕解除后触发**（既有用例，REQ-20261030-001 登记；`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` / `test_SC_CR_01_空闲时到期触发执行npm_test并落账本` / `test_SC_CR_02_在途时按小时延后留痕解除后触发`）：账本行数 poll 保留，其后的 `status === 'ok'` 即时 `assert.equal` 改为对状态本身 `expect.poll`（预期值 'ok' 不变；启动、延后、终止等其余断言口径不变）。依据：本单 SPEC-04 把调度推进压缩到单次真实事件轮次，npm 替身的 close 事件经 lite-child_process 原生 setImmediate 派发，运行终态（running→ok）落账晚于账本行出现一个事件轮次——探针 probe-cron-run-status.mjs 实测状态序列 running -> ok、推进内调用恰一次；旧写法的即时读建立在固定间隔实现「推进内已走完多个事件轮次」的时序假设上。
  - 本轮执行命令：`node --test scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs`、`node --test scripts/tests/ui/requirements/body-limit-knob-req-20261208-006.test.mjs`、`node --test scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs`（停放工作区实测：三条命令全部通过，cron-run-trigger 文件 10/10；触及文件与全仓 `npx eslint --max-warnings 0 scripts` 均 0 错 0 警）。
- **用例影响（第 2 次分析，开发交回修订）**：修订 SC-04「拨快一小时到期检查触发降到个位数且任务照常启动」（`scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs` / `testCronDueCheckIdleEliminated`，引用块 path/method 与第一轮一致）。对应规格：SPEC-04 文字同步修订（「≤10 次」口径改在「每小时至多一个到点分钟」场景下成立）。受影响输入与预期：任务 cron 由 `* * * * *` 改为 `7 * * * *`（输入变化）；「到点任务照常启动」断言不变（npm 调用 ≥1、执行账本落盘）；「触发 ≤10 次」断言数值口径保留。修订原因：原用例以每分钟任务验证「拨快一小时 ≤10 次」，与「到点任务照常启动」前提结构性冲突——每分钟任务一小时合法到点 60 次，按下一到点时刻调度的实现每个到点分钟各触发一次检查（开发交回时实测：边界调度原型 60 次、停放实现 120 次，本轮复核 120 次一致），10 次上限只在「每小时至多一个到点分钟」场景（如 `7 * * * *`）成立。按开发交回建议取「换用每小时单到点的 cron 场景」方案；每分钟任务的到点检查次数由既有启动/延后/终止断言口径守护，不设上限。本轮执行命令：`node --test scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs`（停放工作区实测：任务照常启动、账本落盘、触发 2 次，断言通过；登记时固定间隔实现同样窗口触发约 36000 次、断言失败——红灯证据见 SC-04）。
- **当前红绿**：第一轮登记的 6 条红灯在登记时全部真实跑过并失败于目标断言（逐条见下），断言失败形态均为 `ERR_ASSERTION`（等待类观察已用「超时后断言失败收口」写法，不靠 playwright 超时充当红灯）；第 2 次分析修订后的 SC-04 在停放工作区真实复跑通过（触发 2 次——SPEC-04 行为已随开发停驻现场落地）。本轮（第 3 次分析）修订后的 SC-01、SC-03 与 SC-CR-01/02 所在文件在停放工作区真实复跑全部通过（修订版用例作为守护用例随套件运行），其余红灯用例本轮不再重复执行，红灯证据以第一轮登记为准。lint：触及文件与全仓 `eslint --max-warnings 0 scripts` 均 0 错 0 警。
- **用例影响（既有用例）**：本单不修改任何既有用例的断言（预期值与判定条件全部保留）；既有用例的变化有两类——时间控制装配迁移（15 个门面文件、9 个直调时钟文件、BUG-20261203-005 耗时用例、body-limit 大文件用例、「切项目清理选择并重发搜索」，修订动作与依据见 design.md「既有用例影响」表，随开发阶段执行），以及 SPEC-04 调度推进时序变化引发的 SC-CR-01/SC-CR-02（cron-run-trigger，REQ-20261030-001 登记）运行终态观察方式修订（即时读改对状态本身 `expect.poll`，预期值不变，依据见「本轮用例影响」第 3 次分析条）。落地记录：迁移在工作区内完成并逐文件跑绿（断言逐条保留，仅时间控制装配与输入体积按迁移口径变化）；body-limit 三条用例的输入改为旋钮小体积口径（标题注明迁移依据）；browser-timer.test.mjs 的门面资源两用例随 SPEC-02 资源退役删除（退役行为由本单 browser-timer-retire 反向断言，同源白名单与故障可诊断约束由 REQ-20261208-005 的剪贴板 / 事件观察用例继续守护），确认超时用例保留并迁移到统一入口；cron-run-trigger 文件修订后 10/10 复跑通过。

## 具体用例

### 正常流程

### SPEC-01 主轮询由页面时钟驱动

完整规格：主轮询由页面时钟驱动：在页面加载前经统一入口（lite-board 的 `pageClock` 选项）安装并暂停页面时钟打开看板后，`clock.runFor(2000)` 推进一个轮询周期即触发一次 `/api/board` 主轮询，再推进一轮再触发一轮，看板保持已连接（`#pollState` 不回到「连接中…」）——页面代码改用原生 `setInterval` 后行为不变（每 2 秒一轮，离开页面停止）。

验证路径：真实页面经统一入口打开（时钟在加载前装好暂停），以 `/api/board` 请求账目增量为断言（推进后经 `expect.poll` 等请求落账再读——第 3 次分析修订，落账晚于 runFor 返回，见「本轮用例影响」）。现状红灯形态：门面注册的轮询不受页面时钟控制（本轮探针实测：预装、装后重进两种装配下 runFor 均零触发），推进后计数不变；开发改回原生 `setInterval` 后转绿。

##### SC-01 预装时钟后推进两轮各触发一轮主轮询

- 前置：lite 世界一条已计划条目；`pageClock: true` 打开看板。
- 操作：读 `/api/board` 基线 → `clock.runFor(2000)` → `expect.poll` 等落账后断言增量 → 再 `clock.runFor(2000)` → 同样等落账断言增量 → 连接态 `#pollState` 以自动等待断言（不为「连接中…」）。
- 预期：每轮推进后请求数至少比上一读数多 1（两轮共至少 2 次）；`#pollState` title 不为「连接中…」。
- 现状：第一次推进后计数为 0，断言失败（红灯）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs","method":"testPageClockDrivesBoardPolling"}
```

### SPEC-02 lite-browser-timer 页面资源退役

完整规格：lite-browser-timer 页面资源退役：看板页面加载不再请求 `/vendor/litenvi-node/lite-browser-timer.mjs`（import map 映射随 SPEC-01 一并删除），直接请求该地址返回 404（开发态资源白名单条目同步删除）。

验证路径：看板打开后原地 reload 让模块加载请求进入观测窗口，再从页面内直接 GET 该地址。现状红灯形态：加载仍产生 1 次资源请求、直取 200。

##### SC-02 退役后加载零请求且资源地址 404

- 前置：空看板；观测账目以清点起点起算。
- 操作：`page.reload()` 并等看板就绪 → 数该 URL 的 GET 请求 → 页面内 `fetch(url, { cache: 'no-store' })` 取状态码。
- 预期：请求数为 0；状态码 404。
- 现状：请求数 1（`1 !== 0`），断言失败（红灯）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs","method":"testBrowserTimerResourceRetired"}
```

### SPEC-03 请求体上限可在测试里调小

完整规格：请求体上限可在测试里调小：服务启动环境带 `ATB_BODY_LIMIT_BYTES=1000` 时，请求体超过 1000 字节的创建请求被拒绝，页面提示「请求体过大」并保留草稿、不产生条目；不超过 1000 字节的提交照常创建并持久化；不设置该变量时上限仍为 12 MiB（默认口径由既有 body-limit 用例继续守护，见 design.md 的默认值证明方案）。

验证路径：真实页面提交约 2 KiB 截图（内嵌后超旋钮、远小于默认 12 MiB）。现状红灯形态：旋钮被忽略、提交成功，「请求体过大」提示不出现。默认 12 MiB 口径由本单新增的边界护栏用例守护（不设该变量时恰超一字节被拒、恰少一字节受理——design.md 第 4 节定案的证明方案；既有 body-limit 用例的输入随本单迁移到旋钮小体积口径，断言不变，见「用例影响（既有用例）」）。

##### SC-03 超旋钮请求被拒且未超旋钮提交照常

- 前置：进程环境 `ATB_BODY_LIMIT_BYTES=1000`（装配服务前写入，收尾恢复）；空看板。
- 操作：新建面板填标题、挂 2 KiB SVG、提交（超旋钮）；等「超限提示」或「创建成功」两者之一后断言；再移除截图、只带短标题重新提交（未超旋钮）。
- 预期：超旋钮提交出现「请求体过大」、标题与截图草稿保留、不产生条目；未超旋钮提交创建成功且标题持久化。
- 修订（第 3 次分析）：草稿标题的读取由 `getAttribute('value')` 改为 `toHaveValue`（fill 只写输入框 property，读 HTML value 属性恒为 null；预期值不变）——依据见「本轮用例影响」。
- 现状：超旋钮提交被受理（`outcome.rejected` 为 false），断言失败（红灯）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/body-limit-knob-req-20261208-006.test.mjs","method":"testBodyLimitKnobRejectsSmallOverLimit"}
```

##### SC-03b 默认 12 MiB 边界护栏（恰超一字节被拒恰少一字节受理）

- 说明：design.md 第 4 节定案的默认值证明方案——上限检查在读取请求体时进行，无法只用头部触发，
  故以「不设 ATB_BODY_LIMIT_BYTES 时恰超一字节被拒、恰少一字节受理」证明默认上限恰为 12 MiB。
  既有 body-limit 用例的输入迁移到旋钮小体积口径（断言不变）后，默认口径由本护栏继续守护。
  开发阶段新增护栏，写出即绿（第一轮实测通过），不参与红灯核验。

```code-ref-js
{"path":"scripts/tests/ui/requirements/body-limit-default-req-20261208-006.test.mjs","method":"testDefaultBodyLimitBoundaryRejectsPlusOneAndAcceptsMinusOne"}
```

### SPEC-04 定时任务到期检查不空转

完整规格：定时任务到期检查不空转：调度器按下一个可能到点的时刻安排检查，不按固定节奏空转——虚拟时钟拨快一小时时，每小时至多一个到点分钟的任务（如 cron `7 * * * *`）的调度定时器至多触发 10 次（现状固定 100 毫秒一查约触发 36000 次）；每分钟到点的任务（如 `* * * * *`）按每个到点分钟各触发一次检查属合法行为、不算空转，其启动次数由既有断言口径守护。到点任务照常启动并写入执行账本，启动、延后、终止等既有断言口径不变。

验证路径：cron-tasks.mjs 经 register hook 注入 lite-timer 遮蔽绑定（同既有定时任务用例装配）并包计数壳；公开接口创建每小时单到点分钟任务（`7 * * * *`，创建时刻 10:00:30、拨快窗口内的到点分钟为 10:07），虚拟时钟拨快一小时。登记时红灯形态：固定间隔 100 毫秒一查与任务 cron 无关，同样窗口触发约 36000 次（第一轮红灯实测，每次重读执行账本与任务配置），断言「≤10」失败；本单停放实现复核实测触发 2 次——到点分钟照常启动任务，其余时间不再空转探测。

##### SC-04 拨快一小时单到点任务触发个位数且任务照常启动

- 前置：lite-timer 从固定纪元 mock；npm 命令替身（记录 argv、立即正常退出）；看板打开。
- 操作：POST 创建 `7 * * * *` 任务 → 清零触发计数 → `t_advanceMs(3_600_000)`。
- 预期：到点任务启动过（npm 调用 ≥1，执行账本落盘）；调度定时器触发 ≤10 次。
- 登记（红灯）：固定间隔实现下同样场景触发约 36000 次、npm 未按到点收敛，断言失败（ERR_ASSERTION）；本轮修订后复核（停放实现）：任务照常启动、账本落盘、触发 2 次，断言通过——修订原因与两轮实测数据见「用例统计·本轮用例影响」。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs","method":"testCronDueCheckIdleEliminated"}
```

### SPEC-05 等真实轮询的既有用例改由页面时钟驱动

完整规格：等真实轮询的既有用例改由页面时钟驱动：以 `SC-BUILD-FLOW-13 轮询随进出收敛` 为代表的盘点用例（完整清单与盘点方法见 design.md）迁移为预装时钟、推进触发轮询后断言，断言内容与现状一致，不再依赖真实等待 2 秒以上。

验证路径：迁移的前提机制（页面时钟驱动轮询）正是 SPEC-01 的红灯用例——机制不落地迁移无法成立；迁移本身是既有用例的装配改造（断言不变），属开发阶段动作。这里登记机制红灯作为本规格的验证锚点。

##### SC-05 迁移机制的锚点用例（同 SC-01）

- 说明：本规格不另立专用红灯；以 SC-01 的机制用例为锚点，迁移清单与逐例口径在 design.md「待确认」第 3 项与「既有用例影响」表跟踪，迁移完成后由既有断言（不变）继续守护。

```code-ref-js
{"path":"scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs","method":"testPageClockDrivesBoardPolling"}
```

### 异常流程

### SPEC-06 固定睡眠规则收紧

完整规格：固定睡眠规则收紧：测试目录出现对真实 `setTimeout` / `setInterval` / `setImmediate` 的调用即被 `atb/no-fixed-sleep-in-test` 以 error 报错（样例取自 BUG-20261203-005 耗时用例「真实定时器闸门 500 毫秒后放行」的写法）；从 `lite-timer` 导入的同名函数与统一入口页面时钟用法不报错；例外只认配置工厂的文件清单（本仓库清单为空，`litenvi-node` 仓库登记 `native-reference.test.mjs` 一项）。

验证路径：仓库真实 ESLint 配置（`ESLint.lintText` + 挂在 scripts/tests 下的虚拟夹具路径）检查同型夹具。现状红灯形态：闸门写法零诊断（旧规则只认 Promise 执行器裸睡眠）；护栏（lite-timer 装配用法）已绿。

##### SC-06 耗时用例同型闸门夹具被固定睡眠规则报错

- 前置：仓库根 eslint.config.mjs（经 createConfig 工厂）。
- 输入：夹具为「`setTimeout(() => gate.resolve(), 500)` + `t.after(clearTimeout)`」的用例字符串（lint 输入数据，不真实执行）。
- 预期：`atb/no-fixed-sleep-in-test` 在 setTimeout 调用行（第 6 行）报 error 级诊断；配置真实接线该规则。
- 现状：该写法零诊断，断言失败（红灯）。
- 不应报错组：lite-timer 装配用法零时间口径诊断为护栏（已绿，不参与红灯核验）。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"testGateStyleRealTimerReportedByFixedSleep"}
```

### SPEC-07 页面时钟只经统一入口安装与暂停

完整规格：页面时钟只经统一入口安装与暂停：测试用例文件里直接调用页面时钟的 `install` 或 `pauseAt`（含「安装后以 `new Date()` 暂停」的同刻竞态写法）被静态检查以 error 报错；`fastForward` / `runFor` 推进与 `resume` 恢复不报错；统一入口（lite-board `pageClock` 选项、`i_pausePageClock`）负责暂停配恢复，不把停住的时钟留给后续用例。

验证路径：真实配置检查 confirm-project-isolation（SC-CONFIRM-31 实际失败形状）同型夹具。现状红灯形态：install / pauseAt 调用行零诊断。

##### SC-07 直接安装与同刻暂停写法被报错且推进放行

- 输入：夹具含 `page.clock.install(...)`（第 6 行）、`page.clock.pauseAt(new Date())`（第 7 行）、`resume`（第 8 行）、`fastForward(300)`（第 9 行）。
- 预期：第 6、7 行各至少一条 error 级诊断；第 9 行（推进）零诊断。
- 现状：第 6 行零诊断，断言失败（红灯）。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"testDirectPageClockInstallPauseReported"}
```

### SPEC-08 耗时用例迁移到页面时钟

完整规格：耗时用例迁移到页面时钟：BUG-20261203-005 的耗时用例改为「闸门扣住回包期间推进页面时钟 500 毫秒再放行」，断言 `requestMs` 精确等于 500（不再用 ≥450 下限容忍点击开销）；旧的真实定时器写法由 SPEC-06 规则拦下，同一用例连跑多次结果稳定。

验证路径：迁移口径的强制力来自 SPEC-06 的规则红灯（旧写法必须被拦）；改写后的精确断言经本轮分析核实可由现有 `i_pausePageClock` 口径达成（页面计时是 `performance.now()` 调用期读取，时钟安装后即受控），属开发阶段装配改造、断言更新后走既有用例守护。这里登记规则红灯作为本规格的验证锚点。

##### SC-08 迁移口径的锚点用例（同 SC-06）

- 说明：闸门写法被拦（SC-06 红灯）即本规格「不再有真实定时器」的强制力锚点；改写后的用例以 `requestMs === 500` 精确断言为验收，随开发阶段落地并在测试报告记录连跑稳定性。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"testGateStyleRealTimerReportedByFixedSleep"}
```
