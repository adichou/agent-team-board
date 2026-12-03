# 测试用例 — BUG-20261202-022 定时任务变异测试跑绿：SC-REQ-ASSOC-01（变异阶段对「一次合入改同文件两条核验对象用例」的记录、提单覆盖与来源归属）

## 用例统计

预期行为编号见 [README](./README.md)。本单登记 **3 条用例**，都在同一个新增测试文件里；另有护栏由既有测试文件承担（规则要求不登记进条目用例）。

- 测试文件：`scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs`
- 入口分区：`ui/`——经 lite 看板装配真实启动 `atb serve` 并导航到业务首页（`http://127.0.0.1:{port}/?project=/mock/project`），定时任务经看板 HTTP 接口 `POST /api/cron-tasks` 创建，变异阶段走 cron-tasks.mjs 的真实调度、Git 基线工作区与复验进程链路。
- 调用的 helper 链：`i_openBoard` / `i_boardData` / `i_item`（`scripts/tests/lib/lite-board.mjs`，看板页面与内存卷装配）、`i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`，内存 Git 操作面）、`mgr`（`litenvi-node/lite-cmd-mgr.mjs`，npm / node 命令替身）、`liteTimer`（`litenvi-node/lite-timer.mjs`，虚拟时钟推演定时触发与昨日窗口）、`register` 加载钩子（向 cron-tasks.mjs 预置 lite-timer 导入，与 `cron-mutation-req-20261127-001.test.mjs` 同一装配）。
- 环境边界说明：唯一定制的边界是复验子进程——`node --test` 一律回绿 TAP。变异阶段本身（候选选取、基线工作区检出、三轮复验、提单归属、Bug 落盘）全部走真实生产代码，Git 仓库是真实内存 Git，不用业务替身。

| 预期行为 | 用例编号 | 数量 | 当前结果（2026-12-03，条目工作区 dev 头） |
| --- | --- | --- | --- |
| EXPECT-01 变异跑绿的判定与记录按用例粒度 | SC-BUG22-01 | 1 | 通过（cases = `[甲, 乙]`，不含存量用例） |
| EXPECT-02 提单逐条覆盖当日合入且跑绿的用例 | SC-BUG22-02 | 1 | 通过（甲、乙都出现在提单用例名行） |
| EXPECT-03 引入来源按窗口合入提交归属 | SC-BUG22-03 | 1 | 通过（itemId = REQ-20261101-003） |

**用例影响与修订（2026-12-03 重新分析，run-20261203-075702-dd7c）**

开发方交回原因：SC-BUG22-01/02 的夹具把用例甲的窗口变更写成「改 async/await、断言逐字不变」，并要求甲进入跑绿清单和提单；而已人工确认并已实现的 BUG-20261202-012 规定这种用例不是核验对象。复核属实（领取时实测账本 cases 只有 `[乙]`，01/02 红在目标断言上，03 已绿）。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUG22-01 跑绿清单只记当日合入用例不混入窗口外存量用例 | `cron-mutation-green-scope-bug-20261202-022.test.mjs` / `test_SC_BUG22_跑绿清单只记当日合入用例不混入窗口外存量用例` | EXPECT-01：核验对象明确为「新增 + 断言表达式有变更」的用例 | 输入：用例甲的窗口变更从「改 async/await」改为真实断言变更 `assert.equal(1 + 1, 2)` → `assert.equal(2 + 2, 4)`；断言不变 | 修改夹具：原夹具与 BUG-20261202-012 冲突，不是产品缺陷 | `node --test scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs` |
| SC-BUG22-02 提单逐条覆盖当日合入且跑绿的用例 | 同文件 / `test_SC_BUG22_提单逐条覆盖当日合入且跑绿的用例` | EXPECT-02：写明「同来源合单、逐条列用例名」 | 输入同上；断言不变 | 修改共用夹具，原因同上 | 同上 |
| SC-BUG22-03 引入来源按窗口合入提交归属 | 同文件 / `test_SC_BUG22_引入来源按窗口合入提交归属` | 无 | 仅共用夹具的输入随之变化；断言不变 | 保留；领取时已通过（BUG-20261202-010 已覆盖） | 同上 |

