# 测试用例 — REQ-20261204-004 AI 测试支持指定条目

> TDD 流程：先在这里列出用例并登记（code-ref-js），实现前全部跑红，开发完成后跑绿。

## 用例统计

**AI 测试（QA）轮补充（2026-12-06）：新增 12 条，SC-11～SC-22，累计 22 条。** 命令行 9 条在 scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs（SC-11～SC-19），看板异常反馈 3 条在 scripts/tests/ui/tasks/test-per-item-reject-req-20261204-004.test.mjs（SC-20～SC-22）。分布：SPEC-01 补 SC-11、SC-18；SPEC-03 补 SC-20～SC-22；SPEC-04 补 SC-14、SC-15；SPEC-05 补 SC-12、SC-13、SC-16、SC-17（SC-14、SC-15 关联）；SPEC-06 补 SC-19；SPEC-02 无新增。下句与下表是分析轮登记时的口径（10 条预期红灯），保持原文：

**总数：10 条，全部为本轮新增，全部是预期红灯用例**（指定条目能力尚未实现：现状 `atb test next <条目ID>` 的位置参数被忽略、等价于自动领取，队列行也没有按条目入口，因此每条用例按规格预期执行都应失败）。红灯是开发输入，不是测试事故；开发完成后同一批用例应转绿。

各规格维度与用例分布：

| 规格维度 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| SPEC-01 CLI 指定领取 | SC-01（1 条） | scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs · test_spec01_sc01_指定领取只领到该条目 |
| SPEC-02 CLI 指定提示词 | SC-02（1 条） | 同上文件 · test_spec02_sc02_指定提示词带条目编号与指定指令 |
| SPEC-03 看板按条目发起 | SC-09（1 条） | scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs · test_spec03_sc09_队列行按条目发起并复制指定提示词 |
| SPEC-04 指定轮处理完即结束 | SC-10（1 条） | scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs · test_spec04_sc10_指定条目收尾后本轮自动结束 |
| SPEC-05 指定条目不可领时明确报错 | SC-03、SC-04、SC-05、SC-06、SC-07（5 条） | scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs · test_spec05_sc03…sc07 五个具名用例 |
| SPEC-06 定时测试运行中指定领取暂缓 | SC-08（1 条） | 同上文件 · test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号 |

用例影响（全部为新增，无既有用例被修改或删除）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 指定领取只领到该条目 | scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs · test_spec01_sc01_指定领取只领到该条目 | SPEC-01 新增行为：带条目编号领取只领该条 | 输入含条目编号位置参数；预期领到指定条目、其他条目零改动 | 新增（本单新行为，无既有用例覆盖） | node --test scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs |
| SC-02 指定提示词带条目编号与指定指令 | 同上文件 · test_spec02_sc02_指定提示词带条目编号与指定指令 | SPEC-02 新增行为：提示词带编号与指定指令 | 输入 `test prompt <条目ID>`；预期提示词含编号、领取命令与收尾说明 | 新增（同上） | 同上 |
| SC-03 不在待测试队列或不存在时明确报错 | 同上文件 · test_spec05_sc03_不在待测试队列或不存在时明确报错 | SPEC-05 新增行为：不可领明确报错不改装 | 未上报条目、不存在编号、`test prompt <条目ID>` 报错；自动模式照常领最旧 | 新增（同上；含 SPEC-02 的报错分支关联断言） | 同上 |
| SC-04 挂起待人工的条目明确报错 | 同上文件 · test_spec05_sc04_挂起待人工的条目明确报错 | SPEC-05 新增行为：挂人工条目指定时报错 | 挂「待人工确认提交」记录的条目；预期编号+原因、自动模式照常领 B | 新增（同上） | 同上 |
| SC-05 认领锁被持有的条目明确报错 | 同上文件 · test_spec05_sc05_认领锁被持有的条目明确报错 | SPEC-05 新增行为：锁被持有时报错 | 预置 fresh 认领锁；预期编号+原因、不建运行记录、不改装 | 新增（同上） | 同上 |
| SC-06 在途运行中指定领取明确报错 | 同上文件 · test_spec05_sc06_在途运行中指定领取明确报错 | SPEC-05 新增行为：在途互斥对指定领取报错 | 在途 A 之外指定 B；预期非 0 退出+编号+原因（不是 stop busy 的退出码 0） | 新增（同上） | 同上 |
| SC-07 本轮已终止后指定领取明确报错 | 同上文件 · test_spec05_sc07_本轮已终止后指定领取明确报错 | SPEC-05 新增行为：终止后指定领取报错 | abort 后指定 B；预期非 0 退出+编号+终止原因、在途 A 不受影响 | 新增（同上） | 同上 |
| SC-08 定时测试运行中指定领取暂缓并写明编号 | 同上文件 · test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号 | SPEC-06 新增行为：cron 暂缓提示带条目编号 | cron 运行中指定 B；现状提示已含「定时测试运行中」但缺编号——编号断言为红灯点 | 新增（同上） | 同上 |
| SC-09 队列行按条目发起并复制指定提示词 | scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs · test_spec03_sc09_队列行按条目发起并复制指定提示词 | SPEC-03 新增行为：看板按条目入口与指定提示词 | 队列行「按条目发起」按钮、按条目启动请求、提示词含编号；本轮状态落盘 | 新增（同上；浏览器黑盒） | node --test scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs |
| SC-10 指定条目收尾后本轮自动结束 | scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs · test_spec04_sc10_指定条目收尾后本轮自动结束 | SPEC-04 新增行为：指定轮收尾自动结束可再开始 | 按条目发起 → CLI 指定领取 B → 失败回执 → 本轮 finishedAt → 再点开始成功、A 保持待测试 | 新增（同上；浏览器黑盒 + 真实 CLI） | node --test scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs |

