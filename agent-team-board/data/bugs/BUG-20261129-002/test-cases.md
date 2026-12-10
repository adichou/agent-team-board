# 测试用例 — BUG-20261129-002 dev 删除的基准测试文件被算成本单删除，回执被拦

本单只涉及命令行回执，没有界面，因此没有界面用例。

## 用例统计

总数 3 条，全部是真实行为用例（经真实 `atb` 命令入口驱动完整逻辑），没有占位用例。

| 预期行为 | 用例 | 数量 | 结果（修复前） |
| --- | --- | --- | --- |
| EXPECT-01 dev 删除的测试文件不算本单删除，回执正常通过 | SC-01 | 1 | 红灯（回执被拦，退出码 1） |
| EXPECT-02 dev 删除与本单改动并存时只拦本单改动 | SC-02 | 1 | 红灯（拦截反馈多点名了被删文件的用例） |
| EXPECT-03 本单自己删除受保护用例时沿用既有拦截 | SC-03 | 1 | 绿灯（护栏：保证修复不放开本单自己的删除） |

- 测试文件：`scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs`；具名方法：`testReceiptPassesAfterDevDeletedFile`（SC-01）、`testReceiptBlocksOnlyOwnChange`（SC-02）、`testReceiptStillBlocksOwnDeletion`（SC-03）。
- SC-01、SC-02 是本单新行为的红灯用例，已用引用块登记；SC-03 是护栏用例，不登记。
- 运行命令：`node --test scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs`
- Lint 命令：`npx eslint scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs --max-warnings 0`（分析时结果：0 错误 0 警告）

### 测试入口与环境装配

- 文件分区：`scripts/tests/bin/`。入口是 `package.json` 的 `bin.atb`（`scripts/atb.mjs`），用例经项目既有的测试装配 `i_createMockAgent` 调用真实命令行。
- 调用的 helper 链：`tests/lib/mock-agent.mjs`（`i_createMockAgent`）→ `tests/lib/atb-git-proxy.mjs`（`i_gitFace`、`i_seedGitRepository`）→ `tests/lib/dispatch-world.mjs`（`i_seedLedgerItem`）。
- 环境：文件、子进程走 `litenvi-node` 的 `lite-fs` / `lite-child_process`，Git 走 `lite-cmd-git` 的 `t_install()`；「别的条目在 dev 删除文件」用真实 Git 命令在内存仓库完成。合回时的 `node --test` 同步面沿用项目既有装配（`t_defineUserCommand` 遮蔽 node 同步面，与 report-confirmed-cases-req-20261125-001 相同）。没有替换任何自研业务函数。
- 本单没有新增依赖，复用项目已有的 `litenvi-node`。

### 用例影响（既有用例）

核查范围：`scripts/tests` 下涉及已确认用例保护与对照版本的文件——`bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`、`bin/agent/requeue-baseline-bug-20261128-007.test.mjs`。

结论：没有受影响的既有用例，不修改。原因：

| 既有用例 | 实际文件/方法 | 对应预期 | 核查结果 | 动作 |
| --- | --- | --- | --- | --- |
| REQ-20261125-001 SC-04 上报后才改动旧用例 | report-confirmed-cases-req-20261125-001.test.mjs | EXPECT-03 | 被改的文件在 dev 上仍存在，属于本单自己的改动，修复后仍应拦截 | 保留 |
| BUG-20261128-007 SC-01~03 退回重排后的对照 | requeue-baseline-bug-20261128-007.test.mjs | — | 走的是「退回已计划后重新认领」路径，本单不改这条路径 | 保留 |

## 具体用例

### EXPECT-01 dev 上已删除的测试文件不算本单删除，回执正常通过

#### 正常流程

##### SC-01 dev 删除的测试文件不算本单删除，回执正常通过

- 对应预期：EXPECT-01 第 1~5 点。
- 前置数据：dev 上有库存（A）、退货（B）两个测试文件；条目用例文档登记 A 的用例。批量领取并认领，对照版本留存 A、B。
- 操作：别的条目在 dev 上 `git rm B` 并提交 → 本单工作区新增 `src/stock.mjs` → `atb report --run` → `atb run receipt --result reported --report-ref test-report.md`。
- 预期与观测：
  - 上报退出码 0，上报后工作区没有 B，对照版本里仍留着 B（输入前置）。
  - 回执退出码 0；反馈包含 B 的路径和「目标分支」字样，不含「已删除的用例」「检查未通过」。
  - 运行记录 `phase` 为 reported，回执账本 `result` 为 reported。
  - dev 新增了提交；`git show dev:src/stock.mjs` 是本单实现；`git show dev:B` 失败；`git show dev:A` 与认领时原文逐字一致。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs","method":"testReceiptPassesAfterDevDeletedFile"}
```

#### 异常流程

本组没有单独的异常用例：回执阶段没有取消、超时或异步竞态分支（检查是同步只读比对）。

### EXPECT-02 dev 删除与本单自己的改动并存时，只拦本单的改动

#### 正常流程

（恢复后重试成功并入 SC-02 的后半段。）

#### 异常流程

##### SC-02 dev 删除与本单改动并存时只拦本单改动

- 对应预期：EXPECT-02 第 1~3 点。
- 前置数据：同 SC-01，上报成功后在工作区把库存用例的断言从 3 改成 5。
- 操作：交回执 → 被拦 → 把库存用例恢复原文 → 用原运行编号再交回执。
- 预期与观测：
  - 第一次回执退出码非 0；反馈含 A 的路径和「核对库存」，不含「核对退货」；回执账本不存在；运行 `phase` 不是 reported；dev 上没有 `src/stock.mjs`。
  - 恢复后回执退出码 0，运行 `phase` 为 reported；dev 有 `src/stock.mjs`，没有 B，A 是原样。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs","method":"testReceiptBlocksOnlyOwnChange"}
```

### EXPECT-03 本单自己删除受保护用例时沿用既有拦截

#### 异常流程

##### SC-03 本单自己删除受保护用例时回执仍被拦下（护栏，不登记）

- 对应预期：EXPECT-03。
- 前置数据：dev 上 A、B 都在；认领后新增 `src/stock.mjs` 并上报成功。
- 操作：在工作区删除 B（dev 上仍有）→ 交回执 → 恢复 B → 再交回执。
- 预期与观测：第一次回执退出码非 0，反馈含 B 的路径和「核对退货」，无回执账本，运行不是 reported，dev 无 `src/stock.mjs` 且 B 原样；恢复后回执退出码 0，dev 有 `src/stock.mjs`、B 原样。
- 实际文件/方法：`scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs` 的 `testReceiptStillBlocksOwnDeletion`。

### 未覆盖范围

- README「待确认」中的两种情况：被删文件的用例登记在本单用例文档里；dev 删除的文件本单也有自己的改动（先触发同步冲突）。待人工确认口径后再补用例。
- 登记时提到的 8 个存量待测试条目的现场数据：SC-01 构造的对照版本残留状态与它们相同，走同一条判定路径，没有另写用例，也没有在本机真实数据上验证。
- 上报阶段的同步冲突处理属既有流程，本单未改动，未覆盖。
