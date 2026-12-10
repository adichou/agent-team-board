# 用例 — BUG-20261202-029 定时任务变异测试跑绿：T1-lite 设置非法选择矩阵与计数器保留

本单验证的是「变异测试机制按用例归因」这一新行为在本单现场的形态（预期行为见 README）。既有用例没有一条覆盖「窗口内仅删除用例（随功能下线）、文件剩余唯一存量用例被 cases[0] 冒名」的输入，因此本单新增 2 条红灯用例；不修改、不删除任何既有用例。

## 用例统计

- **总数**：2 条（均为本轮新增的真实行为红灯用例，实测跑红于目标断言）。
- **按预期行为分组**：
  - EXPECT-01 仅删除用例的文件：存量用例不进核验对象，不判跑绿，不提单 → SC-01（1 条）。
  - EXPECT-02 跑绿提单的用例名必须是真实核验对象 → SC-02（1 条）。
  - EXPECT-03 既有正确行为不回归 → 不单独登记用例：SC-NEW 锚点断言内嵌在 SC-01 / SC-02 中（断言「窗口新增用例照常判稳定跑绿 / 恰好提一单」），T1-lite 本体回归由既有用例承担（见下），统计只计 2 条、不重复计数。
- **测试文件与方法**：`scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs`
  - SC-01 → `testDeletedOnlyFileSurvivorNotStableGreen`
  - SC-02 → `testNoBugUnderSurvivorCaseName`
- **用例影响**：无既有用例受规格影响。核查范围：`scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` 的 SC-MUT-01~06（场景均为「窗口内新增用例」，当前 dev 实测 6/6 通过，不含本单「仅删除」输入，保留不动）与 `scripts/tests/ui/tasks/dispatch-model-api.test.mjs` 的 T1-lite 本体（行为不在本单修改范围，当前 dev 实测 1/1 通过，保留不动）。同系列夹具（BUG-20261202-008/009/014 各自的红灯用例）在其他条目工作区，与本夹具互不影响。
- **红灯情况**：SC-01、SC-02 在当前 dev 实测跑红（`node --test` 真实执行，ERR_ASSERTION 落在各自目标断言上，诊断信息带出误报现场数据——SC-01 报出 `{file: policy-…, status: stable-green, cases: [SC-KEEP]}` 的误报条目；SC-02 报出以存量用例名自动登记的 BUG-20261202-001）；SC-NEW 锚点断言当前为绿（固定既有正确行为，开发后不得转红）。
- **未覆盖范围（如实记录）**：①同一文件窗口内「先删后增」（同名用例重建、改名重建）的组合；②删除与新增落在同一文件内（本夹具把删除文件与新增文件分开装配，贴近生产现场 dispatch-model-api.test.mjs 与新文件分离的形态）；③scripts/tests/lib/mock-agent.mjs 这类非测试文件被当用例文件复验的形态——属 BUG-20261201-020 登记范围，不在本单断言内。以上待开发实现后按需补充或并入对应单验证。
- **执行入口与装配记录**（ui 分区）：经 `i_openBoard`（scripts/tests/lib/lite-board.mjs）启动看板，HTTP `POST /api/cron-tasks` 创建定时任务作为真实入口；helper 链 `i_openBoard → i_boardData / i_item`，内存 Git 由 scripts/tests/lib/atb-git-proxy.mjs 提供真实命令执行；环境边界只打桩外部依赖——`mgr` npm（全量 TAP）、`mgr` node `--test`（变异 TAP）、`liteTimer` 虚拟时钟 + cron-tasks.mjs 计时器遮蔽注入；不 Mock 自研业务函数。
- **执行命令**：
  - 用例：`node --test scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs`
  - lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs`（当前 0 错误 0 警告）
  - 关联回归：`node --test scripts/tests/ui/tasks/dispatch-model-api.test.mjs`（当前 dev 1/1 通过）、`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（当前 dev 6/6 通过）

## 具体用例

### EXPECT-01 仅删除用例的文件：存量用例不进核验对象，不判跑绿，不提单

#### 正常流程

##### SC-01 窗口内仅删除用例时存量用例不得判稳定跑绿