既有用例核查范围与结论：scripts/tests/bin/test/ 与 scripts/tests/ui/tasks/ 下全部 AI 测试相关既有用例（REQ-20260908-024 的 test-next / test-done / test-prompt / test-loop-defer / test-loop-panel）验证的都是不带条目编号的自动模式行为；本单规格明确「未指定时自动模式不变」，故没有既有用例受影响，不修改任何既有用例。

测试入口归类（litenvi Node 项目）：

- CLI 用例文件属 `bin/` 分区：入口为 package.json `bin.atb`（scripts/atb.mjs）。调用链：用例 → i_createMockAgent（scripts/tests/lib/mock-agent.mjs，命令串以 `atb` 开头、经宿主 Bash 工具与看板守卫）→ i_qaWorld / i_qaItem（scripts/tests/lib/qa-loop-world.mjs，atb 经 lite 虚拟 node 子进程执行真实入口，Git 走内存 Git）。无 UI 首跳。
- 两个 UI 用例文件属 `ui/` 分区：启动命令与首页由 lite-board 夹具承接（uiTest.startup = scripts/atb.mjs serve，首页 `/` 带 project 参数）。调用链：用例 → i_openBoard / i_item / i_boardData / i_readItems（scripts/tests/lib/lite-board.mjs，真实页面 + 生产前后端）→ 页面导航到 `/` 后进任务页签「AI 测试」分区；SC-10 另经真实 atb CLI（liteChildProcess.spawn node scripts/atb.mjs）执行指定领取与回执。

lint 命令：`npm run lint`（以仓库 eslint.config.mjs 实际规则为准；本轮不修改任何规则、配置或忽略项）。

未覆盖范围（如实说明）：SPEC-05 的其余不可领原因（工作区登记失效、本轮已交失败回执、本次上报已做过 AI 测试、合回待处理）与四类必答原因共用同一报错通道，未逐条单独立用例；SPEC-03 的队列空态、加载中、读取失败文案沿用现状（REQ-20260908-024 既有 UI 用例已守护），本单不新增空态用例。以上在实现后由 AI 测试 loop 按条目头脑风暴补漏。

## 具体用例

### SPEC-01 CLI 指定领取

CLI 指定领取：`atb test next <条目ID>` 只领取并测试该条目——领到的是指定条目而不是队列最旧条目，工作区准备、基线冻结、QA 指引与运行记录沿用自动领取同一机制，队列其他条目不被领取、状态与顺序不变。

#### 正常流程

##### SC-01 指定领取只领到该条目

