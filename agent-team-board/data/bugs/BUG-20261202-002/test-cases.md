# 测试用例 — BUG-20261202-002 列表接口对每个条目都重读整份确认账本

> 用例按「预期行为」分组，编号与 README「预期行为」节逐项对应。每条规格的文字直接复制自 README。

## 用例统计

- 总数：2 条新增用例，都是真实执行的黑盒用例；当前全部红灯（断言失败，ERR_ASSERTION），修复后应转绿。没有占位用例。
- 测试文件：`scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs`

| 预期行为 | 用例编号 | 当前结果 |
| --- | --- | --- |
| EXPECT-01 待确认徽标不变 | SC-BUG-20261202-002-01（基线部分）、SC-BUG-20261202-002-02（恢复部分） | 这两段断言当前是绿的；红灯来自同一用例里的 EXPECT-02、EXPECT-04 断言 |
| EXPECT-02 一次列表请求内账本至多读一次 | SC-BUG-20261202-002-01 | 红灯：实际读 3 次，预期 1 次 |
| EXPECT-03 页面开着时服务不再被占满 | 无专用用例，复用 SC-BUG-20261202-002-01 的引用 | 红灯（同上）。耗时和 CPU 是人工目测核对，不进自动化 |
| EXPECT-04 账本读失败时不出现「部分条目有徽标」 | SC-BUG-20261202-002-02 | 红灯：实际第 2、3 个条目带徽标，预期全部不带 |

### 入口与装配（按项目测试入口规则）

- 分区：`ui/`。文件调用 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard`，它用启动命令 `scripts/atb.mjs serve`（`package.json` 的 `uiTest.startup`）拉起看板服务，再用浏览器打开业务首页 `http://127.0.0.1:{port}/?project=/mock/project`（端口动态分配）。之后用例把页面导航到同源 `/api/health`，目的是停掉页面 2 秒一次的轮询，保证接下来读账本的只有用例自己发的那一次请求。
- 环境边界：文件系统走 `litenvi-node/lite-fs.mjs` 内存卷（由 `i_openBoard` 装配）；用例只额外调用公开的 `liteFs.t_inject` 挂一条故障规则，并用它的 `matches` 谓词统计或拦截对账本文件的读取，用例结束后移除。不 Mock 任何业务函数，不预置业务步骤的结果。
- 播种数据：3 个「已接受」条目（`i_boardData` + `i_item`），账本 `runtime/confirms/confirms.json` 里 3 条「待人工确认分析」记录。

### 用例影响

核查范围：`scripts/tests` 下所有请求 `/api/board` 或读取 `confirms.json` 的用例（`scripts/tests/ui/tasks/confirms.test.mjs`、`confirm-multi-instance.test.mjs`、`confirm-project-isolation.test.mjs`、`requirements-list.test.mjs` 等）。本单不改变接口返回内容，只减少重复读取，所以：

- 没有既有用例需要修改、删除或放宽断言。
- 既有绿灯用例里间接证明 EXPECT-01 的：`scripts/tests/ui/tasks/confirms.test.mjs` 的 `test_SC_CONFIRM_01_分析问题展示与重开`（经 `i_openConfirmation` 播种一条待确认分析记录后，页面任务页能看到该条目的确认卡片）和 `test_SC_CONFIRM_07_开发确认候选与保持挂起`（开发类待确认记录同样呈现）。它们证明徽标能出现，但不逐字段核对内容；逐字段核对由 SC-BUG-20261202-002-01 的基线断言承担。

### 运行命令

```bash
node --test scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs
npx eslint scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs
```

分析阶段实际执行结果（2026-12-02）：2 例均红灯（ERR_ASSERTION）；lint 0 错误 0 警告。

## 具体用例

### EXPECT-01 待确认徽标不变

规格文字（与 README 逐字一致）：

> 前置环境：确认账本里有处于「待确认」（waiting 或已确认续跑 confirmed）状态的条目。
> 操作：打开看板页面，或直接请求列表接口 `GET /api/board`。
> 预期结果：这些条目照常带「待确认」徽标，徽标内容与修复前一致：`state`（状态）、`kind`（AI 开发 / AI 分析）、`blockType`（待人工确认提交 / 待人工确认分析）、`reason`（原因）、`declaredAt`（声明时间）、`runId`（运行号）六个字段逐项等于账本记录；账本里没有活动记录的条目不带徽标；人工处理后徽标按原规则消失。列表接口只读，不改动账本。

#### 正常流程

##### SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全（与 EXPECT-02 共用）

