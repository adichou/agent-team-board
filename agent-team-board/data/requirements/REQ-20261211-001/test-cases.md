# 测试用例 — REQ-20261211-001 serve 等待看板启动改走 lite-timer，缺省端口用例不再真实等待 5 秒

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本条目分析阶段登记的 5 条用例全部是本单新行为红灯（现状 serve 的等待仍挂在全局 `setTimeout` 上、虚拟推进无效：5 红灯、0 绿）；开发在 `scripts/atb.mjs` 接入 lite-timer 后应全部转绿，且被驱动用例的等待耗时降到毫秒级。

## 用例统计

- **总数**：5 条红灯用例，承载 SC-1×1、SC-2×2、SC-3×1、SC-4×1 的红灯判据；SC-5 不设独立新用例（复用 SC-1 驱动用例作收尾装配观测载体，见 SC-5 条目，统计不重复计数），全部为本单新行为红灯用例；现状实跑 5 红灯、0 绿灯，失败原因均为「serve 的等待仍挂在原生定时器上、虚拟时钟推进无效」，无占位用例、无跳过。其中 4 条是既有用例的驱动方式修订（断言不放宽，另新增本单行为的驱动有效性断言），1 条是新登记（SC-REQ-20261211-001-01）。
- **规格维度与数量**：SC-1 接线与线上不变 1 条（SC-REQ-20261211-001-01，正常流程）；SC-2 缺省端口两用例虚拟驱动 2 条（SC-03 正常流程、SC-BUG-20261204-005-01 异常流程——环境变量注入干扰下的不变性）；SC-3 命令模块下发 serve 驱动 1 条（SC-BUG-20261209-003-02，正常流程含显式端口档真实落定）；SC-4 探活复探驱动 1 条（健康检查持续失败…，异常流程——健康持续失败的报错面）；SC-5 时钟收尾还原复用 SC-1 驱动用例（说明块内写明复用口径）。
- **测试文件与方法**：`scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 的 `testServeWaitDrivableByVirtualClock`（新增）、`testBetaDefaultPortIs7777`、`testDefaultPortIgnoresInheritedAtbPortEnv`（修订）；`scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` 的 `testCommandServeStaysBeta`（修订）；`scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` 的 `testClearReportWhenHealthKeepsFailing`（修订）。共享驱动装配 `scripts/tests/lib/serve-clock.mjs`（新文件）：`i_mockServeClock` 进入虚拟时钟并登记收尾还原、`i_driveServeTicks` 按「排空 → 推进 stepMs → 排空」逐轮驱动（文件私有 `f_settleEvents` 反复 setImmediate 让路排空事件队列）。
- **分区与入口（Node 测试入口归类）**：三个测试文件均为 `scripts/tests/bin/` bin 分区。入口证据：serve-beta-mode 经宿主终端工具以 node 运行 `package.json` bin 声明的入口 `scripts/atb.mjs serve`（源码启动）并经安装形态 `atb serve` 命令（bin/atb 包装器）启动；serve-command-module-mode 同口径起看板并经看板公开接口 `/api/cli/run` 下发 serve（子进程入口为服务同目录 `scripts/atb.mjs`）；serve-probe-recovery 经安装形态 `atb serve` 命令 spawn 启动。helper 链：用例 → 本轮新增 `i_mockServeClock` / `i_driveServeTicks`（serve-clock.mjs，内部 `f_settleEvents` 与 lite-timer `t_advanceMs`）；复用既有文件内装配 helper（`f_betaServe` / `f_defaultServe` / `f_watchDaemonPort` / `f_nodeLedger` / `f_serveInMockWorld` 等，仅按本单需要微调，语义不变）。环境边界全部经 litenvi 门面（lite-fs/lite-http/lite-server/lite-child_process/lite-process 均 `t_mock`，收尾 `t_unmock`），时间边界本轮新增 lite-timer `t_mock`（显式 `t_mock`/`t_unmock` 配对，用例收尾还原）。
- **运行命令**（工作区根执行，现状全红）：
  - `node --test --test-name-pattern 'SC-REQ-20261211-001-01|SC-03 beta|SC-BUG-20261204-005-01' scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`
  - `node --test --test-name-pattern 'SC-BUG-20261209-003-02' scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`
  - `node --test --test-name-pattern '健康检查持续失败' scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs`
  - lint：`npm run lint`（= `eslint . --max-warnings 0`，现状全仓 0 错误 0 警告）。
- **红灯形态与兜底说明**：等待挂在原生定时器上时虚拟推进无效，驱动轮数用尽后用例体内「serve 应在虚拟时钟逐轮推进后退出」断言失败（毫秒级报出）；用例 `finally` 以明确截止竞赛（`Promise.race` + 截止 Promise）兜底等挂起的 serve 按旧路径真实退出（最坏约 5～20 秒）再交还时钟与世界，保证红灯验证不泄漏到同文件其余用例。绿灯后驱动循环本身毫秒级完成。
- **未覆盖范围**：lite-timer「未 mock 时原样转发原生定时器」属 litenvi-node 库自身的公开行为，由该库用例守护，本单不重复验证；serve 冷启动成功路径的线上行为由同文件既有真实启动用例（SC-01、SC-02、SC-04 至 SC-07、EXPECT-01）承接；serve 轮询逻辑本身（间隔、轮数）不改、无专用性能断言（不自造耗时阈值，以验收口径「等待单条 1 秒以内」人工核对）。

### 用例影响（既有用例修订）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-03 beta 模式缺省端口 7777（REQ-20261206-002） | scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs / `testBetaDefaultPortIs7777` | SC-2：serve 等待接 lite-timer 后，本用例改虚拟时钟逐轮驱动到退出，不再真实等待约 10 秒 | 输入不变（两次不带端口 serve、守护进程拦截观测）；原端口档断言逐字保留；新增两次驱动有效性断言（serve 应在虚拟推进后退出）与收尾兜底竞赛；副作用收敛：红灯兜底等真实退出，不泄漏 | 修改（不删用例）：原断言全部保留，仅改等待驱动方式并新增本单行为断言；现状实跑红灯（驱动断言失败），开发后应转绿且毫秒级 | `node --test --test-name-pattern 'SC-03 beta' scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` |
| SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT（BUG-20261204-005） | 同上文件 / `testDefaultPortIgnoresInheritedAtbPortEnv` | SC-2：四次 serve 全部改虚拟时钟逐轮驱动，不再真实等待约 20 秒 | 输入不变（先后注入 ATB_PORT=7777/8888，两种启动方式均不带端口）；预期 1～4 的端口档与账本断言逐字保留；每轮 serve 新增驱动有效性断言；finally 增加挂起 serve 兜底清单（allSettled + 截止竞赛），ATB_PORT 环境恢复原样保留 | 修改（不删用例）：同 SC-03 口径，断言不放宽；现状实跑红灯 | 同上文件命令（pattern 含 `SC-BUG-20261204-005-01`） |
| SC-BUG-20261209-003-02 命令模块下发serve仍为beta模式（BUG-20261209-003） | scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs / `testCommandServeStaysBeta` | SC-3：仅「不带端口下发 serve」段的等待改虚拟时钟逐轮驱动；显式端口档保持真实落定（健康闸门不经 lite-timer） | 输入不变（看板显式端口启动、两次下发）；预期 1～4（模式、端口档、入口、atbCli）逐字保留；缺省档新增驱动有效性断言 + 下发子进程记账断言；新增驱动后还原原生时钟（`liteTimer.t_unmock`），显式档时序不受影响 | 修改（不删用例）：缺省段等待从 `f_waitSettled` 真实等待改为先虚拟驱动再 `f_waitSettled` 落账，断言不放宽；现状实跑红灯 | `node --test --test-name-pattern 'SC-BUG-20261209-003-02' scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` |
| 健康检查持续失败时 serve 应明确提示端口已有监听（BUG-20261127-002 EXPECT-02） | scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs / `testClearReportWhenHealthKeepsFailing` | SC-4：serve 复探等待（10 轮 × 250ms）改虚拟时钟逐轮驱动，不再真实等待约 2.5 秒 | 输入不变（内存假看板健康恒 500）；四条输出断言逐字保留；新增驱动有效性断言与收尾兜底竞赛；装配函数 `f_serveInMockWorld` 返回值增加 `closed` 字段（同一 waitForClose Promise 提前暴露供驱动，`result`/`stdout`/`stderr` 语义不变），EXPECT-01 复用不受影响 | 修改（不删用例）：复探等待从真实时间改为虚拟驱动，断言不放宽；现状实跑红灯 | `node --test --test-name-pattern '健康检查持续失败' scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` |

同文件其余既有用例核查后不受本单影响：serve-beta-mode 的 SC-01、SC-02、SC-04 至 SC-07（真实启动看板服务，不经虚拟时钟，收尾还原保证不受影响）；serve-command-module-mode 的 SC-BUG-20261209-003-01/03/04/05（无缺省端口档的真实等待或等待为真实闸门应答）；serve-probe-recovery 的「首次探活失败后恢复时 serve 应复用现有看板」（复探在首次注入失败后即被 refused 提前结束，等待为毫秒级，无需虚拟驱动）。这些用例的输入与预期没有规格变化，不做修改。

## 具体用例

每条规格条目先照抄 README 规格清单的完整规格文字（同一行内的编号后文字），再给「##### SC-数字」用例说明块与用例引用；组内先正常流程后异常流程。SC-5 复用 SC-1 驱动用例并在其说明块内写明复用口径，不设独立新用例。

### SC-1 serve 两处等待的定时器改走 lite-timer，线上行为不变

完整规格文字（与 README「## 规格」清单逐字一致）：

- **SC-1 serve 两处等待的定时器改走 lite-timer，线上行为不变。** 前置环境：仓库按锁文件正常安装依赖（litenvi-node 已声明）。改动内容：`scripts/atb.mjs` 里等待所用的定时器改为从 `litenvi-node/lite-timer.mjs` 导入的 `setTimeout`，覆盖等待守护进程启动的轮询（每轮 200 毫秒、最多 25 轮）和探活失败后的复探（每次间隔 250 毫秒、最多 10 次）——两处用的是同一个文件内私有函数 `f_sleepMs`，改一处两处生效。预期结果：没有 mock 时它原样转发原生定时器，线上行为不变——轮询间隔、轮数、报错文案（启动失败报「服务启动失败」，端口已有监听但健康持续失败报「已有监听…健康检查未通过」）、退出码都不变；测试把时钟切成虚拟时钟后，这些等待必须挂在 lite-timer 上、能被虚拟推进驱动到退出（等待仍挂在原生定时器上时虚拟推进无效，这是本单红灯判据）。

##### SC-1 启动等待可虚拟驱动且轮询耗尽报错不变

- 前置数据：内存卷中的看板项目与独立注册表；显式空闲端口；守护进程 spawn 被拦截记录（不真启动，健康检查必然持续失败）。
- 真实入口操作：宿主终端工具以 node 运行真实源码入口 `scripts/atb.mjs serve`（显式端口）；测试先进入 lite-timer 虚拟时钟，按「排空待处理事件 → 推进 200 毫秒 → 再排空」逐轮驱动（最多 30 轮，覆盖 25 轮轮询），等 serve 退出。
- 明确预期：serve 在虚拟时钟逐轮推进后退出（等待挂在原生定时器上时推进无效、轮数用尽仍未退出，此为本单红灯判据）；退出码非 0；stderr 报「服务启动失败」（报错文案不变的线上行为面）；恰好观测到一次守护进程启动被拦截。
- 独立观测：serve 退出信号（bash 工具结果）与守护进程 spawn 账本、stderr 真实输出三处互相印证，不只看驱动循环是否结束。
- 现状红灯原因：`f_sleepMs` 仍用全局 `setTimeout`，虚拟推进无效，驱动断言失败。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs","method":"testServeWaitDrivableByVirtualClock"}
```

