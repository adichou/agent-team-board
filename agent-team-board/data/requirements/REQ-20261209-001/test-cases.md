# 测试用例 — REQ-20261209-001 定时测试改为分步编排：先跑 lint，通过后再跑 test:coverage，恢复分支覆盖率采集

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本单新登记 10 条红灯用例（全部真实执行、当前为有效断言红灯，实现后转绿）：

| 规格维度 | 用例 | 文件 | 说明 |
| ---- | ---- | ---- | ---- |
| SPEC-01 两段顺序与阶段窗口 | SC-2S-01 | scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs | 浏览器黑盒（npm 替身两段分支 + 闸门 + 虚拟时钟） |
| SPEC-02 lint 失败短路 | SC-2S-02 | 同上 | 提 Bug 与阶段未执行 |
| SPEC-03 覆盖率采集与显示 | SC-2S-03 / SC-2S-04 | scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs | all files 行取值、界面覆盖率行、无报告时如实记未采集 |
| SPEC-04 缺 lint 脚本 | SC-2S-05 / SC-2S-08 | 同上 | 不执行任何调用、提 Bug 不重复、补齐后恢复；双缺失两提示一 Bug |
| SPEC-05 缺 test:coverage 脚本 | SC-2S-07 / SC-2S-08 | 同上 | lint 照常执行、不回退 npm test |
| SPEC-06 阶段进度跟随两进程 | SC-2S-06 | scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs | 运行中卡片阶段行随进程切换 |
| SPEC-07 真实执行 | SC-2S-09 / SC-2S-10 | scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs | 真实 atb serve + 真实夹具项目，不替身 |

执行命令（单文件）：

- `node --test --test-name-pattern "^(SC-2S-01|SC-2S-02|SC-2S-06)"$ scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs`
- `node --test scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs`
- `node --test scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`

SPEC-07 的「当前项目」落成契约一致的临时夹具项目（真实 npm、真实脚本、真实覆盖率输出），原因：本仓库 `npm run test:coverage` 是全量套件（数分钟量级）且套件内含本用例自身，套娃执行会无限递归；refine 核验窗为单文件 60 秒。详见该文件头注释。

### 既有用例影响（修订登记）

排查范围：全部 stub npm 并触发定时测试运行的用例（不只 README 点名的三个文件）。修订依据统一为：REQ-20261209-001 SPEC-01 改变执行编排（两段调用、启动前检查 package.json 脚本配置、阶段分界改按进程边界、SPEC-02 确定性归因取消「无法判断」分支），逐条修订如下（全部已直接修改；其中 cron-stage-marker 与 cron-stage-view 两文件第一轮分析漏改，开发交回后于 2026-12-10 按同族文件口径补齐——补齐前两文件与 dev 零差异、断言与新编排直接冲突）：

