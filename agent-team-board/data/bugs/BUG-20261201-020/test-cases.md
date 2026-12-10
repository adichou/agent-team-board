# 测试用例 — BUG-20261201-020 变异测试对零用例文件的判定

本单验证一件事：变异测试（REQ-20261127-001）不应把「没有真实用例」的夹具文件当成跑绿用例提 Bug。用例通过看板 HTTP 接口真实触发定时任务，内存 Git 播种合入提交，`node --test` 复验进程按文件返回真实 TAP 形状，断言读运行账本与 `data/bugs/` 目录两类独立事实。

## 用例统计

- **总数：2 条**，均为本轮新登记的可执行黑盒用例；当前实现下为**红灯**（实测失败，见下），修复后应转绿。
- 按预期行为分组：
  - EXPECT-01 零用例文件不判跑绿、不提 Bug：SC-MUT-B01（1 条）
  - EXPECT-02 零用例文件不使运行失败：由 SC-MUT-B01 同例覆盖（不重复计数）
  - EXPECT-03 判别不误伤真实用例：SC-MUT-B02（1 条）
- 测试文件：scripts/tests/ui/tasks/cron-mutation-bug-20261201-020.test.mjs
  - SC-MUT-B01 → testCaselessFixtureNotStableGreen
  - SC-MUT-B02 → testMixedFixtureAndRealCaseDay
- 执行命令：`node --test scripts/tests/ui/tasks/cron-mutation-bug-20261201-020.test.mjs`
- lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-bug-20261201-020.test.mjs`（0 错误 0 警告，2026-12-02 实测）
- 红灯情况（2026-12-02 实测，退出码 1、`# fail 2`）：
  - SC-MUT-B01 失败于「夹具被记为 stable-green」（ERR_ASSERTION，actual 为 stable-green）——即 Bug 所述误报行为的直接复现；
  - SC-MUT-B02 失败于「夹具同样被判 stable-green」（真用例判定断言先通过，说明误伤与漏判同时存在）。
- 用例影响：**未修改任何既有用例**。既有 scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs 的 6 例（SC-MUT-01..06）覆盖的判定行为不在本单变更范围，已实测全部通过（`# pass 6`、`# fail 0`），作为回归护栏不重复登记。
- **用例影响（2026-12-02 开发轮修订，1 处装配）**：BUG-20261201-011 的「窗口实现核查」机制合入 dev 后，专属测试文件窗口内没有对应单号的 feat/fix 实现提交会被跳过、不进复验——本文件夹具窗口内原只有 test: 提交，SC-MUT-B02 的真用例文件（`-bug-20261201-020.test.mjs` 专属命名）因此未进入 results。修订：夹具在窗口内补一笔 `feat: 变异判定识别零用例文件 BUG-20261201-020` 实现提交（触及 scripts/lib 非测试源码），使复验路径成立；断言零变化、强度不减。修订后实跑本文件 2/2 通过、护栏文件 10/10 通过。

## 具体用例

### EXPECT-01 零用例文件不判跑绿、不提 Bug

#### 正常流程

##### SC-MUT-B01 零用例夹具文件不判跑绿不提 Bug

- 对应预期行为：EXPECT-01，兼验 EXPECT-02 的运行状态断言（主分组计一次）。
- 前置数据：内存 Git 仓库，昨日窗口内合入 scripts/tests/lib/ 下零用例夹具文件（无 `test()` 注册）。
- 入口与操作：POST /api/cron-tasks 创建「昨日集成核验」任务，虚拟时钟推进触发运行；全量 npm mock 为绿，变异复验 `node --test` 对夹具文件返回文件级 ok TAP（`ok 1 - <文件路径>`，无子用例）。
- 预期：`mutation.results` 中该文件条目 status ≠ `stable-green`；`data/bugs/` 无新增 BUG 目录；`run.status` = `ok`。
- 当前实际（红灯原因）：status = `stable-green` 且自动提 Bug、运行失败。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-bug-20261201-020.test.mjs","method":"testCaselessFixtureNotStableGreen"}
```

### EXPECT-02 零用例文件不使运行失败

- 由 SC-MUT-B01 同例覆盖（`run.status` 断言），统计不重复计数；用例详情见 EXPECT-01 分组。

### EXPECT-03 判别不误伤真实用例

#### 正常流程

##### SC-MUT-B02 判别不误伤真实用例的跑绿核验

- 对应预期行为：EXPECT-03。
- 前置数据：同日合入两个文件——scripts/tests/lib/ 下零用例夹具与 scripts/tests/ 下真实用例文件。
- 入口与操作：同 SC-MUT-B01；变异复验按文件分别返回（夹具 = 文件级 ok TAP，真用例 = 用例 ok TAP），三轮全绿。
- 预期：真用例条目 status = `stable-green`；夹具条目 status ≠ `stable-green`；只提 1 个 Bug 且其 README 归属真用例文件、不含夹具路径；`run.status` = `failed`（真用例跑绿仍应失败）。
- 当前实际（红灯原因）：夹具同样被判 `stable-green`，两条文件都进入提单路径。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-bug-20261201-020.test.mjs","method":"testMixedFixtureAndRealCaseDay"}
```