- 对应规格：SPEC-01。
- 前置：A、B 两条已上报条目（A 上报更早）；无在途 AI 测试运行。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：领到 B 而非最旧的 A；回执带运行编号、条目目录、工作区与 QA 指引；运行记录在途且指向 B；A 无认领锁、状态与上报标记不变；运行账本只有 B 的一条记录；工作区真实存在、合回目标分支 dev。
- 独立观测：命令 JSON 回执 + runtime/test/runs/ 的运行记录 + runtime/.locks 锁文件 + 条目状态文件。
- 现状（红灯点）：位置参数被忽略，领到的是最旧的 A。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec01_sc01_指定领取只领到该条目"}
```
##### SC-11 指定领取最旧条目并在释放后可重试

- 对应规格：SPEC-01。
- 前置：A、B 两条已上报条目。
- 输入：`atb test next <A> --by qa-1 --json` → `atb test check --json` → `atb test release <RUN-ID>` → 再核对 → `atb test next <A> --by qa-2 --json`。
- 预期：指定最旧的 A 领到 A、B 不被牵连；在途期间计数仍是待测试 2、可领 1；释放后 A、B 都回到可领；再次指定领取 A 成功并产生新的运行编号，旧运行记为已释放。
- 独立观测：命令 JSON 回执与核对输出 + 运行账本 + 锁文件。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec01_sc11_指定领取最旧条目并在释放后可重试"}
```
##### SC-18 非 Git 项目指定领取 Bug 条目

- 对应规格：SPEC-01（边界值：非 Git 项目、Bug 类型条目）。
- 前置：非 Git 项目；A 已上报；另有一条已上报的 Bug 条目。
- 输入：`atb test next <BUG> --by qa-1 --json`。
- 预期：领到指定的 Bug 条目；回执类型为 bug、不带工作区、条目目录落在项目根；运行记录类型为 bug；A 不被牵连，Bug 条目取得认领锁。
- 独立观测：命令 JSON 回执 + 运行账本 + 锁文件。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec01_sc18_非Git项目指定领取Bug条目"}
```

### SPEC-02 CLI 指定提示词

CLI 指定提示词：`atb test prompt <条目ID>` 生成指定条目的调度提示词——提示词包含该条目编号、「本轮只领取并测试该条目、该条收尾后结束本轮」的指令和带该条目编号的领取命令，不带条目编号时输出现有通用提示词。

#### 正常流程

##### SC-02 指定提示词带条目编号与指定指令

- 对应规格：SPEC-02。
- 前置：A、B 两条已上报条目。
- 输入：`atb test prompt <B> --json`，随后 `atb test prompt --json`（不带编号）。
- 预期：指定提示词含 B 的编号、`test next <B>` 领取命令与「只领取该条目 / 收尾后结束」说明；不带编号时仍是不绑定条目的通用提示词。
- 独立观测：命令 JSON 输出的 prompt 文本。
- 现状（红灯点）：位置参数被忽略，提示词不含条目编号。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec02_sc02_指定提示词带条目编号与指定指令"}
```

#### 异常流程

（指定不在队列的条目生成提示词时报错，由 SC-03 的 prompt 断言关联覆盖，见 SPEC-05。）

### SPEC-03 看板按条目发起

看板按条目发起：看板任务页「AI 测试」分区（未运行启动区的队列预览与运行中「队列」页签共用同一段队列列表）的可领条目行提供「按条目发起」入口——点击后按该条目做准入校验，通过则开一轮并复制带该条目编号的调度提示词，同一时间仍只有一轮执行，现有整体「开始」按钮与队列行为不变，不新增独立页面。

#### 正常流程

##### SC-09 队列行按条目发起并复制指定提示词

- 对应规格：SPEC-03。
- 前置：A、B 两条待测试条目；看板「AI 测试」分区处于启动区。
- 输入：点击 B 行「按条目发起」按钮。
- 预期：A、B 可领行各有一个「按条目发起」按钮；点击后发出按条目启动请求（200，请求带条目编号），返回提示词含 B 编号、`test next <B>` 领取命令与只领该条说明；本轮状态落盘（startedAt）。
- 独立观测：页面可见控件（getByRole 按钮）+ POST /api/test/create 请求账本 + runtime/test/loop.json。
- 现状（红灯点）：队列行没有按条目按钮（按钮计数为 0）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs","method":"test_spec03_sc09_队列行按条目发起并复制指定提示词"}
```
##### SC-20 条目已不可领时按条目发起提示编号与原因且不开轮

- 对应规格：SPEC-03（界面设计「异常反馈」）。
- 前置：A、B 两条待测试条目；启动区队列已显示 B 行按钮，面板未刷新。
- 输入：另一会话经真实 CLI 指定领取 B 并交失败回执；点击 B 行「按条目发起」。
- 预期：按条目启动请求被服务端拒绝（非 200），错误写明 B 的编号与不可领原因；toast 原样展示；剪贴板里没有带 B 编号的提示词；面板仍是启动区、本轮状态文件未被改写。
- 独立观测：页面可见控件与 toast + POST /api/test/create 请求账本 + 剪贴板 + runtime/test/loop.json。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-reject-req-20261204-004.test.mjs","method":"test_spec03_sc20_条目已不可领时按条目发起提示编号与原因且不开轮"}
```
##### SC-21 本轮进行中点按条目发起提示同一时间只有一轮执行