| 文件 | 修订内容 | 依据 |
| ---- | ---- | ---- |
| cron-run-trigger-req-20261030-001 | 替身两段化+种子；4 处命令断言改为两段序列；2 处 poll 放宽为 ≥1（新实现下 lint 立即通过后闸门挂测试段） | SPEC-01 |
| cron-run-now-req-20261130-004 | 同上；5 处命令断言（含双运行 4 项序列） | SPEC-01 |
| cron-run-failure-req-20261030-001 | 同上；3 处命令断言；SC-CR-05 lint 失败配置同步进 lint 段 | SPEC-01/02 |
| cron-dispatch-history-bug-20261130-004 | 同上；4 处命令断言 | SPEC-01 |
| cron-coverage-duration-req-20261203-003 | 同上；1 处命令断言（覆盖率输出的输入源改为 test:coverage 段） | SPEC-01/03 |
| cron-coverage-qa-req-20261203-003 | 序列替身改为 lint 段直通、序列只按测试段消耗；种子 | SPEC-01 |
| cron-stage-run-req-20261204-001 | 同上；5 处命令断言；SC-01 的标题行写入改为「释放 lint 进程」（阶段分界=进程边界，时间值不变）；SC-12 从「无法判断」改为 lint 失败确定性归因（截断不再造成单流歧义） | SPEC-01/02 |
| cron-stage-marker-req-20261204-001 | 同上；2 处命令断言改两段序列、两例各补 1 处运行开始的 lint 先行断言；SC-08 标题行/TAP 标志判定改为进程边界并按新口径更名（时间值不变）；SC-09「分界未识别→耗时未记录」态取消、按新口径更名并改断言两段耗时取自各自进程窗口（lint 12 秒、测试 5 秒） | SPEC-01 |
| cron-stage-view-req-20261204-001 | 同上；SC-10 双运行命令断言改两次运行各两段的 4 项序列并补运行开始的 lint 先行断言，1 处 test 标题行写入改释放 lint 进程；SC-05/06/07 仅替身两段化与种子（用例断言不变，实现后闸门落 lint 段） | SPEC-01 |
| cron-stage-qa-req-20261204-001 | 同上；9 处命令断言；SC-14（切分标题行）、SC-15（pretest 标题行）、终止场景、SC-22 的标题行写入改释放 lint / 进程边界（时间值不变），SC-14/15 按新口径更名 | SPEC-01/02 |
| cron-truncated-output-bug-20261201-003 | 替身两段化+种子；3 处命令断言；SC-TR-03「无法判断」改为 lint 失败确定性归因（同 SC-12）；SC-TR-01/02 的截断口径不变 | SPEC-01/02 |
| cron-stage-verdict-bug-20261207-003 | 替身两段化+种子；1 处命令断言 | SPEC-01 |
| cron-failure-attribution / failure-message / failure-message-variants / rerun-paths / rerun-timeout / auto-bug-return / manual-dev-defer / mergeback / resolve / duration-qa-branches / duration-whole-round / tasks-result-run / tasks-result-qa | 替身两段化+种子（无命令断言，行为保持：旧实现走测试段、新实现 lint 直通后闸门/输出落在测试段） | SPEC-01 |
| cron-footer-bug-20261130-001 / cron-footer-bug-20261201-004 | 卡片说明文字断言改为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」中英文（实现落地 i18n.js 前为红灯） | 界面展示节 |
| bin cron-shutdown-paths / abort-group-kill / shutdown-cleanup | 挂起挪到 lint 段（第一段进程整组终止/关停语义不变）+种子；spawned 计数含义不变 | SPEC-01 |

不修订：`scripts/tests/config/package.test.mjs` 的护栏用例（README 明确保留）；`cron-tasks-ui-req-20261030-001`、`cron-tasks-result-req`、`cron-tasks-result-link-i18n`（种子历史记录展示，不触发运行，历史摘要文字属账本数据）。

开发注意：`scripts/web/i18n.js` 的卡片说明文案键需按界面展示节更新（中英文同步，属本单开发内容，分析阶段不改业务源码）。

### 第 2 次交回分析修订（run-20261210-895 交回 → run-20261210-072428-9c67 续分析，2026-12-10）

开发轮发现上一轮修订的 11 条他单既有用例自身矛盾（断言与所在文件自己的替身装配不一致、数学上不可能、断言已被本单设计取消的状态），在任何符合 SPEC-01/02 的实现下都无法通过；开发按铁律未改这些已确认用例，交回分析复核。本轮逐条修订如下：**用例名与函数名保持不变**（他单条目文档的引用块按名字解析，改名会产生悬空引用）；每条改到与 SPEC-01/02 及其所在文件自己的替身装配一致；不删除用例、不放宽断言，修订后断言的都是规格要求的正确行为。共同背景：两段编排下 npm 替身按 argv 分支回应（`['run','lint']` 段与 `['run','test:coverage']` 段）；部分文件替身是「lint 段即时通过、闸门只挂测试段」，另一部分是「两段共用一份按到达序的闸门（首段入闸门的是 lint 进程）」，命令断言必须跟着所在文件的装配走。