既有用例核查：`scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01～06）、`cron-mutation-assembly-only-bug-20261202-012.test.mjs`（SC-01/02）、BUG-20261202-008/010/011 的套件。本单不改变任何行为规格（规格以这些已确认单为准），因此**没有需要修订的既有用例**。

**护栏对照**（执行命令见下，不登记进条目用例）：

| 护栏点 | 既有用例（文件 / 方法） | 对应预期 |
| --- | --- | --- |
| 真实新增用例三轮全绿仍提 Bug | `cron-mutation-req-20261127-001.test.mjs` / `testStableGreen`（SC-MUT-03） | EXPECT-02 |
| 只做装配迁移、断言未变的存量用例不进核验对象 | `cron-mutation-assembly-only-bug-20261202-012.test.mjs` / `testAssemblyOnlySurvivorNotStableGreen`、`testNoBugForAssemblyOnlyFile` | EXPECT-01 |
| 提单按核验对象逐条列用例名 | BUG-20261202-011 套件 / `testBugNamesVerifiedCase` | EXPECT-02 |
| 被点名用例与其界面行为保持通过 | `scripts/tests/ui/requirements/requirements-associations.test.mjs` 全部用例 | EXPECT-01 |

**运行命令**（在条目工作区根执行）：

```bash
# 本单用例（当前 dev 头 3/3 通过；修复前的实现会在目标断言上 ERR_ASSERTION）
node --test scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs
# 护栏（既有变异用例应保持全绿）
node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs
node --test scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs --max-warnings 0
```

**本轮实测红绿与 lint**：领取时 SC-BUG22-01/02 红（夹具冲突所致）、03 绿；修订夹具后 3/3 通过；lint 0 错误 0 警告。三条引用块均为领取时已有、原文未改，按规则不再要求红灯。

**未覆盖范围**：

- 「只加操作步骤、断言不变」的用例不进核验对象：属 BUG-20261202-012 的验收范围，本单不重复登记。
- 同一天多个条目改过同一条用例时「引入来源都写上」：本单现场只有单一来源条目，不重复造夹具。
- 提单拆成多单：已确认口径是同来源合单（BUG-20261202-011），本单不要求拆单。

## 具体用例

### EXPECT-01 变异跑绿的判定与记录按用例粒度

#### 正常流程

##### SC-BUG22-01 窗口内一次合入改动同文件两条核验对象用例时，账本跑绿清单只记这两条、不混入窗口外存量用例

- 对应预期：EXPECT-01 主场景。
- 前置数据：内存 Git 仓库基线提交（昨日 0 点前）含测试文件：用例甲（断言 `assert.equal(1 + 1, 2)`）+ 存量用例；看板有已完结条目 REQ-20261101-003；昨日窗口内另一分支把甲的断言改为 `assert.equal(2 + 2, 4)`（真实断言变更）、插入用例乙、存量用例逐字不动后快进合入 dev；测试文件名不带条目编号；`node --test` 替身一律回绿 TAP（三条用例全 ok，甲、乙排在前面）。
- 真实入口操作：`POST /api/cron-tasks` 创建「昨日集成核验」任务（timezone Asia/Shanghai）→ 虚拟时钟推进到期触发 → 轮询运行落定终态（含变异阶段）→ 读 `runtime/cron/runs.json` 的 mutation 结果。
- 预期与观测位置：
  - 变异基线为窗口前最后一个 dev 提交；
  - 该文件条目记 stable-green、实跑 3 轮；
  - 账本 cases 恰好等于 `[用例甲, 用例乙]`，不含窗口外存量用例。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs", "method": "test_SC_BUG22_跑绿清单只记当日合入用例不混入窗口外存量用例" }
```

### EXPECT-02 提单逐条覆盖当日合入且跑绿的用例

#### 异常流程

##### SC-BUG22-02 同批两条核验对象用例都跑绿时，两条都必须在提单中列名、不得只取文件首条 ok 用例

- 对应预期：EXPECT-02 主场景。
- 前置数据：同 SC-BUG22-01 的合入与三轮全绿复验。
- 真实入口操作：同 SC-BUG22-01 触发运行后，读 `data/bugs/` 下自动登记的 Bug README。
- 预期与观测位置：
  - 至少有一条自动提单；
  - 用例甲、用例乙的名字都能在提单 README 中找到（合单或分单均可）；
  - 窗口外存量用例不出现在任何提单的「- 用例名：」行。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs", "method": "test_SC_BUG22_提单逐条覆盖当日合入且跑绿的用例" }
```

### EXPECT-03 引入来源按窗口合入提交归属

#### 异常流程

##### SC-BUG22-03 文件名与用例标题都带不出归属时，从窗口合入提交说明定位来源条目，不写「未定位」

- 对应预期：EXPECT-03 主场景。
- 前置数据：同 SC-BUG22-01 的合入（提交说明带 REQ-20261101-003）与三轮全绿复验；测试文件名与条目用例登记都不提供归属线索。
- 真实入口操作：同 SC-BUG22-01 触发运行后，读账本 mutation.results 与自动提单 README。
- 预期与观测位置：
  - 账本该文件的跑绿记录 itemId 为 REQ-20261101-003；
  - 每条提单 README 的「引入来源」行写 REQ-20261101-003，不写「未定位」。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/ui/tasks/cron-mutation-green-scope-bug-20261202-022.test.mjs", "method": "test_SC_BUG22_引入来源按窗口合入提交归属" }
```
