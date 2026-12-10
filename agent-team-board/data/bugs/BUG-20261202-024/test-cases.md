# 测试用例 — BUG-20261202-024 变异测试按用例判定与提单完整性

预期行为编号见 [README](./README.md)。本单登记 **3 条用例**，都在同一个测试文件里。

## 用例统计

- 测试文件：`scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs`
- 入口分区：`ui/`——经 lite 看板装配真实启动 `atb serve` 并导航到业务首页（`http://127.0.0.1:{port}/?project=...`）；定时任务经看板 HTTP 接口 `POST /api/cron-tasks` 创建，变异阶段走 cron-tasks.mjs 的真实调度、Git 基线工作区与复验进程链路。UI 首跳页面：需求看板首页。
- 调用的 helper 链：`i_openBoard` / `i_boardData` / `i_item`（`scripts/tests/lib/lite-board.mjs`）、内存 Git（`f_envGit`，`i_run`）、`mgr`（`litenvi-node/lite-cmd-mgr.mjs`，npm / node 命令替身）、`liteTimer`（`litenvi-node/lite-timer.mjs`，虚拟时钟）、`register` 加载钩子（向 cron-tasks.mjs 预置 lite-timer 导入，与 `cron-mutation-req-20261127-001.test.mjs` 同一装配）。
- 环境边界说明：唯一定制的边界是命令——全量 `npm test` 回全绿 TAP，变异复验 `node --test` 按场景回固定 TAP。候选选取、基线检出、复验循环、提单、Bug 落盘全部走真实生产代码，不替换任何自研业务函数。

| 预期行为 | 用例编号 | 数量 | 当前结果（2026-12-03，条目工作区 dev 头） |
| --- | --- | --- | --- |
| EXPECT-01 同一核验文件内红绿并存时跑绿用例不得漏检 | SC-CASE-01 | 1 | **红**（跑绿的用例甲无任何登记，Bug 正文为空）——本单待实现 |
| EXPECT-02 稳定跑绿提单记录全部跑绿用例名 | SC-CASE-02 | 1 | 绿（BUG-20261202-011 已覆盖，回归护栏） |
| EXPECT-03 仅注释变更不产出整文件跑绿提单 | SC-CASE-03 | 1 | 绿（BUG-20261202-011 / 012 已覆盖，回归护栏） |

**用例影响与修订（2026-12-03 重新分析，run-20261203-080133-8df7）**

开发方交回原因：SC-CASE-01/02 夹具与已人工确认并已实现的 SC-FP-01 冲突（带单号新测试文件 + 窗口仅 test: 提交 + 无实现提交 + TAP 具名用例全绿）。复核属实：旧夹具文件正文只是占位文本、无 `test(` 块，圈不出核验对象，文件名单号 REQ-20261101-003 在窗口内又无实现提交，现实现按 SC-FP-01 口径记 non-case 跳过复验。领取时实测：SC-CASE-01 红在「变异复验应实际启动」、SC-CASE-02 红在运行 status、SC-CASE-03 绿——两条红灯均来自夹具矛盾，不是产品缺陷。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CASE-01 文件内红绿并存不漏检跑绿用例 | `cron-mutation-case-level-bug-20261202-024.test.mjs` / `testMixedWithinFile` | EXPECT-01 口径收紧为「核验范围内逐用例判定」，与 REQ-20261127-001 判定一致 | 输入：窗口内写入真实测试源码（甲、乙各带断言）+ 补该单号 feat: 实现提交；预期不变，另加「乙不得出现在提单用例名行」 | 修改共用夹具：原夹具与 SC-FP-01 冲突；补断言明确乙「没问题」的观测 | `node --test scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs` |
| SC-CASE-02 稳定跑绿提单记录全部跑绿用例名 | 同文件 / `testGreenBugListsAllCases` | EXPECT-02 写明「同来源合单、逐条列用例名」（BUG-20261202-011 口径） | 输入同上；断言不变（甲、乙都在提单正文中） | 修改共用夹具，原因同上；修订后当前 dev 通过 | 同上 |
| SC-CASE-03 仅注释变更不产出整文件跑绿提单 | 同文件 / `testCommentOnlyChangeSkipped` | EXPECT-03 补「账本留痕带原因、运行不因此失败」 | 断言只增强：原有空集合上的 `every` 改为必须找到该文件条目且状态为 non-case / migrated-green、有原因、bugId 为空、运行 ok | 保留并加强断言（原断言在结果为空时会空过） | 同上 |