| 用例（所在文件） | 本轮修订内容 | 依据 | 实测 |
| ---- | ---- | ---- | ---- |
| cron-stage-qa SC-13 | 结尾命令断言从两段序列改为只含 lint 段：闸门首段（lint 进程）全程挂起不释放，lint 通过前测试进程不得启动；场景注释写明挂起段是首段 lint | SPEC-01；evidence 矛盾 2 | 文件 13/13 通过（含本条） |
| cron-stage-qa SC-15 | 结尾命令断言改为只含 lint 段：lint 段退出码 1 即按 SPEC-02 失败收尾，测试进程不启动、无失败重跑（用例前段断言 stages.test='not-run'、lint.ok=false 本就与此一致）；注释里「npm test 非零退出」改为「lint 进程非零退出」 | SPEC-02；evidence 矛盾 3 | 同文件 13/13 通过 |
| cron-stage-qa SC-17 | 结尾断言从 `calls.length === 1` 改为两段序列：用例中途已等待 calls=2（测试段启动），终止发生在测试段进行中、终止后不派生新进程，两条断言原本不可能同时成立；注释同步 | SPEC-01/06；evidence 矛盾 1 | 同文件 13/13 通过 |
| cron-stage-qa SC-21 | 「Not recorded」占位断言改为两段各记进程窗口耗时（英文 Under 1s）并断言不再出现未记录占位：该态是旧单流「分界未识别」产物，本单阶段分界改按进程边界后取消（同族 cron-stage-marker SC-09 口径）；注释与文件覆盖面说明同步 | SPEC-01（取消未记录态）；evidence 矛盾 5 | 同文件 13/13 通过 |
| cron-stage-qa SC-24 | 输入改为先释放 lint 进程（退出码 0）等测试段启动并挂起，再把失败 TAP 给测试段：原写法把失败 TAP + 退出码 1 给了闸门首段（lint 进程），按 SPEC-02 只能落 lint 失败分支，重跑两轮 / 提 Bug / test 阶段 had-failures 断言不可达；用例盯的「本轮结论行」失败态与重跑语义不变 | SPEC-01/02；evidence 矛盾 4 | 同文件 13/13 通过 |
| cron-run-trigger SC-CR-03 | 「npm 应已进入调用」断言 `calls.length === 1` 改为等待并断言两段序列：该文件替身 lint 段即时通过，运行挂起时挂起的是 test:coverage 段，calls=2；注释同步 | SPEC-01；evidence 矛盾 6 | 文件 10/10 通过（含本条） |
| cron-run-now SC-MR-06 | 「被拒绝不应再调用 npm」断言 `calls.length === 1` 改为 2 并写明任务 A 两段各一次（同上装配），拒绝 B 不得追加调用；注释同步 | SPEC-01；evidence 矛盾 7 | 文件 10/10 通过（含本条） |
| cron-truncated-output SC-TR-03 | 同一用例三处互斥断言改齐：保留 lint.ok=false 与摘要「lint 失败，测试未运行」断言（SPEC-02 进程边界确定性归因）；「Bug 正文不含『测试未运行』」改为「随运行摘要如实含『测试未运行』」；界面 `.cron-lint-note` 从不显示改为可见且写明 lint 失败（README 界面设计节：反馈与既有 lint 失败展示一致）；场景注释重写为本单新形态（原「无法判断」形态在 lint 段不再存在） | SPEC-02＋README 界面设计节；evidence 矛盾 8 | 文件 3/3 通过（含本条） |
| cron-abort-group-kill SC-BUG6-01 | spawn 账本断言从查 `args[0]==='test'` 的调用改挂到 lint 段（`['run','lint']`）：两段编排下不再有 npm test spawn（新用例 SC-2S-01 钉死）；替身给 lint 段补登记退出信号（被人工终止的当前段可观测）；注释与提示文字同步 | SPEC-01；evidence 矛盾 9 | 文件 1/1 通过（含本条） |
| cron-shutdown-paths SC-BUG6-QA05 | 替身给 lint 段（挂起段）补登记退出信号：原 exitSignals 监听登记在已死的 `argv[0]==='test'` 分支里，lint 进程被 SIGKILL 后恒为 0，「应退出」断言不可能过；提示文字与场景注释写明挂起段即首段 lint | SPEC-01；evidence 矛盾 10 | 文件 3/3 通过（含本条） |
| cron-shutdown-paths SC-BUG6-QA06 | 替身首轮失败 TAP / 退出码 1 从已死的 `argv[0]==='test'` 分支移到 test:coverage 段：原样下测试段即时退出 0、运行直接通过、永不进重跑，「首轮失败后应启动重跑」不可能过；QA07 调用补 `firstRoundExitCode: 0` 保持「整轮先落账再关停」场景（回归实测保持通过） | SPEC-01；evidence 矛盾 11 | 文件 3/3 通过（含 QA07 回归） |

