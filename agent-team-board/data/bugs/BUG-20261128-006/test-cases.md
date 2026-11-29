# 测试用例 — BUG-20261128-006 「待人工确认提交」挂起在退回已计划后关不掉，卡住后续派发

> 本单为 Bug 分析轮：只登记**本单新行为**的红灯用例，每例当前都是真实断言红灯，待开发实现后转绿。预期行为编号（EXPECT-01～05）见 [README.md](./README.md) 的「预期行为」一节。

## 用例统计

新增登记 **7 例**，全部是真实行为的黑盒用例（真实 atb 命令行子进程 / 真实浏览器页面 + 生产前后端），无占位断言、无跳过、无待办。命令行 3 例在 `scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs`，页面 4 例在 `scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs`。

| 预期行为 | 用例 | 数量 | 实际文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 退回已计划时自动作废提交挂起并保留失败现场 | SC-01 | 1 | bin 文件 → `test_SC_01_退回已计划作废提交挂起并保留失败现场` |
| EXPECT-02 作废后队列照常派发与认领 | SC-02 | 1 | bin 文件 → `test_SC_02_退回已计划后本条挂起作废且队列照常派发与认领` |
| EXPECT-03 面板「解除挂起」入口（含失败与放弃时的恢复） | SC-04、SC-05、SC-06 | 3 | ui 文件 → `test_SC_04_解除挂起入口作废记录且不触发核验`、`test_SC_05_解除挂起失败保留现场且可重试`、`test_SC_06_放弃解除挂起不改变记录` |
| EXPECT-04 作废后的新一轮不与旧记录混淆 | 无 | 0 | 未覆盖（见下方说明） |
| EXPECT-05 不改变的范围（作废只作用于本条、分析挂起无入口） | SC-03、SC-07 | 2 | bin 文件 → `test_SC_03_作废只作用于被退回条目其他挂起不阻塞队列`；ui 文件 → `test_SC_07_分析类挂起不提供解除入口且接口拒绝` |

「bin 文件」「ui 文件」分别指上面两个测试文件的完整路径。

### 未覆盖范围（如实说明，不计入通过）

- **EXPECT-04 作废后的新一轮声明不与旧记录混淆**：需要通过真实上报再次制造「提交不完整」才能走到新一轮声明，装配成本高且依赖既有「声明新一轮前归档上一轮」逻辑，本轮未新增用例；开发与验收时需人工在真实环境走一遍「作废 → 重新认领 → 上报再次挂起」，核对轮次号加一、旧轮归档。
- EXPECT-01 的异常（作废落账失败时退回整体不生效）、EXPECT-03 异常流程里的「核验任务运行中返回 409」「已闭环记录拒绝解除」「重复解除幂等」：属于分析建议口径，待人工确认后再补用例。
- 队列此前因挂起被暂停时「一并解除暂停」（EXPECT-02 原分析建议）：**已随 REQ-20261129-001 作废**——挂起不再暂停批次，没有暂停可解除，不再需要覆盖。
- 升级前旧现场（项目实施占用上留着挂起标记）下的认领拦截与解除：由 REQ-20261129-001 的 SC-D07 覆盖，本单不重复登记。本单 SC-01 仍带这枚标记播种，只验证「退回会解除属于本条目的标记」。
- 退回已计划的看板入口（详情抽屉「退回已计划」按钮）：既有用例 SC-REQ-FLOW-06 / 07 已覆盖该按钮本身；本单命令行用例用等价的 `atb status <ID> planned` 驱动同一段生产逻辑（`i_setStatus`），页面侧再点一次只证明按钮仍通向同一逻辑，不重复登记。
- 真实工作区合回失败现场（worktree.state = merge-failed）：用例按运行时账本形状直接播种挂起初始状态，不重新走一遍合回失败；「挂起如何产生」不是本单缺陷所在。

