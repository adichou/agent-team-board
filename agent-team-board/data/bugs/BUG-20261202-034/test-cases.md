# 测试用例 — BUG-20261202-034 批量开发沿用旧执行规范，将新日志写入 docs 旧目录

本单验证一件事：批量开发使用的执行规范副本必须跟随插件当前版本刷新，旧文案（指向 docs/agent-team-board 旧布局）不得再进入新批次。用例经「AI 开发」面板与 atb CLI 两个真实入口触发 batch create，断言落盘的 runtime 副本、批次账本与历史批次目录。

## 用例统计

- **总数：3 条**，都在 `scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs`。
- 按预期行为分组：
  - EXPECT-01 存量旧副本刷新：SC-WS-01（1 条，本轮登记的红灯用例，当前实现下实测红——旧副本原样保留）
  - EXPECT-02 首次初始化（回归护栏）：SC-WS-02（1 条，既有行为，不登记引用）
  - EXPECT-03 历史批次证据不被覆盖（回归护栏）：SC-WS-03（1 条，既有行为 + 修复后末段转绿，不登记引用）
- 红灯情况（2026-12-02 实测，`node --test scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs`，2 fail 1 pass）：
  - SC-WS-01 红在「runtime 副本应被刷新而不是保留旧文案」——即 Bug 所述旧副本不刷新的直接复现；
  - SC-WS-03（护栏）末段「runtime 副本应刷新为新文案」同为红，与 SC-WS-01 同根因，开发修复后一并转绿；其护栏断言（历史批次快照不被覆盖、新批次账本落盘）当前已通过。
- 测试入口与装配（项目启用 `atb/no-undeclared-entry-in-test`）：分区 `scripts/tests/ui/batch/`；helper 链 `i_openDevelop`（`scripts/tests/lib/batch-util.mjs` → `lite-board.mjs`）——t_mock lite-fs / lite-server / lite-child_process / lite-http，spawn `atb serve` 起进程内服务；SC-WS-03 另经 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）走 atb CLI `batch create --json`。种子数据经 `i_boardData` 的 `seed(fs)` 参数写入内存卷，不触碰宿主真实文件。
- 用例影响：**未修改任何既有用例**。核查范围：`scripts/lib/batch.mjs` 的 `f_ensureDispatch` / `i_createBatch` / 提示词生成，`scripts/tests/ui/tasks/dispatch*.test.mjs` 与 `scripts/tests/ui/batch/` 既有批次用例——它们的夹具要么不预置 worker-spec.md（走首次复制路径，行为不变），要么不断言副本内容；无需修订。

运行命令：

```bash
node --test scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs
npx eslint scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs --max-warnings 0
```

本轮实际结果（2026-12-02 分析轮）：新增用例实跑 1 绿 2 红（SC-WS-01 登记红灯成立、SC-WS-03 护栏末段随同根因红）；`npx eslint --max-warnings 0` 0 错误 0 警告。开发修复后 SC-WS-01 转绿、SC-WS-03 全绿。

## 具体用例

按预期行为分组，SC-WS-01 为正常流程修复目标，SC-WS-02/03 为回归边界（护栏）。

### EXPECT-01 升级后的存量项目刷新旧规范副本

#### 正常流程

##### SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本

- 对应预期行为：EXPECT-01（兼 EXPECT-02 的「运行材料统一写 runtime」——副本刷新后新批次的指引不再指向 docs 旧目录）。
- 前置数据：内存卷 `runtime/dispatch/worker-spec.md` 预置旧文案副本（标题「批量实施执行规范（Zcode worker）」，两处引用 `docs/agent-team-board/dispatch/...`，与 2026-12-01 本仓实际留存的旧副本逐字同型）。
- 入口与操作：「AI 开发」面板点「启动」（真实 batch create）。
- 预期：`runtime/dispatch/worker-spec.md` 被刷新——内容不再含 `docs/agent-team-board`、指向 `agent-team-board/runtime/dispatch/worker-spec.md`；新批次账本落盘；若本轮生成批次内规范快照，快照同样不含旧布局路径。
- 当前实际（红灯原因）：副本保持旧文案原样（`assert.notEqual` 失败），新批次继续引用旧指引。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs","method":"testStaleWorkerSpecRefreshed"}
```

### EXPECT-02 首次初始化场景保持（回归护栏）

#### SC-WS-02 首次初始化的副本来自插件当前规范

- 对应预期行为：EXPECT-02（登记「回归验证覆盖首次初始化」的一半）。
- 前置数据：不预置 worker-spec.md。
- 操作：面板点「启动」。
- 预期：副本由插件源复制而来——指向 runtime 新路径、不含 docs 旧路径（保持既有正确行为）。
- 文件/方法：同文件 `testFreshCopyFromPluginSpec`（护栏，不登记引用）。

### EXPECT-03 已启动批次的历史证据不被覆盖（回归护栏）

#### SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖

- 对应预期行为：EXPECT-03（登记「保留已启动批次的规范快照及已有历史证据」）。
- 前置数据：预置旧文案副本 + 种子一份历史批次（`batch-20261101-040000-00c1`，目录内含旧文案 worker-spec.md 快照）。
- 操作：经 atb CLI `batch create --json` 创建新批次（mock Agent 真实命令入口）。
- 预期：历史批次的快照逐字不变；恰新增一份新批次账本；runtime 副本刷新为新文案（该断言与 SC-WS-01 同根因，修复前红、修复后绿）。
- 文件/方法：同文件 `testExistingBatchSnapshotUntouched`（护栏，不登记引用）。

## 未覆盖范围

- 「旧目录清理」（迁移 docs/agent-team-board 历史材料并删除目录）是对本仓库的一次性数据整理与主仓操作，不属于可执行用例的行为规格；验收时人工核对：迁移后 dev 上 `docs/agent-team-board/` 不存在、新批次创建后该目录不被重建、`agent-team-board/runtime/dispatch/runs/` 含迁入的历史运行材料（同名不覆盖）。
- 迁移的文件级完整性（逐份 blocked 说明 / 日志）由迁移时的人工逐份核对承担，不写自动化用例（一次性操作，测试价值低于核对成本）。