附随修正（同文件、非断言类）：cron-stage-qa 替身的 spawnError 派发从 setImmediate 恢复为 queueMicrotask——这是上一轮分析修订带入的 lint 错误（违反 atb/no-fixed-sleep-in-test，属分支基线 35 条既有诊断之一），恢复后事件面不变（SC-23 实测通过佐证），该文件自此 lint 0 诊断；SC-13/15/16/17 场景注释里残留的「npm 只执行一条 test」等旧口径描述按两段编排同步（仅注释，不改断言）。

本轮验证记录（全部在工作区实测）：

- 逐文件 `node --test`（全部通过）：`cron-stage-qa-req-20261204-001` 13/13（SC-13/15/17/21/24 在内）、`cron-run-trigger-req-20261030-001` 10/10（SC-CR-03）、`cron-run-now-req-20261130-004` 10/10（SC-MR-06）、`cron-truncated-output-bug-20261201-003` 3/3（SC-TR-03）、`cron-abort-group-kill-bug-20261204-006` 1/1（SC-BUG6-01）、`cron-shutdown-paths-bug-20261204-006` 3/3（SC-BUG6-QA05/QA06，QA07 回归保持）。
- 定向 `npx eslint`（0 错误 0 警告；未改 lint 规则 / 配置 / 忽略项）：上述 6 个测试文件全部通过。

### 第 3 次交回分析修订（开发轮 run-20261210-898 同步 dev 合并解结后交回 → run-20261210-082841-7f53 续分析，2026-12-10）

开发上报时同步 dev 带入 REQ-20261208-006（界面测试时钟统一到 page.clock、lite-browser-timer 退役、调度器从固定间隔轮询改为按下一到点时刻自排 setTimeout），与本单已修订用例在 8 个文件相撞。开发者解结全部 36 个冲突块并复跑验证后交回分析：合并后本单 10 条 SC-2S 全绿、定向 lint 0/0，cron 相关 37 文件 182 例中 19 例失败——实现经探针验证正确（调度触发 251ms 内正确落 failed，两段编排、摘要、提 Bug 全对），失败均为用例侧适配问题，修复要改已确认用例正文或替身装配，故交回分析。本轮逐项修订如下，**用例名与函数名全部保持不变**（他单条目文档的引用块按名字解析），预期值全部不变、只改等待方式或替身装配，不删除用例、不放宽断言。

#### dev 同步合并解法登记（8 文件，开发轮完成合并适配，本单断言值未动）

涉及 `cron-run-trigger-req-20261030-001`、`cron-stage-marker-req-20261204-001`、`cron-stage-qa-req-20261204-001`、`cron-stage-run-req-20261204-001`、`cron-stage-verdict-bug-20261207-003`、`cron-stage-view-req-20261204-001`、`cron-tasks-result-qa-req-20261204-002`、`cron-tasks-result-run-req-20261204-002`。解法统一为：保留本单已确认的两段编排断言值（命令序列、lint 失败短路、阶段窗口时间值），采纳 REQ-20261208-006 的 pageClock 装配与「对状态本身轮询等待」结构；`cron-stage-marker` 文件头注释合并了两侧说明；`cron-run-trigger` 有 3 处断言在第二段 spawn 前执行（dev 调度压缩后第二段晚一个事件轮），按该文件 SC-CR-03 已确认的「等待两段序列」口径补 `expect.poll` 装配等待，断言值未动。依据：本单 SPEC-01/02（断言值不变）＋ REQ-20261208-006 同型装配。

#### 本单 2 个新测试文件的时钟迁移登记（开发轮完成合并适配，断言值未动）