- 对应规格：SPEC-03（界面设计「异常反馈」：本轮进行中）。
- 前置：A、B 两条待测试条目；已点「开始」开一轮（尚未领取）。
- 输入：切到运行中面板「队列」页签，点 A 行「按条目发起」。
- 预期：运行中面板的「队列」页签里可领行同样有「按条目发起」入口；启动请求被拒绝（非 200），toast 提示「已有进行中的任务：同一时间只有一轮执行」；本轮起点不变、未被改成指定轮。
- 独立观测：页面可见控件与 toast + POST /api/test/create 请求账本 + runtime/test/loop.json。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-reject-req-20261204-004.test.mjs","method":"test_spec03_sc21_本轮进行中点按条目发起提示同一时间只有一轮执行"}
```
##### SC-22 暂不可领取的条目不显示按条目发起入口

- 对应规格：SPEC-03（界面设计「空态与加载」：被跳过条目不显示按钮）。
- 前置：B 的认领锁被别的会话持有（AI 测试在途）；A 可领。
- 输入：刷新面板，查看 AI 测试分区「队列」页签。
- 预期：可领的 A 行有且仅有一个「按条目发起」按钮，队列里没有 B 的行；显示「另有 1 项暂不可领取」，悬停说明写明 B 的编号与原因；整段队列按钮总数为 1。
- 独立观测：页面可见控件（按钮计数与悬停说明）。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-reject-req-20261204-004.test.mjs","method":"test_spec03_sc22_暂不可领取的条目不显示按条目发起入口"}
```

### SPEC-04 指定轮处理完即结束

指定轮处理完即结束：指定条目收尾（完成、失败或释放回执）后本轮自动结束——面板回到可再点「开始」的状态，不再卡在「已有进行中的任务」提示，指定会话之外的其他待测试条目保持待测试、顺序不变。

#### 正常流程

##### SC-10 指定条目收尾后本轮自动结束

- 对应规格：SPEC-04。
- 前置：A、B 两条待测试条目；已从看板点 B 行「按条目发起」开指定轮。
- 输入：真实 CLI `atb test next <B> --by qa-1 --json` 指定领取，再 `atb test fail <RUN-ID>` 交失败回执。
- 预期：指定领取领到 B；回执后本轮自动结束（loop.json 落 finishedAt）；再点「开始」启动请求返回 200；A 仍 in-progress 且上报标记不变。
- 独立观测：CLI 输出 + runtime/test/loop.json + POST /api/test/create 请求账本 + 条目状态文件。
- 现状（红灯点）：按条目入口不存在（先在按钮断言处红灯；实现后若指定领取缺失则再在领取断言处红灯）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs","method":"test_spec04_sc10_指定条目收尾后本轮自动结束"}
```
##### SC-14 失败回执后指定轮结束且同条目本轮不可再指定

- 对应规格：SPEC-04、SPEC-05。
- 前置：无在途 AI 测试运行。
- 输入：`atb test next <B> --by qa-1 --json` → `atb test fail <RUN-ID>` → 再次 `atb test next <B> --by qa-2 --json` → `atb test prompt <B> --json` → `atb test next --by qa-3 --json`。
- 预期：失败回执后本轮指定标记清除、不再处于进行中、无在途运行；再次指定领取 B 失败（非 0），输出含 B 与「本轮已交失败回执」原因，不建新运行记录；指定提示词同一口径报错；自动模式照常领到 A。
- 独立观测：命令输出 + runtime/test/loop.json + 运行账本 + 核对输出。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec04_sc14_失败回执后指定轮结束且同条目本轮不可再指定"}
```
##### SC-15 完成回执后指定轮结束且本次上报不可再指定