### SC-2 缺省端口两条用例改虚拟时钟驱动，断言不变，耗时毫秒级

完整规格文字（与 README「## 规格」清单逐字一致）：

- **SC-2 缺省端口两条用例改虚拟时钟驱动，断言不变，耗时毫秒级。** 前置环境：SC-1 已接线，测试文件先 `t_mock` 进入虚拟时钟。用户操作（测试编排）：启动 serve（守护进程被拦截不真启动），按「排空待处理事件 → 推进 200 毫秒 → 再排空」的顺序逐轮驱动，直到 serve 退出；推进之前 serve 已处于等待状态——先后顺序由事件排空保证，不靠并发、不靠真实时间、不靠轮询等待。预期结果：`SC-03 beta 模式缺省端口 7777`（两次 serve，源码启动 + 安装形态命令启动）与 `SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT`（四次 serve）的断言内容不变（观测到的端口档 7777/8888、观测次数），单条用例耗时降到 1 秒以内。

##### SC-2 两种启动方式的缺省端口驱动后保持 7777 / 8888（正常流程）

- 前置数据：内存卷中的看板项目与独立注册表；守护进程 spawn 拦截观测账本。
- 真实入口操作：先 node 源码入口 serve、后安装形态 atb serve，均不带端口参数；每次等待按「排空 → 推进 200 毫秒 → 排空」逐轮驱动到退出。
- 明确预期：两次 serve 均在虚拟时钟逐轮推进后退出（红灯判据）；观测到恰好两次守护进程启动，源码启动端口档 7777、命令启动 8888（原断言逐字保留）。
- 独立观测：驱动退出信号 + 守护进程 spawn 账本端口记录。
- 现状红灯原因：同 SC-1，等待挂在原生定时器上，虚拟推进无效。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs","method":"testBetaDefaultPortIs7777"}
```

##### SC-2 环境注入 ATB_PORT 时缺省端口档仍由启动方式决定（异常流程）

- 前置数据：同上，另在测试进程环境先后注入 ATB_PORT=7777 与 8888（收尾恢复原值）。
- 真实入口操作：每种注入环境下各跑源码启动与命令启动两次不带端口 serve，共四次，全部按「排空 → 推进 200 毫秒 → 排空」逐轮驱动到退出。
- 明确预期：四次 serve 均在虚拟时钟逐轮推进后退出（红灯判据）；源码启动缺省端口仍 7777、命令启动仍 8888，账本次数与启动次数一致（原预期 1～4 逐字保留）。
- 独立观测：同上一条，另核对每轮启动后的账本增量。
- 现状红灯原因：同 SC-1。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs","method":"testDefaultPortIgnoresInheritedAtbPortEnv"}
```