`cron-two-step-order-req-20261209-001` 与 `cron-two-step-scripts-req-20261209-001`：timerMock 改为 pageClock、`f_refresh` 改为 `i_runPollCycle`（lib 统一口径）、`f_openGlobal` 补 50ms i18n 冲刷；断言值未动。合并后实测 8/8（两个 ui 文件）＋ 2/2（真实执行 bin 文件）全绿。

#### 19 例失败用例修订（本轮，工作区实测）

合并后调度器不再固定间隔空转，运行账本行落盘后终态与第二段 spawn 比旧调度晚一个事件轮到达。以下 17 例在「账本行出现」后立即断言终态或两段序列，读到中间态（`running` 或只有 `['run','lint']`）；修复＝改为等价轮询等待（预期值不变，超时/消息沿用 REQ-20261208-006 在其文件里的同型写法）。SC-BUG6-06 是另一形态（见 表末），也属用例侧适配。

| 用例（所在文件） | 原断言与失败形态 | 本轮修订 | 依据 |
| ---- | ---- | ---- | ---- |
| cron-run-failure SC-CR-04 / SC-CR-05 / SC-CR-06 | 账本行出现后 `assert.equal(run.status,'failed')` 实读 `'running'` | 改为对 `f_runs(f)[0]?.status` 的 `expect.poll` 等 `'failed'`；SC-CR-06 第二轮另对 `f_runs(f)[1]?.status` 轮询 | 本单 SPEC-01/02 断言值不变；REQ-20261208-006 状态轮询同型口径 |
| cron-dispatch-history SC-004-01 / 02 / 03 / 05 | 账本行出现后 deepEqual 两段序列，实读只有 `['run','lint']`（第二段 spawn 晚一个事件轮） | deepEqual 前补 `expect.poll(calls.length).toBe(2)` 装配等待（与 cron-run-trigger SC-CR-03 合并轮同款）；文件补 `expect` 导入 | 本单 SPEC-01 断言值不变 |
| cron-failure-attribution SC-B8-10 / SC-B8-11 | 账本行出现后直断状态 `'ok'` / `'failed'`，实读 `'running'` | 改为状态 `expect.poll` 等 `'ok'` / `'failed'` | 同上 |
| cron-failure-message SC-BUG-20261205-005-01 | 账本行出现后直断状态 `'failed'`，实读 `'running'` | 同上 | 同上 |
| cron-failure-message-variants SC-BUG-20261205-005-02～05（4 例） | 公共装配 `f_runCronWithTap` 在运行中就取 `run` 快照，4 例拿到 `'running'` 时刻的账本行（failures 为空、状态非 failed） | 装配函数补状态 `expect.poll` 等 `'failed'` 后再取快照；4 例断言一行未动 | 同上 |
| cron-manual-dev-resolve SC-MD-02 / SC-MD-03 / SC-MD-04 | 账本行出现后直断状态 `'ok'`，实读 `'running'` | 改为状态 `expect.poll` 等 `'ok'` | 同上 |
| cron-rerun-timeout SC-BUG6-06 | 非观察时序：调度器按下一到点自排后，两轮重跑超时收尾落在整分钟上，收尾时刻被当作未处理的到点分钟、同一推进窗口立即另起新一轮运行并派生第 3 次 `node --test`（`reruns.length` 3≠2） | 装配改为每小时单到点分钟任务（`7 * * * *`，与 cron-tick-idle 同型；下一次到点 11:07 落在观测窗口外）；首次推进输入 61_000→391_000ms；文件头与推进处注释同步改写；断言值全部不变 | 本单 SPEC-01 断言值不变；REQ-20261208-006 tick-idle 文件同型装配口径 |

证据更正：run-20261210-898 把 3 条 manual-dev 失败记为「mergeback SC-MD-02、defer SC-MD-03、resolve SC-MD-04」，经复跑核实三条失败全部在 `cron-manual-dev-resolve-req-20261201-011`（mergeback 只含 SC-MD-05、defer 只含 SC-MD-01/06，均通过、未改）。