- 对应规格：SPEC-04、SPEC-05。
- 前置：无在途 AI 测试运行。
- 输入：`atb test next <B> --by qa-1 --json` → 在工作区补一条新用例 → `atb test done <RUN-ID>` → 再次 `atb test next <B> --by qa-2 --json` → `atb test next --by qa-3 --json`。
- 预期：完成回执成功，运行记为完成、合回来源分支；指定标记清除、本轮结束；再指定领取 B 失败（非 0），输出含 B 与「本次上报已做过 AI 测试」原因，不建新运行记录；A 仍是待测试、自动模式可领。
- 独立观测：命令 JSON 回执 + 运行账本（phase / merge）+ runtime/test/loop.json。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec04_sc15_完成回执后指定轮结束且本次上报不可再指定"}
```

### SPEC-05 指定条目不可领时明确报错

指定条目不可领时明确报错：指定条目当下领不了时（条目不存在、不在待测试队列、挂着待人工确认提交、条目认领锁被其他会话持有、已有在途 AI 测试运行、本轮已被人工终止），命令明确报错——退出码非 0，输出写明该条目编号与具体不可领原因，不创建运行记录、不自动改领其他条目；不带条目编号的自动模式沿用现有换单逻辑（stop busy/aborted/finished 按退出码 0 返回），本单不改变自动模式行为。

#### 异常流程

##### SC-03 不在待测试队列或不存在时明确报错

- 对应规格：SPEC-05（关联 SPEC-02 的报错分支）。
- 前置：A 已上报；C 开发中未上报。
- 输入：`atb test next <C> --by qa-1 --json`；`atb test next REQ-20261204-999 --by qa-1 --json`；`atb test prompt <C> --json`；随后 `atb test next --by qa-2 --json`（自动模式）。
- 预期：三种指定形式都失败退出（非 0），输出含条目编号与「不在待测试」原因；不建运行记录、A 无锁；自动模式照常领到 A。
- 独立观测：退出码与输出文本 + 运行账本 + 锁文件。
- 现状（红灯点）：指定被忽略，命令以退出码 0 领到 A。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc03_不在待测试队列或不存在时明确报错"}
```

##### SC-04 挂起待人工的条目明确报错

- 对应规格：SPEC-05。
- 前置：A 挂着「待人工确认提交」的提交记录；B 正常待测试。
- 输入：`atb test next <A> --by qa-1 --json`；随后 `atb test next --by qa-2 --json`。
- 预期：指定 A 失败（非 0），输出含 A 编号与待人工原因；不建运行记录；自动模式照常领到 B。
- 独立观测：退出码与输出文本 + 运行账本。
- 现状（红灯点）：指定被忽略，命令以退出码 0 领到 B。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc04_挂起待人工的条目明确报错"}
```

##### SC-05 认领锁被持有的条目明确报错

- 对应规格：SPEC-05。
- 前置：A、B 已上报；B 的认领锁被 manual:human 新近持有（未过期）。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：失败（非 0），输出含 B 编号与锁被持有原因；不建运行记录；更早的 A 不被改领。
- 独立观测：退出码与输出文本 + 运行账本 + A 的锁文件不存在。
- 现状（红灯点）：指定被忽略，命令以退出码 0 领到 A。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc05_认领锁被持有的条目明确报错"}
```

##### SC-06 在途运行中指定领取明确报错

- 对应规格：SPEC-05。
- 前置：自动领取 A（在途未收尾）。
- 输入：`atb test next <B> --by qa-2 --json`。
- 预期：失败（非 0，不是自动模式 stop busy 的退出码 0），输出含 B 编号与在途原因；运行账本仍只有 A 的一条在途记录。
- 独立观测：退出码与输出文本 + 运行账本。
- 现状（红灯点）：返回 stop busy（退出码 0）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc06_在途运行中指定领取明确报错"}
```

##### SC-07 本轮已终止后指定领取明确报错

- 对应规格：SPEC-05。
- 前置：自动领取 A 后执行 `atb test abort`。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：失败（非 0，不是自动模式 stop aborted 的退出码 0），输出含 B 编号与终止原因；不为 B 建运行记录；在途 A 的运行记录与认领锁逐字不变。
- 独立观测：退出码与输出文本 + 运行账本 + 运行/锁文件内容比对。
- 现状（红灯点）：返回 stop aborted（退出码 0）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc07_本轮已终止后指定领取明确报错"}
```
##### SC-12 在途条目重复指定领取不重复创建

