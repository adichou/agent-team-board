# REQ-20261212-004 Node 一侧源码直接调用全局定时器的写法迁移到 lite-timer，为升级 lint 规则做准备

- 状态：submitted（待人工接受）
- 创建：2026-12-12T07:16:35.588Z

## 描述

atb-eslint-plugin 项目的 REQ-20261211-001 要让 atb/no-blacklist-module-imports 检出受管代码里对全局定时器的直接调用（浏览器代码目录除外）。那条规则发版后，本仓库一旦升级插件，Node 一侧所有直接调用 setTimeout、clearTimeout 的位置会全部报 lint 错误。本单在升级插件之前把这些位置改走 litenvi-node/lite-timer，使升级后 npm run lint 通过。它和插件那条需求配对：插件先发版，本单完成迁移后，本仓库才能升级插件版本。

### 配对关系

| 项目 | 单号 | 内容 |
| ---- | ---- | ---- |
| atb-eslint-plugin | REQ-20261211-001 | 让 lint 规则检出对全局定时器的直接调用 |
| agent-team-board（本单） | REQ-20261212-004 | 升级插件之前，把 Node 一侧的这类写法迁移到 lite-timer |

顺序：插件先实现并发版 → 本单完成迁移 → 本仓库升级插件版本。本单没有完成之前不要升级插件，否则 `npm run lint` 会失败。

### 背景

- **`lite-timer`**：`litenvi-node` 的定时器门面。源码从它导入 `setTimeout` 等同名函数，线上行为与原生一致；测试把时钟切成虚拟时钟后，这些定时器就由测试推进，不再真实等待。
- **现状**：lint 规则只拦“导入定时器模块”，不拦“直接调用全局的 `setTimeout`”，所以现在的写法都能通过 lint。
- **浏览器代码不在本单范围**：`scripts/web` 下的定时器由测试用页面假时钟 `page.clock` 控制，页面代码不用改，新规则也不检查浏览器代码目录。

### 盘点（2026-12-12）

Node 一侧源码里直接写 `setTimeout(`、`clearTimeout(`、`setInterval(` 的位置共 44 处，分布在 14 个文件：`setTimeout` 25 处、`clearTimeout` 18 处、`setInterval` 1 处。按现在的处理方式分三类：

| 类别 | 文件 | 处数 | 说明 |
| ---- | ---- | ---- | ---- |
| 已经显式从 `lite-timer` 导入 | `scripts/atb.mjs`、`scripts/lib/git-flow.mjs`、`scripts/lib/refine-verification.mjs` | 4 | 写法已是目标形态，新规则不会报 |
| 源码写裸名，由测试侧注入 | `scripts/lib/scheduler.mjs`、`scripts/lib/codex-adapter.mjs`、`scripts/lib/cron-tasks.mjs` | 20 | 测试用模块加载钩子在这些文件源码头部塞入一条 `lite-timer` 的导入，把裸名遮蔽掉；文件本身没有导入语句 |
| 既没导入也没注入 | `scripts/server.mjs`（5）、`scripts/lib/beta-apple.mjs`（4）、`scripts/lib/confirm-store.mjs`（3）、`scripts/lib/case-run.mjs`（2）、`scripts/lib/case-coverage.mjs`（2）、`scripts/lib/build-publish.mjs`（2）、`scripts/lib/perf-log.mjs`（1）、`scripts/lib/beta-flow.mjs`（1） | 20 | 用的是真实定时器，测试的虚拟时钟管不到 |

盘点是按文本搜索做的，没有逐处核对每一处是不是真的全局调用（可能混有同名的自定义函数）。

**盘点复核（2026-12-17，开发前逐处重盘，细账在 design.md）**：与上表有三处出入——`build-publish.mjs` 已在此期间完成显式导入（不再属第三类）；`test-rerun.mjs`（REQ-20261215-001 / REQ-20261214-007 引入的新文件）有 2 处看门狗调用，属第三类，上表漏计；`server.mjs` 实际被 `deferred-mergeback-server-timer` 用例注入（即范围修正里预告的那处）。全部调用逐处核对均为全局调用，无同名自定义函数。

