# 测试用例 — BUG-20261207-001 同步 dev 带入的测试改动被「已确认用例保护」算成本单修改

本单只涉及命令行检查的判定与提示文字，没有界面，因此没有界面用例。

## 用例统计

总数 5 条，全部是真实行为用例（经真实 `atb` 命令入口驱动完整检查逻辑），没有占位用例。4 条红灯用例（本单新行为，修复前失败）已用引用块登记，1 条护栏用例（既有行为不得回归，修复前后都应通过）不登记。

| 预期行为 | 用例 | 数量 | 结果（修复前） |
| --- | --- | --- | --- |
| EXPECT-01 同步 dev 带入的测试文件改动不算本单修改，上报与回执正常通过 | SC-01、SC-02 | 2 | 红灯（SC-01 上报被拦退出码 1；SC-02 回执被拦运行不记 reported） |
| EXPECT-02 dev 改动与本单自己的改动并存时，照旧拦下且只算本单的改动 | SC-03 | 1 | 红灯（拦截反馈把 dev 带入的用例也列为本单修改；恢复后上报仍被拦） |
| EXPECT-03 本单删掉既有用例、dev 上该用例仍在时照旧拦下 | SC-04 | 1 | 绿灯（护栏：保证修复不放开本单自己的删除） |
| EXPECT-04 目标分支内容读不到时照旧拦下，并在提示里写明原因 | SC-05 | 1 | 红灯（照旧拦下，但提示不写明目标分支无法对照的原因） |

- 测试文件：`scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs`；具名方法：`testReportPassesWhenOnlyDevSyncedChange`（SC-01）、`testReceiptPassesWhenReportSyncedDevChange`（SC-02）、`testBlocksOnlyOwnChangeBeyondDevSync`（SC-03）、`testStillBlocksOwnDeletionWhileDevHasCase`（SC-04）、`testBlocksWithReasonWhenTargetVersionUnreadable`（SC-05）。
- SC-01、SC-02、SC-03、SC-05 是本单新行为的红灯用例，已用引用块登记；SC-04 是护栏用例，不登记。
- 运行命令：`node --test scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs`
- Lint 命令：`npx eslint scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs --max-warnings 0`

### 测试入口与环境装配

- 文件分区：`scripts/tests/bin/`。入口是 `package.json` 的 `bin.atb`（`scripts/atb.mjs`），用例经项目既有的测试装配 `i_createMockAgent` 调用真实命令行（`atb claim` / `atb report` / `atb loop next` / `atb run receipt`）。
- 调用的 helper 链：`tests/lib/mock-agent.mjs`（`i_createMockAgent`）→ `tests/lib/atb-git-proxy.mjs`（`i_gitFace`、`i_seedGitRepository`）→ `tests/lib/dispatch-world.mjs`（`i_seedLedgerItem`）。
- 环境：文件、子进程走 `litenvi-node` 的 `lite-fs` / `lite-child_process`，Git 走 `lite-cmd-git` 的 `t_install()`；「别的条目在 dev 修改用例」用真实 Git 命令在内存仓库的 dev 上提交，「工作区同步 dev」用真实 `git merge` 在条目工作区里完成，「目标分支被改名」用真实 `git branch -m` 完成。上报后的合回验证沿用项目既有装配（`t_defineUserCommand` 遮蔽 node 同步面，与 baseline-presync-bug-20261201-006 相同）。没有替换任何自研业务函数。
- 本单没有新增依赖，复用项目已有的 `litenvi-node`。

### 用例影响（既有用例）

核查范围：`scripts/tests` 下调用已确认用例保护的文件——`bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`、`bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs`、`bin/agent/deleted-case-file-bug-20261129-003.test.mjs`、`bin/agent/requeue-baseline-bug-20261128-007.test.mjs`、`bin/agent/baseline-presync-bug-20261201-006.test.mjs`。

结论：没有受影响的既有用例，不修改。原因：这些用例的场景里，工作区与基线的差异全部来自本单自己的改动（dev 未改该文件，或基线已随重新认领刷新），修复后「工作区相对 dev 仍有差异」的判定照旧拦截；「随目标分支删除」豁免与重排刷新路径本单不改。

| 既有用例 | 实际文件/方法 | 对应预期 | 核查结果 | 动作 |
| --- | --- | --- | --- | --- |
| REQ-20261125-001 各例（上报/回执拦本单改动） | report-confirmed-cases-req-20261125-001.test.mjs | EXPECT-02、EXPECT-03 | 被改文件在 dev 上与认领时一致，本单改动相对 dev 仍是差异，修复后照旧拦截 | 保留 |
| BUG-20261129-002 SC-01~03（dev 删除豁免） | receipt-dev-deleted-baseline-bug-20261129-002.test.mjs | EXPECT-03（豁免保持不变） | 走「文件随目标分支删除」既有豁免路径，本单不改这条路径 | 保留 |
| BUG-20261129-003（登记用例所在文件被 dev 删除的收口用例） | deleted-case-file-bug-20261129-003.test.mjs | — | 场景是收口合回的黑盒验证，与内容对照判定无交集 | 保留 |
| BUG-20261128-007（退回重排后的对照） | requeue-baseline-bug-20261128-007.test.mjs | — | 走「退回已计划后重新认领」刷新路径，本单不改 | 保留 |
| BUG-20261201-006 SC-01~03（认领前已同步 dev 时基线刷新） | baseline-presync-bug-20261201-006.test.mjs | EXPECT-01、EXPECT-02 | 刷新后的基线已含 dev 版本，dev 带入部分与基线逐字一致走「无差异」短路；本单改动部分照旧拦截，判定结果不变 | 保留 |

## 具体用例