既有用例核查：`scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01～06、SC-FP-01/02、SC-TP-01、SC-SH-01）、`cron-mutation-case-level-bug-20261202-011.test.mjs`（2 例）。本单 EXPECT-02/03 以这些已确认单的规格为准，EXPECT-01 只在「同一轮内不同用例红绿并存」上新增口径，不改变它们的场景——**没有需要修订的既有用例**。`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`（SC-01～SC-12）验证的实现行为未变，用例有效，不在本单修订。

**护栏对照**（不登记进条目用例）：

| 护栏点 | 既有用例（文件 / 方法） | 对应预期 |
| --- | --- | --- |
| 只有测试变更、无窗口实现时不核验不提单 | `cron-mutation-req-20261127-001.test.mjs` / `testNoImplNoGreenBug`（SC-FP-01） | EXPECT-03 |
| 窗口含实现提交时稳定跑绿仍登记 | 同文件 / `testImplStableGreenRegisters`（SC-TP-01） | EXPECT-02 |
| 提单按核验对象逐条列用例名 | `cron-mutation-case-level-bug-20261202-011.test.mjs` 全部用例 | EXPECT-02 |
| 轮次红绿混合记不稳定 | `cron-mutation-req-20261127-001.test.mjs` / `testMixedMutation`（SC-MUT-05） | EXPECT-01 既有口径 |

**运行命令**（在条目工作区根执行）：

```bash
# 本单用例（当前 1 红 2 绿；SC-CASE-01 应在「跑绿的用例甲应有独立跑绿登记」上 ERR_ASSERTION）
node --test scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs
# 护栏（既有变异用例应保持全绿）
node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs
node --test scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs --max-warnings 0
```

**本轮实测红绿与 lint**：领取时 SC-CASE-01/02 红（夹具与 SC-FP-01 冲突所致）、SC-CASE-03 绿；修订夹具后 SC-CASE-01 在目标断言上 ERR_ASSERTION（真实缺口）、SC-CASE-02/03 通过；护栏 12 例全绿；lint 0 错误 0 警告。三条 code-ref-js 引用块均为领取时已有、原文未改，按规则不要求红灯。

**未覆盖范围**：

- 跑绿用例在复跑某一轮转为断言失败（记没问题、不提单）：属「轮次红绿混合」既有口径（SC-MUT-05 覆盖），本单不重复登记。
- 同一文件内同时有跑绿用例与非断言错误用例：非断言错误归未核验的既有口径不变，本单不扩展。
- 真实现场（仅注释变更的 refine-autocommit 文件）在当前 dev 上已不再提单，由 SC-CASE-03 等价覆盖，不另造用例。

## 具体用例

### EXPECT-01 判定按用例：同一核验文件内红绿并存时，跑绿用例不得漏检

#### 正常流程

##### SC-CASE-01 文件内红绿并存不漏检跑绿用例

- 对应预期行为：EXPECT-01。
- 前置数据：内存 Git 仓库；昨日 0 点前 dev 上没有 `scripts/tests/sort-req-20261101-003.test.mjs`；昨日窗口内功能分支新增该文件（具名用例「用例甲 排序遵循更新时间」「用例乙 排序写入保留原值」，各带一条断言），随后补一笔 `feat: 排序行为实现 REQ-20261101-003`（写 scripts/lib/sort-req-20261101-003.mjs），快进合入 dev；看板有条目 REQ-20261101-003（done）。
- 真实入口操作：`POST /api/cron-tasks` 创建定时任务 → 虚拟时钟推进到期触发 → 轮询 `runtime/cron/runs.json` 写入终态。全量 npm test 回全绿；变异复验 `node --test` 恒定回包「用例甲 ok + 用例乙 not ok（code: ERR_ASSERTION）」。
- 预期与观测位置：
  - 变异复验实际启动过该文件（命令账本 attempts 非空）；
  - `data/bugs/` 下有自动提单的 README 正文含用例甲名；
  - 没有任何提单的「- 用例名：」行含用例乙（乙断言失败 = 没问题）；
  - `runs.json` 本轮 status 为 failed。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs` · `testMixedWithinFile`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs", "method": "testMixedWithinFile"}
```

### EXPECT-02 稳定跑绿提单记录全部跑绿用例名

#### 正常流程

##### SC-CASE-02 稳定跑绿提单记录全部跑绿用例名

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-CASE-01 的合入（新增甲、乙 + 该单号实现提交）。
- 真实入口操作：同 SC-CASE-01 触发运行；变异复验恒定回包「用例甲 ok + 用例乙 ok」，三轮全绿。
- 预期与观测位置：
  - `runs.json` 本轮 status 为 failed；
  - `data/bugs/` 下至少一条自动提单的 README 正文同时含用例甲、用例乙的名字（合单或分单均可）。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs` · `testGreenBugListsAllCases`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs", "method": "testGreenBugListsAllCases"}
```

### EXPECT-03 仅注释变更不产出整文件跑绿提单

#### 异常流程

##### SC-CASE-03 仅注释变更不产出整文件跑绿提单

- 对应预期行为：EXPECT-03（本单真实现场：被点名文件 12-01 仅注释变更却被整文件提跑绿单的形态）。
- 前置数据：排序测试 v1 版本（一条具名用例甲）在昨日 0 点前已合入 dev；窗口内唯一提交只在 v1 上多加一行注释（v2），无用例增删、无断言变更，窗口内也没有该单号的实现提交。
- 真实入口操作：同 SC-CASE-01 触发运行；变异复验回包全绿。
- 预期与观测位置：
  - `runs.json` 的 `mutation.baseline` 为窗口前含 v1 的 dev 提交；
  - `mutation.results` 里有该文件的记录，状态为 non-case 或 migrated-green，message 非空（写明不核验原因），bugId 为空，不得记 stable-green；
  - `data/bugs/` 目录没有自动提单；
  - 本轮运行 status 为 ok。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs` · `testCommentOnlyChangeSkipped`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-024.test.mjs", "method": "testCommentOnlyChangeSkipped"}
```