| 替身装配修订（1 例） | 原形态 | 本轮修订 | 依据 |
| ---- | ---- | ---- | ---- |
| cron-tick-idle「拨快一小时到期检查触发降到个位数且任务照常启动」（REQ-20261208-006 新增文件，不在本单分析轮修订清单内） | npm 替身未种 `/mock/project/package.json`：按本单 SPEC-04 脚本缺失不 spawn 任何进程，`calls` 恒 0，「到点任务应启动 npm」不可能过 | 替身补种子（lint 与 test:coverage 两脚本齐全，与既有一批 cron 文件的「两段化+种子」同型），`setup` 接 `fs`；用例断言一行未动 | 本单 SPEC-04（脚本缺失口径的替身种子装配） |

本轮验证记录（全部在工作区实测）：

- 修订的 8 个文件逐文件 `node --test` 全绿：`cron-run-failure-req-20261030-001` 10/10、`cron-dispatch-history-bug-20261130-004` 5/5、`cron-failure-attribution-bug-20261201-008` 2/2、`cron-failure-message-bug-20261205-005` 1/1、`cron-failure-message-variants-bug-20261205-005` 4/4、`cron-manual-dev-resolve-req-20261201-011` 3/3、`cron-rerun-timeout-bug-20261204-006` 1/1（耗时由修订前 49 秒降到 1.2 秒）、`cron-tick-idle-req-20261208-006` 1/1。
- cron 相关 37 个测试文件全量复跑：182 例 182 过（修订前 163 过 19 败）。
- 本单 10 条 SC-2S 用例全绿：cron-two-step-order 3/3、cron-two-step-scripts 5/5、cron-real-two-step 2/2。
- 定向 `npx eslint`（0 错误 0 警告；未改 lint 规则 / 配置 / 忽略项）：上述 8 个修订文件全部通过。

## 具体用例

### SPEC-01 分两步执行

分两步执行**：前置环境：项目的 `package.json` 里有 `lint` 和 `test:coverage` 两个脚本，定时任务已启用。操作：定时测试到点触发。预期结果：定时任务先执行 `npm run lint`，该进程退出码为 0 后再执行 `npm run test:coverage`；两个进程按顺序各执行一次，不再执行 `npm test`。运行记录里「静态检查」阶段的起止时间取自 lint 进程，「全量测试」阶段取自测试进程。

#### 正常流程

##### SC-2S-01 先执行 npm run lint 通过后再执行 npm run test:coverage

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs","method":"testTwoStepRunsLintThenCoverage"}
```

#### 异常流程

豁免专用用例：SPEC-01 的异常面（lint 失败、脚本缺失）分别由 SPEC-02/04/05 的专用用例覆盖，本规格不再单列。

### SPEC-02 lint 失败时不跑测试

lint 失败时不跑测试**：前置环境：同 SPEC-01，lint 进程退出码非 0。预期结果：不执行测试进程；运行记为失败，摘要说明「lint 失败，测试未运行」并带出 lint 输出里的错误摘要；「全量测试」「失败重跑」两个阶段显示为未执行；按既有规则自动提 Bug。

#### 正常流程

##### SC-2S-02 lint 失败时测试不执行并按失败落账提 Bug

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs","method":"testLintFailureStopsBeforeTests"}
```

##### SC-2S-10 真实 lint 失败时测试未被启动

真实执行（不用替身）：真实 atb serve 服务 + 真实夹具项目，lint 脚本真实退出码 1。

```code-ref-js
{"path":"scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs","method":"testRealLintFailureKeepsTestsUnstarted"}
```

### SPEC-03 恢复分支覆盖率采集

恢复分支覆盖率采集**：前置环境：同 SPEC-01。操作：定时测试执行完毕。预期结果：运行记录的 `coverage.branch` 是本轮输出里「all files」行的分支覆盖率（保留两位小数），不再为空；界面上重新显示「分支覆盖率 ◇%」这一行；基准比较和下降告警沿用 REQ-20261203-003 的规则。比较基准仍取「最近一次成功且采集到覆盖率的运行」，在没有这样的历史运行之前显示「暂无比较基准」。

#### 正常流程

##### SC-2S-03 从 test:coverage 输出采集 all files 分支覆盖率并恢复界面显示