### EXPECT-01 同步 dev 带入的测试文件改动不算本单修改，上报与回执正常通过

#### 正常流程

##### SC-01 工作区同步 dev 后上报正常通过（手动同步路径）

- 对应预期：EXPECT-01 第 1~5 点（复现步骤第 3 步的 `git merge dev` 路径）。
- 前置数据：dev 上有库存（A）、退货（B）两个测试文件；条目用例文档登记 A 的用例。认领后系统留存 A、B 基线。
- 操作：别的条目在 dev 上修改 B 里的退货用例并提交 → 本单工作区 `git merge dev`（工作区 B 即 dev 最新版本）→ `atb report <ID> --summary`。
- 预期与观测：
  - 上报退出码 0（修复前被拦，红灯点）；反馈不含「用例保护检查未通过」、不点名「核对退货」。
  - 条目状态记待测试（`agentCompletedAt` 有值）。
  - dev 上 B 保持别的条目合入的版本，A 保持认领时原样。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs","method":"testReportPassesWhenOnlyDevSyncedChange"}
```

##### SC-02 上报同步 dev 后回执正常通过（批量同步路径）

- 对应预期：EXPECT-01 第 1~5 点（复现步骤第 3 步「让系统在上报时自动同步 dev」路径，与 BUG-20261129-002 同构，差异类型从删除换成修改）。
- 前置数据：同 SC-01；批量领取并认领。
- 操作：别的条目在 dev 上修改 B 里的退货用例并提交 → 本单工作区只新增业务实现 `src/stock.mjs` → `atb report <ID> --summary --run <RUN>`（检查先于同步，通过；上报把 dev 同步进工作区）→ `atb run receipt <RUN> --result reported --report-ref test-report.md`。
- 预期与观测：
  - 上报退出码 0；上报后工作区 B 已是 dev 版本（输入前置）。
  - 回执退出码 0（修复前被拦，红灯点），反馈不含「检查未通过」、不点名「核对退货」；运行记录 `phase` 为 reported。
  - dev 合入本单业务实现；B 保持 dev 版本；A 保持原样。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs","method":"testReceiptPassesWhenReportSyncedDevChange"}
```

#### 异常流程

本组没有单独的异常用例：检查是同步只读比对，上报/回执阶段没有取消、超时或异步竞态分支；「目标分支内容读不到」的异常归 EXPECT-04。

### EXPECT-02 dev 改动与本单自己的改动并存时，照旧拦下且只算本单的改动

#### 正常流程

（恢复本单改动后重试成功并入 SC-03 的后半段。）

#### 异常流程

##### SC-03 dev 改动与本单改动并存时只拦本单改动，恢复后可上报

- 对应预期：EXPECT-02 第 1~4 点。
- 前置数据：同 SC-01；本单在合并 dev 之后又把工作区里 A 的库存用例断言改掉（未提交）。
- 操作：`atb report <ID> --summary` → 被拦 → 把 A 恢复认领时原文 → 再次上报。
- 预期与观测：
  - 上报退出码非 0，反馈含 A 的路径和「核对库存」（本单改动），不含 B 的路径和「核对退货」（dev 带入，修复前误列，红灯点），保留「恢复重报 / 交回分析」两条处理路径；条目状态不变。
  - 恢复后再次上报退出码 0（修复前仍被 B 拦住，红灯点）。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs","method":"testBlocksOnlyOwnChangeBeyondDevSync"}
```

### EXPECT-03 本单删掉既有用例、dev 上该用例仍在时照旧拦下（不得改变的行为）

#### 异常流程

##### SC-04 本单自己删除受保护用例时上报仍被拦下（护栏，不登记）

- 对应预期：EXPECT-03。
- 前置数据：同 SC-01（dev 未改任何文件）；本单认领后在工作区删除 B 文件。
- 操作：`atb report <ID> --summary` → 被拦 → 恢复 B 认领时原文 → 再次上报。
- 预期与观测：第一次上报退出码非 0，反馈含 B 的路径和「核对退货」，条目状态不变；恢复后上报退出码 0。修复前后都应通过（护栏）。
- 实际文件/方法：`scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs` 的 `testStillBlocksOwnDeletionWhileDevHasCase`。

### EXPECT-04 目标分支内容读不到时照旧拦下，并在提示里写明原因

#### 异常流程

##### SC-05 目标分支引用失效时照旧拦下且提示写明原因

- 对应预期：EXPECT-04 第 1~2 点。
- 前置数据：同 SC-01；认领后用真实 `git update-ref -d refs/heads/dev` 删除目标分支引用（等价于分支被删除或改名归档，登记里的目标分支名 `dev` 悬空，读不到任何文件内容）；本单在工作区把 A 的库存用例断言改掉（与基线产生真实差异）。
- 操作：`atb report <ID> --summary`。
- 预期与观测：
  - 上报退出码非 0（不猜测、不放行），反馈含 A 的路径和「核对库存」，条目状态不变。
  - 反馈写明无法读取目标分支内容的原因（修复前只给通用「被修改或删除」清单、不提目标分支，红灯点）。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs","method":"testBlocksWithReasonWhenTargetVersionUnreadable"}
```

### 未覆盖范围

- EXPECT-02 中「本单把改动提交到工作分支」（非未提交改动）的并存形态：BUG-20261201-006 SC-03 已覆盖同形拦截（基线刷新路径），本单未重复构造。
- 上报时的同步冲突（dev 改动与本单未提交改动冲突，由开发者先解决）：既有流程，本单不改变，未覆盖。
- 存量条目 BUG-20261203-004 的真实现场数据：SC-01/SC-02 构造的「工作区与 dev 一致、基线为认领时版本」状态与其相同，走同一条判定路径，没有在本机真实看板数据上验证。