- 对应预期：EXPECT-01（基线部分：徽标六个字段逐项核对、账本不被改动）、EXPECT-02。
- 前置数据：3 个已接受条目，账本里 3 条 waiting 记录。
- 入口操作：页面离开看板后，直接请求 `GET /api/board` 一次。
- 预期：响应 200；列表恰含 3 个条目；每个条目的 `confirm` 深等于 `{ state, kind, blockType, reason, declaredAt, runId }` 的账本值；这一次请求内账本被读 1 次。
- 独立观测：响应体逐字段比对；读取次数来自文件系统边界的计数器。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs", "method": "testBoardReadsConfirmLedgerOncePerRequest"}
```

##### SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致（与 EXPECT-04 共用）

- 对应预期：EXPECT-01（读取恢复后的部分）、EXPECT-04。
- 预期（本规格下只看最后一段）：移除故障后的下一次请求，3 个条目的 `confirm` 全部恢复为账本值。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs", "method": "testBoardToleratesSingleLedgerReadFailure"}
```

### EXPECT-02 一次列表请求内账本至多读一次

规格文字（与 README 逐字一致）：

> 前置环境：任意条目数（用例用 3 个条目、每个条目账本里都有一条待确认记录），账本文件 `runtime/confirms/confirms.json` 存在且可读。
> 操作：请求一次 `GET /api/board`。
> 预期结果：处理这一次请求期间，账本文件只被完整读取 1 次，不随条目数增加（现状是每个条目读 1 次，3 个条目读 3 次）。条目本身的列表内容与 EXPECT-01 一致。说明：这一条是 EXPECT-03 的直接原因，也是自动化用例的判定依据；只给「按编号取记录」的函数加缓存、但循环里仍逐条目去取的改法，不满足这一条（见文末「分析补充，待人工确认」第 1 点）。

#### 正常流程

##### SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全

- 对应预期：EXPECT-02（主分组）。
- 前置数据：同上。
- 入口操作：挂上「只计数、不拦截」的读取计数器后，直接请求 `GET /api/board` 一次。
- 预期：计数器等于 1。当前实际 3，红灯。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs", "method": "testBoardReadsConfirmLedgerOncePerRequest"}
```

### EXPECT-03 页面开着时服务不再被占满

规格文字（与 README 逐字一致）：

> 前置环境：本仓库数据规模（约 650 个条目、账本约 750 KB），一个看板页面持续打开。
> 操作：观察 1 分钟；期间执行 `curl -s -o /dev/null -w '%{time_total}\n' http://127.0.0.1:8888/api/health`。
> 预期结果：服务进程 CPU 明显低于一个核（`ps -o %cpu,time -p <pid>`）；`/api/health` 在 1 秒内返回 200；`/api/board` 单次耗时从秒级降到几十毫秒量级，条目从约 100 个涨到约 600 个时耗时不会成倍增长。这一项是人工目测核对，不进自动化用例（耗时数字随机器和负载波动，无法稳定断言）；自动化只验证它的直接原因 EXPECT-02。

#### 正常流程

##### SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全（复用引用）

- 对应预期：EXPECT-03（间接覆盖）。这一项没有专用用例：耗时和 CPU 占用无法稳定断言，所以自动化只验证它的直接原因「账本至多读一次」。真实规模下的耗时、CPU 与 `/api/health` 响应时间由人工按上面规格文字目测核对，记为未覆盖的自动化范围。
- 实际位置（复用）：

```code-ref-js
{"path": "scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs", "method": "testBoardReadsConfirmLedgerOncePerRequest"}
```

### EXPECT-04 账本读失败时不出现「部分条目有徽标」

规格文字（与 README 逐字一致）：

> 前置环境：同 EXPECT-02；账本文件某一次读取失败（例如被临时占用、权限不足）。
> 操作：请求一次 `GET /api/board`。
> 预期结果：接口照常返回 200，全部条目都在、条目自身字段与正常请求一致；因为这一次只读一次账本且读失败，所以所有条目都不带徽标（沿用既有口径：账本读不到按「无记录」处理，不报错）；不会出现一部分条目有徽标、一部分没有。账本内容不被改动。读取恢复后的下一次请求，徽标全部恢复到 EXPECT-01 的结果。

#### 异常流程

##### SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致

- 对应预期：EXPECT-04（主分组）。
- 前置数据：同上；先正常请求一次取基线（条目自身字段、账本原文）。
- 入口操作：挂「账本第一次读取报 EACCES、之后恢复」的故障，直接请求 `GET /api/board` 一次，随后移除故障。
- 预期：装配自检——故障确实被命中一次；响应 200；带徽标的条目编号列表为空（当前实际为第 2、3 个条目，红灯）；3 个条目都在；条目去掉 `confirm` 后的字段与基线深相等；账本原文与基线逐字相同；移除故障后的下一次请求 3 个徽标全部恢复。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs", "method": "testBoardToleratesSingleLedgerReadFailure"}
```

## 未覆盖范围

- EXPECT-03 的耗时与 CPU：不做自动化断言，原因见该组说明。
- 真实规模（约 650 个条目、750 KB 账本）下的表现：用例只用 3 个条目验证「读取次数不随条目数增长」。
- 「人工处理后徽标按原规则消失」：由确认流程的既有用例覆盖（`confirms.test.mjs`），本单不重复。