### 规格

1. SPEC-01：Node 一侧源码里需要定时器的地方，一律从 `litenvi-node/lite-timer.mjs` 导入同名函数后使用，不再直接调用全局的 `setTimeout`、`clearTimeout`、`setInterval`、`clearInterval`。
2. SPEC-02：线上行为不变：没有 mock 时 `lite-timer` 原样转发原生定时器，所有定时逻辑的间隔、顺序、清除行为与改动前一致。
3. SPEC-03：本单完成后，用带新规则的插件版本跑 `npm run lint`，Node 一侧没有“直接调用全局定时器”的报错。
4. SPEC-04：本单不升级插件的依赖版本（升级在迁移验收通过之后单独做），所以验收第 3 条用临时方式验证：在不改 `package.json` 的前提下临时装入带新规则的插件跑一次 lint。

### 需要先定的问题：注入这一类怎么处理

第二类（20 处）和插件那条需求的规则写法有冲突，需要先定：

- **冲突点**：新规则按“裸名调用且没有从 `lite-timer` 导入”报错。`scheduler.mjs`、`codex-adapter.mjs`、`cron-tasks.mjs` 是有意写裸名的，靠测试侧注入遮蔽，文件里没有导入语句，新规则会把它们全部报出来。
- **为什么有意写裸名**：`cron-tasks.mjs` 文件头的注释写明，这是 REQ-20261208-006 定下的做法（定时器写裸名，由界面测试经模块加载钩子注入 `lite-timer`）。`scheduler.mjs`、`codex-adapter.mjs` 的注入在 `scripts/tests/lib/dispatch-world.mjs`。
- **两种处理办法**：
  - 甲：这三个文件也改成显式导入，同时撤掉测试侧的注入钩子。全部源码只有一种写法，规则不需要开口子。注意显式导入和注入不能并存：注入是在源码头部再塞一条同名导入，并存会因重复声明直接报语法错误，所以两者必须同一次改。
  - 乙：这三个文件保持注入写法，规则增加一份“按文件豁免”的配置。写法保留两种，规则多一个选项。
- **建议甲**。理由是只有一种写法时，读源码就能看出定时器走的是哪条路，规则也简单；乙会让“哪些文件靠注入”成为需要长期维护的隐性知识。这会改变 REQ-20261208-006 定下的做法，所以由人工定。

**已定（人工确认，2026-12-17）：选甲。** 全部源码只有一种写法——需要定时器的 Node 一侧源码一律显式从 `litenvi-node/lite-timer.mjs` 导入，测试侧的注入钩子全部撤掉，规则不提供按文件豁免。

补充（选甲带来的范围修正）：撤钩子的范围是「所有往源码头部注入 lite-timer 导入的测试钩子」，不限于上面点名的三个文件。已知还有 `deferred-mergeback-server-timer-req-20261211-009.test.mjs` 对 `scripts/server.mjs` 的注入（上面盘点把 `server.mjs` 归在第三类，实际也被这个用例注入），分析时按实际搜索结果列全。显式导入与注入不能并存，两者必须同一次改。

这个问题会同步记到插件那条需求的 README 上，因为它直接影响规则要不要提供按文件豁免。

### 范围补充：测试代码里的裸 `setImmediate`（人工决定，2026-12-17）

lint 规则同样不许测试代码直接用系统定时器。做 REQ-20261217-008（看板装配等待）时查到，还有 5 个测试文件各有一处裸写的 `setImmediate`，用途是「让路排空」——连续让出事件循环，等异步回调落定。它们和等 `atb serve` 无关，REQ-008 不处理，人工决定并入本单：

| 文件 | 归属条目 |
| ---- | ---- |
| `scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` | 文件多单共用；本轮改到的用例属 BUG-20260922-004（「新实例完成确认后旧测试失败不能回退结果」），同文件其余用例分属 BUG-20261027-002、BUG-20261023-001、BUG-20261027-001，本轮未动 |
| `scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` | REQ-20261214-007 |
| `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` | BUG-20261125-001 |
| `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` | BUG-20261204-006 |
| `scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs` | BUG-20261204-006 |