### SC-3 命令模块下发 serve 的缺省端口档同口径虚拟驱动，显式端口档保持真实落定

完整规格文字（与 README「## 规格」清单逐字一致）：

- **SC-3 命令模块下发 serve 的缺省端口档同口径虚拟驱动，显式端口档保持真实落定。** 前置环境：SC-1 已接线；beta 看板已用显式端口真实启动。用户操作（测试编排）：经看板命令模块不带端口下发 serve（守护进程拦截、缺省 7777 档），该 serve 子进程的启动等待按 SC-2 同口径「排空 → 推进 200 毫秒 → 排空」逐轮驱动到退出；驱动结束后还原原生时钟，随后的显式 `--port` 档仍按真实时间经健康闸门应答落定。预期结果：`SC-BUG-20261209-003-02 命令模块下发serve仍为beta模式` 的断言内容不变（模式、端口档、入口路径、执行记录），该用例总耗时只多出看板自身正常启动的时间。

##### SC-3 缺省档下发驱动退出且模式端口档不变、显式档真实落定

- 前置数据：内存卷中的 agent-team-board 项目与独立注册表；beta 看板以显式端口真实启动（健康接口 mode=beta 作为前置基线断言）。
- 真实入口操作：经看板公开接口 `/api/cli/run` 不带端口下发 serve（守护进程拦截、缺省 7777 档），serve 子进程等待按「排空 → 推进 200 毫秒 → 排空」逐轮驱动到退出；驱动结束后还原原生时钟；随后显式 `--port` 下发按既有真实闸门路径落定。
- 明确预期：缺省档 serve 在虚拟时钟逐轮推进后退出（红灯判据）；守护进程环境 ATB_MODE=beta、ATB_PORT=7777；显式档照常走冷启动成功路径；两次守护进程与 serve 子进程入口均为服务同目录文件；atbCli 为源码入口绝对路径且真实存在（原预期 1～4 逐字保留）。
- 独立观测：下发子进程完成信号、守护进程 spawn 账本、`/api/cli/run-status` 执行记录、`/api/dispatch/settings` 配置四处互相印证。
- 现状红灯原因：同 SC-1（下发的 serve 子进程等待同样挂在原生定时器上）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs","method":"testCommandServeStaysBeta"}
```

### SC-4 探活复探用例虚拟驱动，断言不变

完整规格文字（与 README「## 规格」清单逐字一致）：

- **SC-4 探活复探用例虚拟驱动，断言不变。** 前置环境：SC-1 已接线，测试先进入虚拟时钟。用户操作（测试编排）：内存假看板健康接口恒 500，serve 先探活再进入复探（最多 10 次、间隔 250 毫秒），按「排空待处理事件 → 推进 250 毫秒 → 再排空」逐轮驱动到退出。预期结果：`健康检查持续失败时 serve 应明确提示端口已有监听` 的断言内容不变（报错含端口、说明已有监听与健康检查未通过、不谎报已后台启动），单条用例耗时降到 1 秒以内。

##### SC-4 健康持续失败时驱动退出且明确报端口已有监听（异常流程）

- 前置数据：内存项目、日志目录和注册表；内存假看板健康接口恒 500（lite-server 虚拟登记）。
- 真实入口操作：安装形态 `atb serve` 命令启动（显式端口）；测试先进入虚拟时钟，按「排空 → 推进 250 毫秒 → 排空」250 毫秒步进逐轮驱动（最多 20 轮，覆盖 10 轮复探）到 serve 退出。
- 明确预期：serve 在虚拟时钟逐轮推进后退出（红灯判据）；报错含端口号、说明端口已有监听与健康检查未通过、不谎报「已后台启动」（原四条输出断言逐字保留）。
- 独立观测：serve 退出信号与 stdout/stderr 真实输出。
- 现状红灯原因：复探等待挂在原生定时器上，虚拟推进无效。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs","method":"testClearReportWhenHealthKeepsFailing"}
```