前置：内存 Git 基线提交含旧文件两用例（SC-KEEP 保留用例 + SC-RETIRED 待下线用例）；窗口提交只删除 SC-RETIRED（SC-KEEP 逐字未动、剩为文件唯一用例）并新增审计文件（SC-NEW）；`node --test` 对两文件回全绿 TAP——即 dispatch-model-api.test.mjs 被误报的等比现场（T2-lite 随功能下线被删、T1-lite 剩为唯一用例）。

操作：从看板 HTTP 接口创建定时任务（上海时区，`* * * * *`），虚拟时钟推进触发一次完整运行（全量 + 变异）。

预期（含独立观测）：
1. SC-NEW 锚点（应保持通过）：变异账本存在 `{status: stable-green, cases 含 SC-NEW}` 条目——窗口新增用例照常被判「有问题」；
2. 目标断言（当前红灯）：变异账本不存在 `{status: stable-green, cases 含 SC-KEEP}` 条目——存量用例不得被判跑绿；实际观测到误报条目（诊断信息携带完整账本明细）；
3. `node --test` 至少真实启动 3 次（核验真实发生，非纸面判定）。

独立事实：变异账本读自 `runtime/cron/runs.json` 的 `mutation.results`（与提单数据同源独立读取）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs","method":"testDeletedOnlyFileSurvivorNotStableGreen"}
```

#### 异常流程

暂无登记用例：本预期的异常分支（同文件先删后增、删除与新增同文件混合）列入统计「未覆盖范围」，待开发实现后按现场补充；不凭空造与场景无关的验证。

### EXPECT-02 跑绿提单的用例名必须是真实核验对象

#### 正常流程

##### SC-02 跑绿提单不得冒名文件剩余的存量用例

前置：与 SC-01 同一现场（独立装配一份新看板与运行，互不污染）；文件删除下线用例后仅剩一条存量用例，现状提单取 `cases[0]` 必然冒名该存量用例——本单生产现场的确定性误报形态。

操作：运行前断言 Bug 目录为空（独立基线），触发一次完整运行后逐个读取 `data/bugs/BUG-*/README.md` 原文。

预期（含独立观测）：
1. 目标断言（当前红灯）：不出现正文/标题含存量用例名 SC-KEEP 的 Bug——实际观测到 BUG-20261202-001 以 SC-KEEP 名义提单；
2. SC-NEW 锚点（应保持通过）：恰好一单含窗口新增用例名 SC-NEW——真实核验对象的提单与复用行为不变。

独立事实：Bug 用例名取自自动提单落盘的 README 原文（文件系统独立读取，非账本字段互证）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs","method":"testNoBugUnderSurvivorCaseName"}
```

#### 异常流程

暂无登记用例：多核验对象并提、提单失败重试等分支属开发实现细节，待实现后按既有 SC-MUT 系列的复用口径验证。

### EXPECT-03 既有正确行为不回归（关联回归，不新增登记）

- SC-NEW 锚点断言已内嵌于 SC-01 / SC-02（统计不重复计数）。
- T1-lite 本体：复用既有用例「T1-lite 设置非法选择矩阵与计数器保留」（scripts/tests/ui/tasks/dispatch-model-api.test.mjs，当前 dev 1/1 通过）。本单不修改该文件；开发收口后复跑同一命令确认仍通过即完成回归。
- T2-lite 删除是 REQ-20261124-004 SPEC-02 的规格行为，无替代用例需求；「仅删除不产生核验对象」的边界由 SC-01 承担。

## 执行流水

- 2026-12-02 分析阶段（本条目工作区）：`node --test scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs` → 2 条用例全部按目标断言跑红（SC-01：`存量用例 SC-KEEP 未在窗口内新增或变更断言，不得判稳定跑绿`；SC-02：`不得为窗口内未变更的存量用例提单（实际：BUG-20261202-001）`）；`npx eslint` 该文件 0 错误 0 警告；关联回归 `dispatch-model-api.test.mjs` 1/1 通过、`cron-mutation-req-20261127-001.test.mjs` 6/6 通过。红灯属「实现尚未完成的预期失败」，作为开发输入保留；详细运行结果归测试报告（收口后生成）。