- 对应规格：SPEC-05（重复操作）。
- 前置：A、B 已上报；B 已被 qa-1 指定领取、在途未收尾。
- 输入：`atb test next <B> --by qa-2 --json`。
- 预期：失败退出（非 0），输出含 B 的编号与不可领原因；运行账本仍只有一条记录且在途运行记录逐字不变；更早的 A 不被改领。
- 独立观测：命令输出 + 运行账本（内容比对）+ 锁文件。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec05_sc12_在途条目重复指定领取不重复创建"}
```
##### SC-13 并发指定领取同一条目只成功一次

- 对应规格：SPEC-05（并发与竞态）。
- 前置：A、B 已上报。
- 输入：两个会话并发执行 `atb test next <B> --by qa-1` 与 `--by qa-2`。
- 预期：恰好一个成功、另一个失败退出且写明 B 的编号；运行账本只有 B 的一条在途记录，认领锁持有者是成功的一方；A 不被改领。
- 独立观测：两个命令的退出码与输出 + 运行账本 + 锁文件内容。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec05_sc13_并发指定领取同一条目只成功一次"}
```
##### SC-16 非法条目编号指定领取明确报错

- 对应规格：SPEC-05（边界值：编号格式非法）。
- 前置：A 已上报。
- 输入：`atb test next ../../etc --by qa-1 --json`、`atb test next req-20261204-77x --by qa-1 --json`、`atb test prompt BUG-20261332-01X --json`。
- 预期：三种形式都失败退出（非 0），输出写明传入的编号与「非法 / 不存在」原因；不建运行记录、A 无锁（不自动改领）。
- 独立观测：命令输出 + 运行账本 + 锁文件。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec05_sc16_非法条目编号指定领取明确报错"}
```
##### SC-17 工作区登记失效的条目指定领取明确报错

- 对应规格：SPEC-05（分析轮「未覆盖范围」列明的原因之一）。
- 前置：A、B 已上报；runtime/workspaces 里留着 B 指向不存在目录的登记。
- 输入：`atb test next <B> --by qa-1 --json`；随后 `atb test next --by qa-2 --json`。
- 预期：指定 B 失败退出（非 0），输出含 B 与工作区失效原因；不建运行记录、不留认领锁；自动模式按现有规则跳过 B、领到 A。
- 独立观测：命令输出 + 运行账本 + 锁文件。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec05_sc17_工作区登记失效的条目指定领取明确报错"}
```

### SPEC-06 定时测试运行中指定领取同样暂缓

定时测试运行中指定领取同样暂缓：定时测试运行期间指定领取立即返回——退出码非 0，提示写明「定时测试运行中」与该条目编号，不产生条目认领锁、不创建运行记录、不改条目状态。

#### 异常流程

##### SC-08 定时测试运行中指定领取暂缓并写明编号

- 对应规格：SPEC-06。
- 前置：A、B 已上报；定时测试账本有一条运行中的运行。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：退出码非 0；提示含「定时测试运行中」与 B 的编号；无 B 认领锁、无运行记录、B 状态不变。
- 独立观测：退出码与输出文本 + 锁文件 + 运行账本 + 条目状态文件。
- 现状（红灯点）：现有 cron 暂缓提示不含条目编号（编号断言红灯；其余断言现状已满足）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号"}
```
##### SC-19 定时测试运行中指定领取的结构化与纯文本提示都写明编号

- 对应规格：SPEC-06。
- 前置：A、B 已上报；定时测试账本里有一条运行中的运行。
- 输入：`atb test next <B> --by qa-1 --json`；`atb test next <B> --by qa-1`（纯文本）。
- 预期：`--json` 输出可解析为带 notice 的对象，提示写明「定时测试运行中」与 B 的编号，不返回领取回执字段；纯文本同样写明两者；两次暂缓都不建运行记录、不取认领锁。
- 独立观测：命令输出 + 运行账本 + 锁文件。
- 来源：AI 测试（QA）轮头脑风暴补充（2026-12-06）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-branches-req-20261204-004.test.mjs","method":"test_spec06_sc19_定时测试运行中指定领取的结构化与纯文本提示都写明编号"}
```