### SC-5 虚拟时钟收尾还原，同文件其余用例不受影响

完整规格文字（与 README「## 规格」清单逐字一致）：

- **SC-5 虚拟时钟收尾还原，同文件其余用例不受影响。** 前置环境：SC-2～SC-4 的用例用了虚拟时钟。预期结果：这些用例在收尾时把时钟还原（`t_unmock`），同文件里真实启动看板服务的用例（如 serve-beta-mode 的 SC-01、SC-02、SC-04 至 SC-07）照常以真实时间启动、探活并退出，不因时钟仍冻结而挂起或失败。

##### SC-5 驱动用例收尾还原时钟（复用 SC-1 驱动用例的收尾装配）

- 本规格不设独立新用例：SC-1～SC-4 的每条驱动用例都经共享装配 `i_mockServeClock` 进入虚拟时钟并在用例收尾登记 `t_unmock`（t_mock/t_unmock 显式配对），SC-1 的驱动用例即携带这一收尾事实；若时钟未还原，同文件真实启动用例会因探活等待被冻结时钟卡住而挂起或失败——开发完成后同文件其余用例（SC-01、SC-02、SC-04 至 SC-07、probe-recovery 的复用用例）照常通过，即为 SC-5 的验收事实。此处引用 SC-1 驱动用例作为收尾装配的观测载体（该用例红灯期间同样验证收尾兜底不泄漏）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs","method":"testServeWaitDrivableByVirtualClock"}
```