### 用例影响与修订依据（先记录，再改可执行文件）

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-FLOW-06 开发中退回已计划 | `scripts/tests/ui/requirements/requirements-transitions.test.mjs` → `test_SC_REQ_FLOW_06_开发中退回已计划` | EXPECT-01（条目侧既有行为不变） | 该用例的条目没有提交挂起记录；输入、预期、副作用均不变 | 保留：本单只在「名下有提交挂起」时追加作废动作，无记录时路径不变 | `node --test scripts/tests/ui/requirements/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-07 待测试退回已计划 | 同上文件 → `test_SC_REQ_FLOW_07_待测试退回已计划` | EXPECT-01（同上） | 同上 | 保留：同上 | 同上 |
| 使用 `i_seedDevelopConfirm` 的确认面板既有用例（confirms、verify-async、confirm-diff、confirm-scoped-tests、confirm-multi-instance 等） | 各自原文件原方法 | EXPECT-03（面板新增按钮）、EXPECT-05（三个既有按钮行为不变） | 仅在面板底部多一个「解除挂起」按钮；既有按钮的 id、文案、行为不变；既有用例均按按钮 id 或名称定位，未断言按钮总数 | 保留：不改既有断言与装配。新增按钮默认出现，不触发任何自动请求，不影响这些用例的观测面 | 开发阶段跑 `node --test scripts/tests/ui/tasks/*.test.mjs scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` 核对 |

**第三次修订（2026-11-29，人工退回分析）：与 REQ-20261129-001 的规格冲突**

REQ-20261129-001 定稿「一条待人工确认提交只暂停该条目，批次不暂停，其他条目照常派发和认领」，并已合入 dev。本单 SC-02、SC-03 的断言建立在被它取消的「项目级挂起」上，合并后两条用例失败（失败点都是「队列应为挂起，实际 continue」）。人工确认**以 REQ-20261129-001 为准**，故修订如下。没有删除用例；被取消的行为由规格证明已不存在，替代验证见「修订动作」一列。

| 用例编号与名称（修订后） | 实际文件 / 方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-02 退回已计划后本条挂起作废且队列照常派发与认领（原名「作废后批次恢复派发且其他条目可以认领」） | bin 文件 → `test_SC_02_退回已计划后本条挂起作废且队列照常派发与认领` | EXPECT-02：从「作废后队列恢复」改为「挂起期间队列不暂停；作废关掉本条记录」 | 基线由「退回前 stop + 队列挂起含 A」改为「退回前 continue 且不是队列挂起」；新增「退回后 A 的确认记录为 cancelled」「退回后 check 为 continue」 | 修改：原基线断言的项目级挂起已取消。后半段（领 B、未收尾不派第二条、收尾后领 A、A 可认领）原样保留——它验证的「本条记录关掉后能重新入队」正是本单在现行规格下要保证的事 | 同下方命令 ①，另在 ② 核对转绿 |
| SC-03 作废只作用于被退回条目其他挂起不阻塞队列（原名「其他条目的真实待确认提交仍然挂起队列」） | bin 文件 → `test_SC_03_作废只作用于被退回条目其他挂起不阻塞队列` | EXPECT-05 第一条：从「别的条目等确认时队列挂起、认领被拒」改为「它的记录原样保留、只暂停自己、队列不挂起、认领其他条目成功」 | 预期由「stop + 提示含 C；claim D 被拒且提示项目挂起」改为「退回前后 check 均为 continue；A 记录 cancelled、C 记录仍 waiting、C 仍开发中；claim D 成功进入开发中；C 记录不被改动」；播种改为不带项目实施占用挂起标记（`legacyOccupancy: false`） | 修改：「队列挂起、认领被拒」是取消的行为。「C 的记录不被作废」原样保留并加强（追加 A 已作废、C 状态不变、认领 D 后 C 记录不变）。播种要改的原因：REQ-20261129-001 之后真实流程不再写那枚占用标记，带它的现场只存在于升级前旧数据，系统对它仍按项目级挂起拦截——不改播种，测到的是旧现场的拦截而不是现行流程 | 同上 |

两条用例含义已反转，方法名一并改准，统计表与下文引用已同步。

本轮执行命令与结果：

- ① 分析工作区（代码为 dev，**不含** REQ-20261129-001）：`node --test scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` → pass 1、fail 2。SC-02 失败于「A 挂起期间批次不应报队列挂起」，SC-03 失败于「A、C 挂起期间批次不应报队列挂起」，均为有效断言红灯（dev 上仍是项目级挂起）。
- ② 把修订后的测试文件临时放进 REQ-20261129-001 的工作区（已合并 dev 与本单实现）运行同一命令 → pass 3、fail 0；跑完已还原该工作区的文件。这证明修订后的用例在目标代码上成立。
- lint：`npx eslint scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs --max-warnings 0` → 0 错误 0 警告。
- 正式转绿要等本单用例修订随分析提交入库、REQ-20261129-001 合入后，由 REQ-20261129-001 的开发在其工作区重跑并上报。

### 入口与装配（按 `atb/no-undeclared-entry-in-test` 分区）

- **bin 分区**（命令行 3 例）：`package.json` 的 `bin.atb` → `scripts/atb.mjs`。用例用 `lite-child_process.spawnSync('atb', …)` 经 PATH 上的 `bin/atb` 真实启动 CLI，依次执行 `init` / `new` / `status` / `claim` / `batch create` / `batch check` / `batch next`。不调用测试 helper，环境为真实 fs 临时项目（`mkdtemp`，用例收尾删除），lite 门面未 mock 时透传原生。
- **ui 分区**（页面 4 例）：启动命令按 eslint 配置 `uiTest.startup = 'atb serve'`（映射到 `bin.atb`），首页 `http://127.0.0.1:{port}/?project=…`（端口由装配动态预检，不硬编码）。helper 链：`i_openConfirmation`（`scripts/tests/lib/confirms-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ 真实浏览器导航；种子来自 `i_seedDevelopConfirm` / `i_seedAnalysisConfirm`（`scripts/tests/lib/confirm-data.mjs`）。
- 环境边界（litenvi-node 0.1.0，`file:../litenvi-node`，本机可解析，无新增依赖）：文件、进程、git、socket 服务均经 lite 门面的内存实现；故障只在传输层用 `environment.http.injectFault` 注入一次失败回包；不 Mock 任何自研业务函数，不预置业务步骤结果（种子只写初始条件：一条 waiting 记录）。
- 断言全部用 `node:assert/strict`；等待用 `expect.poll` 与定位器自动等待（真实完成信号），无裸睡眠；「不出现」类断言先等相关记录到达终态（cancelled）或对话框关闭后再取。

### 运行命令与当前结果

- 本单用例：`node --test scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs`
- **2026-11-29 修订（开发交回分析后）**：开发在实现时发现 SC-02 与 EXPECT-02 冲突——原用例把挂起条目 A 设为创建时间最早，却断言退回后先派发 B；而批次取单规则是「已计划队列按创建时间最旧优先」（`batch.mjs` 的候选选单，升序 → 编号），A 退回后回到队列就是最旧的，应先被领出。处理：不放宽任何断言，改为让 B 最早、A 较新，使「先派 B」与最旧优先一致；并按 EXPECT-02「刚被退回的那条按最旧优先重新参与排队」追加两步观测（领出 B 后 A 仍为已计划、下一次 `batch next` 领出 A 且可认领）。本轮只改 SC-02 的输入排序与新增断言，其余 6 例未动。
- **2026-11-29 第二次修订（开发再次交回分析后）**：上一轮修订在 `claim B` 之后紧接着发第二个 `batch next`，被批次的既有规则拒绝——同一时间只有一个执行，上一条运行没交回执不会再派下一条（报「当前执行未收尾：run-…（B，owner worker-b，reserved）」）。上一轮记录已写明新增断言「尚未执行到」，所以当时没发现。处理：不放宽任何断言，在 `claim B` 之后加一步 `run receipt <B 的运行号> --result blocked --reason …` 收尾 B 的执行；并把这个拒绝本身写成一条断言（护栏，不单独登记），证明派发顺序没有被「恢复派发」越过。
- 第二次修订后的执行结果：bin 文件 3 例，pass 3、fail 0（SC-01、SC-02、SC-03）。**注意这不是分析工作区自身的红灯结果**：本条目的分析工作区里存有上一轮开发留下的实现（停放提交 `e91ff48a`），而且该工作区缺少 dev `ab0d6d7a` 补上的 `scripts/lib/worktree.mjs` 导出，atb 在里面加载不起来。为了确认修订后的步骤走得通，临时从主工作区复制了那份 `worktree.mjs`，跑完已还原（该文件与 HEAD 一致，不随本单入库）。所以这次结果证明的是「步骤可行 + 在现有实现上通过」；开发重新派发并把 dev 同步进工作区后，7 例应在正式验证里再跑一次。
- 2026-11-29 修订后在同一工作区重跑 bin 文件：3 例仍全部红灯，SC-02 的失败点仍是「退回后 `batch check` 仍报队列挂起：A」（新增断言在它之后，尚未执行到）；lint 0 错误 0 警告。
- 2026-11-28 在分析工作区（分支 `atb/BUG-20261128-006`，代码同 dev `fc804cea`）实测：**7 例全部红灯**（pass 0、fail 7、skipped / todo / cancelled 均 0），失败点均为 `node:assert` 的 `AssertionError`：
  - SC-01：退回后确认记录仍是 `waiting`（期望 `cancelled`）；
  - SC-02：退回后 `batch check` 仍返回「队列挂起：<条目> 待人工确认提交」；
  - SC-03：挂起提示仍指向已退回的条目（期望指向仍在等待的那条）；
  - SC-04 / SC-05 / SC-06：面板底部没有「解除挂起」入口；
  - SC-07：`POST /api/confirms/<ID>/cancel` 返回 404「未知接口」。
- lint：`npx eslint scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs --max-warnings 0` → 0 错误 0 警告。

## 具体用例

下文「bin 文件」= `scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs`，「ui 文件」= `scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs`。

### EXPECT-01 退回已计划时自动作废提交挂起并保留失败现场

#### 正常流程

##### SC-01 退回已计划作废提交挂起并保留失败现场

- 对应预期行为：EXPECT-01（结果一 条目回已计划；结果二 记录作废留痕；结果三 失败现场保留；结果四 解除实施占用上的挂起标记）。
- 前置数据：临时项目经 `atb init`；条目 A 经 `new → accepted → planned → claim`（认领者 worker-a）进入开发中；按运行时账本形状播种一条 waiting 的提交挂起（原因「自动提交失败：关联用例存在未实现的红灯」，附 Git 失败原文）和一枚带 `attentionKind: 'confirm'` 的项目实施占用。
- 真实入口操作：`atb status A planned --by human-tester`。
- 明确预期与独立观测：
  - 条目状态文件：`status === 'planned'`、`owner === null`；
  - 确认账本 `runtime/confirms/confirms.json`：记录仍存在、`state === 'cancelled'`、事件含 `cancelled`、`reason` 与 `error.full` 与播种值逐字相等；
  - `runtime/.locks/impl.lock`：不存在，或不再带 `attention` 标记。
- 实际文件 / 方法：bin 文件 → `test_SC_01_退回已计划作废提交挂起并保留失败现场`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs", "method": "test_SC_01_退回已计划作废提交挂起并保留失败现场"}
```
- 当前结果：红灯（记录仍 waiting）。

### EXPECT-02 作废后队列照常派发与认领

#### 正常流程

##### SC-02 退回已计划后本条挂起作废且队列照常派发与认领

- 对应预期行为：EXPECT-02（挂起期间队列不暂停；退回后本条记录作废、队列照常派发、本条可被重新领出）。关联 EXPECT-01。
- 前置数据：排队条目 B（创建时间最早）与挂起条目 A（比 B 晚 1 秒），均经真实 CLI 建立；`batch create` 新建一轮批次。
- 真实入口操作：先 `batch check` 取基线 → `atb status A planned --by human-tester` → `batch check` → `batch next --by worker-b` → `claim B --by worker-b` →（此时再发一次 `batch next --by worker-c`，证明会被既有护栏拒绝）→ `run receipt <B 的运行号> --result blocked --reason …` 给 B 的执行收尾 → `batch check` → `batch next --by worker-c` → `claim A --by worker-c` → 再次 `batch check`。
- 明确预期与独立观测：
  - 基线：退回前 `nextAction === 'continue'`，不是「stop + 队列挂起」（一条提交挂起只暂停它自己）；
  - 退回后：确认账本里 A 的记录 `state === 'cancelled'`；`batch check` 为 `continue` 且不是「stop + 队列挂起」；
  - `batch next` 领出的 `itemId` 等于 B（队列按创建时间最旧优先，B 最早）；随后 B 的状态文件 `status === 'in-progress'`；
  - 此时 A 的状态文件仍为 `planned`（退回后留在队列里）；
  - B 的执行还没收尾时，第二次 `batch next` 被拒绝（退出码非 0，输出含「当前执行未收尾」），A 不受影响仍是 `planned`——这是 EXPECT-02 异常流程写明要保留的既有护栏，不是本单修的内容；
  - 给 B 交 blocked 回执后，`batch check` 的 `nextAction === 'continue'` 且不是队列挂起；
  - 再一次 `batch next` 领出的是 A，`claim A` 成功进入 `in-progress`——证明刚退回的条目按最旧优先重新参与排队，且不再被「确认完成前不能再次认领」拦下；
  - A、B 均领出后再次核对不报「队列挂起」。
- 实际文件 / 方法：bin 文件 → `test_SC_02_退回已计划后本条挂起作废且队列照常派发与认领`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs", "method": "test_SC_02_退回已计划后本条挂起作废且队列照常派发与认领"}
```
- 当前结果：在含 REQ-20261129-001 的代码上通过（本轮修订后在 REQ-20261129-001 工作区实测 3 例全绿）；在不含它的 dev 代码上红灯。

### EXPECT-03 面板「解除挂起」入口（不触发核验）

#### 正常流程

##### SC-04 解除挂起入口作废记录且不触发核验

- 对应预期行为：EXPECT-03（入口出现、确认后记录作废、卡片离开活动清单、可见反馈、不启动核验任务）。
- 前置数据：`i_seedDevelopConfirm` 种子——REQ-20261008-001 一条 waiting 提交挂起、运行快照与内存 git 仓库。
- 真实入口操作：任务页「待人工确认」打开该记录面板 → 点面板底部「解除挂起」（`#confirmCancelBtn`）→ 确认对话框点「解除挂起」。
- 明确预期与独立观测：
  - 基线：记录 waiting、活动卡片 1 张、确认任务账本为空；
  - 确认账本：`state === 'cancelled'`、事件含 `cancelled`、`reason` 与解除前相等；
  - 页面：活动卡片数量 0；面板消息区 `#confirmPanelMsg` 含「已解除挂起」；
  - 确认任务账本 `runtime/confirms/tasks.json`：仍无该条目任务；记录 `verify === null`（没有跑核验、没有写核验结论）。
- 实际文件 / 方法：ui 文件 → `test_SC_04_解除挂起入口作废记录且不触发核验`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs", "method": "test_SC_04_解除挂起入口作废记录且不触发核验"}
```
- 当前结果：红灯（面板没有入口）。

#### 异常流程

##### SC-06 放弃解除挂起不改变记录

- 对应预期行为：EXPECT-03 异常流程（对话框取消不发出请求、现场不变）。
- 前置数据：同 SC-04。
- 真实入口操作：点「解除挂起」→ 对话框点「取消」。
- 明确预期与独立观测：对话框关闭；记录仍 waiting 且无 `cancelled` 事件；请求账本中没有 `POST /api/confirms/<ID>/cancel`；活动卡片仍为 1 张。
- 实际文件 / 方法：ui 文件 → `test_SC_06_放弃解除挂起不改变记录`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs", "method": "test_SC_06_放弃解除挂起不改变记录"}
```
- 当前结果：红灯（面板没有入口）。

##### SC-05 解除挂起失败保留现场且可重试

- 对应预期行为：EXPECT-03 异常流程（失败提示、记录保持、入口恢复、重试成功）。
- 前置数据：同 SC-04；另在传输层为 `POST /api/confirms/<ID>/cancel` 注入一次 500 失败回包（`injectFault`，`once: true`）。
- 真实入口操作：点「解除挂起」并确认（失败）→ 再点一次并确认（重试）。
- 明确预期与独立观测：
  - 失败后：面板消息区含「解除挂起失败」；记录仍 waiting；`#confirmCancelBtn` 恢复可用；活动卡片仍为 1 张；
  - 重试后：记录 `state === 'cancelled'`。
- 实际文件 / 方法：ui 文件 → `test_SC_05_解除挂起失败保留现场且可重试`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs", "method": "test_SC_05_解除挂起失败保留现场且可重试"}
```
- 当前结果：红灯（面板没有入口）。

### EXPECT-04 作废后的新一轮不与旧记录混淆

本项没有登记用例：原因与人工核对办法见上方「未覆盖范围」。开发实现后请人工走一遍「作废 → 重新认领 → 上报再次挂起」，核对轮次号加一、旧轮归档。

### EXPECT-05 不改变的范围（作废只作用于本条、分析挂起无入口）

#### 正常流程

##### SC-03 作废只作用于被退回条目其他挂起不阻塞队列

- 对应预期行为：EXPECT-05 第一条（作废只作用于被退回的那条；别的条目的挂起原样保留，且只暂停它自己）。
- 前置数据：条目 A、C 均写成开发中并各带一条 waiting 提交挂起；条目 D 已计划；`batch create`。真实流程里同一时间只能有一条挂起由本项目运行产生，第二条按账本形状直接播种为初始状态。两条都按现行流程播种，**不带**项目实施占用上的挂起标记（那枚标记自 REQ-20261129-001 起不再产生，只存在于升级前旧数据）。
- 真实入口操作：`batch check` 取基线 → `atb status A planned --by human-tester` → `batch check` → `atb claim D --by worker-d`。
- 明确预期与独立观测：
  - 基线：退回前 `nextAction === 'continue'`，不是「stop + 队列挂起」；
  - 退回后：核对为 `continue`，不是「stop + 队列挂起」；
  - A 的确认记录 `state === 'cancelled'`；C 的确认记录 `state === 'waiting'`（隔离：作废没有波及别的条目）；C 的状态文件仍是 `in-progress`；
  - 认领 D 的命令成功，D 的状态文件 `status === 'in-progress'`；认领后 C 的确认记录仍是 `waiting`。
- 实际文件 / 方法：bin 文件 → `test_SC_03_作废只作用于被退回条目其他挂起不阻塞队列`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs", "method": "test_SC_03_作废只作用于被退回条目其他挂起不阻塞队列"}
```
- 当前结果：在含 REQ-20261129-001 的代码上通过（见上方第三次修订记录）；在不含它的 dev 代码上红灯。

##### SC-07 分析类挂起不提供解除入口且接口拒绝

- 对应预期行为：EXPECT-05 第二条（「解除挂起」只属于提交挂起）。
- 前置数据：`i_seedAnalysisConfirm` 种子——REQ-20261008-001 一条 waiting 的分析挂起。
- 真实入口操作：任务页打开该分析挂起面板；随后绕过页面直接 `POST /api/confirms/<ID>/cancel`。
- 明确预期与独立观测：面板内 `#confirmCancelBtn` 数量为 0；接口返回 400 且 `error` 含「待人工确认提交」；记录仍 waiting。
- 实际文件 / 方法：ui 文件 → `test_SC_07_分析类挂起不提供解除入口且接口拒绝`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs", "method": "test_SC_07_分析类挂起不提供解除入口且接口拒绝"}
```
- 当前结果：红灯（接口返回 404「未知接口」）。

### 护栏（不登记、不写进条目用例）

- 条目没有提交挂起时退回已计划：行为不变（SC-REQ-FLOW-06 / 07 承载）。
- 条目处于「待人工决策」时退回被拦截：既有 hold 用例承载。
- 批次已终止或有未收尾执行时的核对提示：既有 batch 用例承载。