per-file 行与 all files 行取不同值，钉「取 all files 行」；无历史基准显示「暂无比较基准」。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs","method":"testCoverageCollectedFromCoverageScript"}
```

#### 异常流程

##### SC-2S-04 输出没有覆盖率报告时摘要如实写未采集

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs","method":"testMissingCoverageReportStaysHonest"}
```

豁免专用用例：基准下降告警规则沿用 REQ-20261203-003，其既有用例（cron-coverage-duration-req-20261203-003 / cron-coverage-qa，本轮仅修订输入源）继续覆盖，不重复登记。

### SPEC-04 项目没有 lint 脚本时记为失败并提 Bug

项目没有 lint 脚本时记为失败并提 Bug**：前置环境：项目的 `package.json` 没有 `lint` 脚本。预期结果：不执行任何检查或测试；运行记为失败，摘要写明「项目未配置 lint 脚本，无法执行静态检查」；「静态检查」「全量测试」「失败重跑」三个阶段都显示为未执行；按既有规则自动提 Bug（与 lint 失败同一个 Bug 规则，不重复提单）。配置好 `lint` 脚本后下一轮正常运行。

#### 正常流程

##### SC-2S-05 没有 lint 脚本时记失败提 Bug 且补齐后恢复

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs","method":"testMissingLintScriptFailsWithoutRunning"}
```

#### 异常流程

##### SC-2S-08 两个脚本都缺失时两个提示都出现且只提一个 Bug

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs","method":"testBothScriptsMissingSingleBug"}
```

### SPEC-05 项目没有 test:coverage 脚本时记为失败并提 Bug

项目没有 test:coverage 脚本时记为失败并提 Bug**：前置环境：项目的 `package.json` 没有 `test:coverage` 脚本。预期结果：不执行测试；运行记为失败，摘要写明「项目未配置 test:coverage 脚本，无法采集分支覆盖率」；「全量测试」「失败重跑」两个阶段显示为未执行；按既有规则自动提 Bug（不重复提单）。不回退到 `npm test`：回退会跑出一轮没有覆盖率的结果，正是上一轮失效没有被及时发现的原因。lint 脚本存在时照常先执行 lint，lint 的结果按 SPEC-01、SPEC-02 处理。

#### 正常流程

##### SC-2S-07 没有 test:coverage 脚本时 lint 照常执行且不回退 npm test

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-scripts-req-20261209-001.test.mjs","method":"testMissingCoverageScriptRunsLintOnly"}
```

#### 异常流程

豁免专用用例：双脚本缺失的异常组合已由 SPEC-04 组的 SC-2S-08 覆盖（同一用例交叉引用，不重复计数）。

### SPEC-06 阶段进度如实反映两个进程

阶段进度如实反映两个进程**：前置环境：定时任务正在运行。操作：查看运行中的任务卡片。预期结果：lint 进程运行期间「静态检查」阶段显示进行中；测试进程开始后「全量测试」阶段显示进行中，「静态检查」显示已通过。失败重跑、超时、人工终止的行为与改动前一致。

#### 正常流程

##### SC-2S-06 运行中阶段进度跟随两个进程切换

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs","method":"testStageProgressFollowsTwoProcesses"}
```

### SPEC-07 有一条例外执行的真实用例

有一条例外执行的真实用例**：前置环境：当前项目（有 `lint` 和 `test:coverage`）。操作：用例直接调用定时任务的执行入口，真实执行两个脚本（不用替身）。预期结果：执行记录里有分支覆盖率，且是大于 0 的数。这条用例用来防止「前提被悄悄拿掉而用例全绿」再次发生。

#### 正常流程

##### SC-2S-09 真实执行两个脚本读到大于 0 的分支覆盖率

真实 npm 按夹具 package.json 真实派发两个脚本，真实 V8 覆盖率输出，标记文件独立佐证两进程都执行过。

```code-ref-js
{"path":"scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs","method":"testRealExecutionCollectsBranchCoverage"}
```

#### 异常流程

豁免专用用例：真实执行的异常分支即 SPEC-02 的 SC-2S-10（真实 lint 失败），已在 SPEC-02 组登记，不重复计数。
