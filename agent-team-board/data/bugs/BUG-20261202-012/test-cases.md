# 用例 — BUG-20261202-012 定时任务变异测试跑绿：SC-01 退回已计划作废提交挂起并保留失败现场

本单验证的是「变异测试机制按用例归因」这一新行为（预期行为见 README），输入形态是本单特有的「窗口内仅装配迁移」：文件被触碰、用例名与断言零变化、不增删用例。既有用例没有一条覆盖该输入，因此本单新增 2 条红灯用例；不修改、不删除任何既有用例。

## 用例统计

- **总数**：2 条（均为本轮新增的真实行为红灯用例，实测跑红于目标断言）。
- **按预期行为分组**：
  - EXPECT-01 装配类变更不改变核验对象：断言未变的存量用例不判跑绿、不计数 → SC-01（1 条）。
  - EXPECT-02 跑绿提单的用例名必须是真实核验对象，不得取文件首条冒名 → SC-02（1 条）。
  - EXPECT-03 既有正确行为不回归 → 不单独登记用例：SC-NEW 锚点断言内嵌在 SC-01 / SC-02 中（断言「窗口新增用例照常判稳定跑绿 / 恰好提一单」），SC-01/SC-02/SC-03 本体回归由既有用例承担（见下），统计只计 2 条、不重复计数。
- **测试文件与方法**：`scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs`（ui 分区，首跳页面为看板首页，真实入口为 HTTP `POST /api/cron-tasks` 创建定时任务）
  - SC-01 → `testAssemblyOnlySurvivorNotStableGreen`
  - SC-02 → `testNoBugForAssemblyOnlyFile`
- **用例影响**：无既有用例受规格影响。核查范围：`scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` 的 SC-MUT-01~06（场景均为窗口基线选取、跳过、稳定跑绿复用、未核验与混合判定，输入里被核验文件都含窗口新增用例，不含本单「仅装配迁移、零新增」的输入，保留不动）；`scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` 的 SC-01~03（本单严禁修改，当前 dev 实测 3/3 通过）。
- **红灯情况**：SC-01、SC-02 在当前 dev 实测跑红（`node --test` 真实执行，ERR_ASSERTION 落在各自「预期 2 / 预期 1」目标断言上，诊断信息带出误报现场数据——SC-KEEP 两条存量用例被判 stable-green 并以文件首条用例名 SC-KEEP-1 提单 BUG-20261202-001）；SC-NEW 锚点当前为绿（固定既有正确行为，开发后不得转红）。
- **未覆盖范围（如实记录）**：①装配迁移与新增用例混合在同一文件（部分用例断言变更 + 部分存量）；②同一用例窗口内先装配迁移再改断言的叠加形态；③非测试文件（scripts/tests/lib/ helper）被当用例文件复验的形态——该现场属 BUG-20261201-020 登记范围，不在本单断言内。以上待开发实现后按需补充或并入对应单验证。
- **执行入口与装配记录**（ui 分区）：经 `i_openBoard`（scripts/tests/lib/lite-board.mjs）启动看板并导航首页；helper 链 `i_openBoard → i_boardData / i_item`，内存 Git 经 lite-board 的 git 门面提供真实命令执行；环境边界只打桩外部依赖——`mgr` npm（全量 TAP）、`mgr` node `--test`（变异 TAP）、`liteTimer` 虚拟时钟 + cron-tasks.mjs 计时器遮蔽注入（module register 钩子）；不 Mock 自研业务函数。
- **执行命令**：
  - 用例：`node --test scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs`
  - lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs`（当前 0 错误 0 警告）
  - 关联回归：`node --test scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs`（当前 dev 3/3 通过）

## 具体用例

### EXPECT-01 装配类变更不改变核验对象：断言未变的存量用例不判跑绿、不计数

#### 正常流程

##### SC-01 装配迁移不改断言时存量用例不得判稳定跑绿

前置：内存 Git 基线提交含旧文件两条存量用例（SC-KEEP-1 + SC-KEEP-2）；窗口提交只做装配迁移（helper 改异步、新增 import、用例体改 await），两条用例的名称与断言逐字未变、不新增不删减用例；同时新增审计文件（SC-NEW 为窗口新增用例）；`node --test` 对两个文件回全绿 TAP——即 confirm-cancel-return-planned 被 BUG-20261202-012 误报的等比现场。

操作：从看板 HTTP 接口创建定时任务（上海时区，`* * * * *`），虚拟时钟推进触发一次完整运行（全量 + 变异）。

预期（含独立观测）：
1. SC-NEW 锚点（应保持通过）：变异账本存在 `{status: stable-green, cases 含 SC-NEW}` 条目——窗口新增用例照常被判「有问题」；
2. 目标断言（当前红灯）：变异账本不存在 `{status: stable-green, cases 含 SC-KEEP-1 或 SC-KEEP-2}` 条目——断言未变的存量用例不得被判跑绿；实际观测到两条存量用例的误报条目（诊断信息携带完整账本明细）；
3. `node --test` 至少真实启动 3 次（核验真实发生，非纸面判定）。

独立事实：变异账本读自 `runtime/cron/runs.json` 的 `mutation.results`（与提单数据同源独立读取）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs","method":"testAssemblyOnlySurvivorNotStableGreen"}
```

#### 异常流程

暂无登记用例：装配迁移与断言变更叠加、同文件混合存量与新增等分支列入统计「未覆盖范围」，待开发实现后按现场补充；不凭空造与场景无关的验证。

### EXPECT-02 跑绿提单的用例名必须是真实核验对象，不得取文件首条冒名

#### 正常流程

##### SC-02 装配迁移不改断言时不得为存量用例提单冒名

前置：与 SC-01 同一现场（独立装配一份新看板与运行，互不污染）；旧文件首条用例为 SC-KEEP-1——对应本单原始误报「SC-01 被推上 Bug 标题」的形态。

操作：运行前断言 Bug 目录为空（独立基线），触发一次完整运行后逐个读取 `data/bugs/BUG-*/README.md` 原文。

预期（含独立观测）：
1. 目标断言（当前红灯）：不出现正文/标题含存量用例名 SC-KEEP-1 或 SC-KEEP-2 的 Bug——实际观测到 `BUG-20261202-001` 以文件首条用例 SC-KEEP-1 名义提单；
2. SC-NEW 锚点（应保持通过）：恰好一单含窗口新增用例名 SC-NEW——真实核验对象的提单与复用行为不变。

独立事实：Bug 用例名取自自动提单落盘的 README 原文（文件系统独立读取，非账本字段互证）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs","method":"testNoBugForAssemblyOnlyFile"}
```

#### 异常流程

暂无登记用例：多核验对象并提、提单失败重试等分支属开发实现细节，待实现后按既有 SC-MUT-03 的复用口径验证。

### EXPECT-03 既有正确行为不回归（关联回归，不新增登记）

- SC-NEW 锚点断言已内嵌于 SC-01 / SC-02（统计不重复计数）。
- SC-01/SC-02/SC-03 本体：复用既有用例「SC-01 退回已计划作废提交挂起并保留失败现场」等三条（scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs，当前 dev 3/3 通过）。本单不修改该文件；开发收口后复跑同一命令确认仍全绿即完成回归。
- 既有变异机制用例 SC-MUT-01~06（scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs）不受本单影响，保留不动；开发收口后随全量测试复跑。