处理口径：按 REQ-008 改 `serve-command-module-mode` 时的同一做法，把「固定让路若干轮」换成等一个可观察的条件（`expect.poll`），不改用例的断言语义。本轮分析已按此修订（2026-12-17）：能等到业务信号的让路点直接轮询该信号（重跑进程结束数、运行账本状态、确认记录状态）；守「不可发生的变化」的让路点（迟到的超时不得改写账本、持锁时另一方不得进入提交），每轮尝试先做一次真实往返再核对不变式——两个 cron 文件经真实回环 socket 请求一次任务列表，refine-autocommit 经虚拟子进程完整执行一次只读 `atb show`——迟到的收尾若回归会在往返期间落定并被断言观察到。后两个 cron 文件本单已因撤注入钩子改过，这次只动让路那几行。逐例修订清单与验证结果见 test-cases.md。

验收追加：本单合入后，`npm run lint` 全仓 0 错误 0 警告（生产代码 43 条与这 5 条测试报错都已清零；2026-12-17 分析轮实测迁移现场全仓 lint 已是 0 错误 0 警告）。

### 范围补充：停表断言上界的修订（人工答复 hold，2026-12-17）

撤注入计数壳后，`cron-idle-catchup-stop-bug-20261212-008` 预期 3 的「补做定时器停表」断言改经 `liteTimer.t_pendingCount()` 只读查询（到期检查次数仍走 ticks.log 留痕计数）。该接口上游 litenvi-node 已实现（REQ-20261217-002）但未随 npm 发版（最新正式版 1.2.0 没有）。人工已答复：断言保留、不弱化，继续用 `t_pendingCount`；原上界 ≤2 是估算值，实测停表后稳定剩 3 个待触发定时器，属用例有误，交回分析修正。本轮分析实测并查明了这 3 个常驻定时器的来源（perf-log 阻塞心跳、派发执行器取单循环、cron 到期检查自排，逐个来源见该用例预期 3 内说明），上界改为 ≤3；不播种延后标记的对照运行停表后同样剩 3、再推进 24 小时计数不变，补做循环若仍自排计数会涨到 4 及以上，断言仍能红。

依赖缺口（人工授权的已知缺口，先例：BUG-20261212-008 SC-06）：npm 正式版 1.2.0 没有 `t_pendingCount`，未做本地链接的环境（CI、其他机器）跑该用例会红。人工授权本单用本地链接（`npm install --no-save ../litenvi-node`，package.json 与锁文件不变）验证并收口；上游发版后另按登记的升级步骤升级依赖，缺口即消除。

## 界面展示

不涉及界面改动：本单只改 Node 一侧源码的定时器导入写法与测试侧的时钟装配、让路排空方式，`scripts/web` 页面代码明确不在范围（见「不在本单范围」），无界面布局、交互或文案变化，不需要 ui-demo.html 演示。

## 不在本单范围

- 升级 `atb-eslint-plugin` 的依赖版本（迁移验收通过后单独做）。
- 浏览器一侧代码（`scripts/web`）。
- 治理具体用例的耗时。迁移后有些等待可以被测试虚拟化，是否利用另行立项。

## 验收标准

- [ ] Node 一侧源码（`scripts/atb.mjs`、`scripts/server.mjs`、`scripts/lib`）里不再有未经 `lite-timer` 导入的 `setTimeout`、`clearTimeout`、`setInterval`、`clearInterval` 调用（如果“需要先定的问题”选乙，则为：除按文件豁免的三个文件外不再有）。
- [ ] 线上行为不变：定时相关逻辑的间隔、顺序、清除行为与改动前一致，`npm test` 中相关用例照常通过。
- [ ] 用带新规则的插件版本跑 `npm run lint`，没有“直接调用全局定时器”的报错（新规则发版前，用插件仓库的本地版本验证）。
- [ ] 如果选甲：测试侧给这三个文件注入 `lite-timer` 的钩子已撤掉，相关用例在虚拟时钟下照常通过。
- [ ] 本单不改 `package.json` 里 `atb-eslint-plugin` 的版本。
