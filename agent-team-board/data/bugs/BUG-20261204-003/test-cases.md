# BUG-20261204-003 测试用例 — 分析 loop 终止后无法开新一轮：终止标记无清除路径

> 说明：本条 README 无带编号规格（无 SPEC-xx 清单），不做规格映射核对；用例按 README「期望行为」的 EXPECT-01～EXPECT-04 分组，逐条可核验口径见 README「验收标准」。
> 分析阶段只写文档用例（黑盒设计与观测口径）；开发阶段（BUG-20261204-003）已把 9 条全部登记为可执行测试并跑绿。修复沿用 BUG-20261204-002 已合入实现（同根因同修复，本单不重复改码），9 条写出即绿属预期形态，不做红灯宣称。

## 用例统计

- 总数：14 条，全部已登记为可执行测试（文件 `scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs`）。
- 分组与数量：
  | 预期行为 | 用例 | 数量 |
  | --- | --- | --- |
  | EXPECT-01 终止后能再开新一轮并恢复领取 | SC-01、SC-02、SC-03、SC-10、SC-11、SC-12、SC-13 | 7 |
  | EXPECT-02 无候选时「开始」的报错与标记处理 | SC-04、SC-05 | 2 |
  | EXPECT-03 清除后 refine check 回 idle/running | SC-06、SC-07 | 2 |
  | EXPECT-04 终止不影响在途回执（回归） | SC-08、SC-09、SC-14 | 3 |
- 文件/方法：`scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs`（各用例的回调方法见各条说明后的 code-ref-js 引用块）。
- QA 头脑风暴补充（2026-12-04）：SC-10～SC-14 为 QA 轮新增——重复开始幂等与 abortedAt 移除、重复终止幂等、loop.json 损坏不误判终止、从未建轮空状态开始、终止后失败口径回执；原 9 条未改动。
- 用例影响：全部为新增（对应本单新行为「终止标记清除路径」）；不修改、不淘汰其他条目用例。SC-08、SC-09 为回归口径，守住「终止与在途回执互不影响」的既有行为不被新清除逻辑破坏。
- 执行状态：已执行（2026-12-04，`node --test scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs`，9 条全部通过）；每条断言均真实执行，未以改用例、放宽断言换取通过。
- QA 轮执行状态（2026-12-04）：新增 SC-10～SC-14 后全量 14 条通过（同命令）；SC-12 首跑红灯为 QA 前置写错（首次「开始」无终止历史时 reset 不落盘 loop.json），修正前置后通过，非实现缺陷。

## 具体用例

### EXPECT-01 终止后能再开新一轮并恢复领取

##### SC-10 终止后重复点「开始」幂等且 abortedAt 被移除

- 对应预期：EXPECT-01（重复操作幂等分支）。
- 前置：同 SC-01（至少 1 条候选，开轮后终止）。
- 操作：终止后连续两次 `POST /api/refine/create`（重复点「开始」），随后 `atb refine next --json`。
- 预期：首次开始后 `aborted` 为 false、`abortedAt` 键被移除、`startedAt` 为字符串（缺省形态落盘，独立观测读文件）；重复开始仍 200、不复发终止态；新会话照常领取。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC10RepeatedCreateIdempotentRemovesAbortedAt"}
```

##### SC-11 连续两次终止（重复「终止本轮」）幂等且之后开始仍可恢复

- 对应预期：EXPECT-01（重复终止分支）。
- 操作：开轮后连续两次 `POST /api/refine/abort` → 基线确认 `refine next` 被拒 → `POST /api/refine/create` → 新会话 `refine next`。
- 预期：两次终止均 200、`aborted` 保持 true；领取仍被拒；开始后标记清除、新会话正常领取，不因重复终止历史变化。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC11DoubleAbortStaysBlockedThenRecovers"}
```

##### SC-12 loop.json 内容损坏（非法 JSON）时不误判终止且恢复路径仍可用

- 对应预期：EXPECT-01（外部文件损坏分支，经可控注入触达，不靠真实故障）。
- 前置：开轮建轮；随后把 `runtime/refine/loop.json` 注入为非法 JSON（实现事实：首次「开始」无终止历史时 reset 走 changed:false 分支不落盘，注入对「已落盘被损坏」与「从未落盘但文件损坏」均适用）。
- 操作：损坏状态下 `atb refine next --json` 与 `atb refine check --json` → `POST /api/refine/abort` → `POST /api/refine/create` → 新会话 `refine next`。
- 预期：损坏状态读取走缺省形态——领取照常（不返回 stop: aborted）、check 不显示 aborted；终止后开始仍清除标记并恢复领取到下一条候选。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC12CorruptedLoopJsonNotTreatedAsAborted"}
```

##### SC-13 从未建轮（loop.json 不存在）时点「开始」不落入终止态且领取照常

- 对应预期：EXPECT-01（空状态分支）。
- 前置：只打开任务面板、从未点「开始」（`runtime/refine/loop.json` 不存在）。
- 操作：`POST /api/refine/create` → `atb refine next --json` → 终止 → 再开始 → 再领取。
- 预期：create 返回 200；loop.json 若存在则 `aborted` 不得为 true（缺文件不得被当终止）；领取正常；之后的终止 → 开始循环仍恢复。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC13CreateWithoutLoopFileStartsFresh"}
```

#### 正常流程

##### SC-01 面板「终止本轮」后再点「开始」：标记清除且 refine next 恢复领取

- 对应预期：EXPECT-01；验收标准 1、2。
- 前置：项目存在至少 1 条已接受且未完善条目；AI 分析 loop 已建轮（`runtime/refine/loop.json` 存在）。
- 操作：
  1. `POST /api/refine/abort`（面板「终止本轮」，二次确认后调用）。
  2. 执行 `atb refine next --json`，确认返回 `stop: aborted`（复现缺陷基线）。
  3. `POST /api/refine/create`（面板「开始」）。
  4. 新开调度会话再次执行 `atb refine next --json`。
- 预期：步骤 3 返回 200 且带提示词；`runtime/refine/loop.json` 的 `aborted` 变为 `false`（独立观测：读该文件内容，不靠接口返回互相印证）；步骤 4 不再返回 `stop: aborted`，正常领取到一条候选并创建分析运行。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC01RestartClearsFlagAndResumesClaim"}
```

##### SC-02 命令行终止（atb refine abort）后同样可恢复

- 对应预期：EXPECT-01；验收标准 1、2（命令行入口对称）。
- 前置：同 SC-01。
- 操作：终止改走 `atb refine abort`，其余步骤与 SC-01 相同（先确认 `refine next` 返回 `stop: aborted`，再 `POST /api/refine/create`，再 `refine next`）。
- 预期：同 SC-01——面板与 CLI 两种终止入口之后，「开始」都能清除标记并恢复领取。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC02CliAbortRecoversToo"}
```

##### SC-03 连续两轮「终止 → 开始」均可恢复

- 对应预期：EXPECT-01（重复操作幂等，验收标准 1、2 的多次口径）。
- 前置：队列仍有候选（每轮领取消耗一条，至少 2 条）。
- 操作：连续执行两轮「终止（任一入口）→ `POST /api/refine/create` → `atb refine next`」。
- 预期：每一轮「开始」后都能正常领取，不因上一轮的终止历史卡死；两轮结束后 `loop.json` 的 `aborted` 均为 `false`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC03RepeatedRoundsRecover"}
```

#### 异常流程

EXPECT-01 的异常分支（无候选时「开始」）归入 EXPECT-02 组，见 SC-04。

### EXPECT-02 无候选时「开始」的报错与标记处理

#### 正常流程

##### SC-04 无可完善候选时点「开始」：报「当前没有可完善候选」，终止标记不被改写

- 对应预期：EXPECT-02；验收标准 3。
- 前置：所有已接受条目均已完善（`refine candidates` 为空）；先终止一轮（`loop.json` 的 `aborted` 为 `true`）。
- 操作：`POST /api/refine/create`，随后执行 `atb refine next --json`。
- 预期：create 返回现有错误「当前没有可完善候选：已接受条目均已完善（或尚无已接受条目）」；`runtime/refine/loop.json` 的 `aborted` 保持 `true` 不被清除（独立观测：读文件）；`refine next` 仍返回 `stop: aborted`。清除只发生在候选非空的显式「开始」上，避免无候选请求把终止态洗掉。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC04NoCandidatesKeepsAbortFlag"}
```

##### SC-05 无候选报错后再来候选、点「开始」：恢复正常领取

- 对应预期：EXPECT-02；验收标准 3 的恢复段。
- 前置：SC-04 结束状态（`aborted` 为 `true`、候选为空）；人工在看板接受一条新条目使其进入「已接受且未完善」队列。
- 操作：`POST /api/refine/create` → `atb refine next --json`。
- 预期：create 返回 200；标记清除（`aborted` 为 `false`）；`refine next` 正常领取到新接受的条目。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC05AcceptThenRestartRecovers"}
```

#### 异常流程

本组场景本身即异常流程（空队列 + 终止态的组合），不再细分。

### EXPECT-03 清除后 refine check 回 idle/running

#### 正常流程

##### SC-06 清除后无在途：check 回 idle、nextAction 不再是终止 stop

- 对应预期：EXPECT-03；验收标准 4。
- 前置：终止后所有在途运行已收尾（此时 `atb refine check` 显示 status `aborted`）；队列仍有候选。
- 操作：`POST /api/refine/create`（清除标记）→ 执行 `atb refine check`（或 `--json`）。
- 预期：status 为 `idle`，不再显示 `aborted`；nextAction 恢复可派发口径（候选未领完时为 `continue`）；终止文案「任务已人工终止…」不再出现。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC06CheckIdleAfterClear"}
```

##### SC-07 清除后重新领取产生在途：check 回 running

- 对应预期：EXPECT-03；验收标准 4。
- 前置：同 SC-06 清除后的状态。
- 操作：`atb refine next` 领取一条候选 → 执行 `atb refine check`。
- 预期：status 为 `running`，currents 列表包含新领取的运行（runId 与 `refine next` 返回一致，独立观测： currents 内容与 `runs/` 目录新建运行记录互相印证）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC07CheckRunningAfterClaim"}
```

#### 异常流程

不适用（本组验证的是状态口径恢复本身）。

### EXPECT-04 终止不影响在途回执（回归）

##### SC-14 终止后在途运行走失败口径回执（atb refine fail）落账且之后开始仍恢复

- 对应预期：EXPECT-04（失败口径分支）+ EXPECT-01（恢复闭环）。
- 前置：开轮 → 领取首条形成在途 → 终止（SC-08 只覆盖成功回执 done，本条补失败口径 fail）。
- 操作：`atb refine fail <RUN-ID> --reason …` → `atb refine check --json` → 基线确认领取仍被拒 → `POST /api/refine/create` → 新会话 `refine next`。
- 预期：失败回执照常落账（运行记录 phase 为 failed、counts.failed 为 1），不被终止标记拒绝；`aborted` 保持 true、领取仍被拒；开始后标记清除、新会话领取到第二条候选。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC14FailedReceiptAfterAbortThenRecover"}
```

#### 正常流程

##### SC-08 终止后，在途分析运行照常交回执并落账

- 对应预期：EXPECT-04；验收标准 5。
- 前置：AI 分析 loop 运行中，存在一条在途分析运行（已领取、未收尾）。
- 操作：`POST /api/refine/abort` → 沿现行回执流程为该在途运行交回执（如 `atb refine done <RUN-ID> --summary …` 或对应失败口径 `atb refine fail`）。
- 预期：回执正常完成并落账（`runtime/refine/runs/<RUN-ID>/` 运行记录收尾、计数相应更新），不被终止标记拒绝；`loop.json` 的 `aborted` 保持 `true` 直到人工点「开始」。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC08InflightReceiptAfterAbort"}
```

##### SC-09 清除终止标记不改写任何在途运行

- 对应预期：EXPECT-04；验收标准 5（对称 REQ-20261201-012 SC-14 的「在途未收尾时可再开一轮」）。
- 前置：终止后仍有一条在途运行未收尾；队列尚有候选（保证「开始」能成功清除标记）。
- 操作：记录该在途运行当前内容 → `POST /api/refine/create` → 再读该运行记录并执行 `atb refine check`。
- 预期：在途运行的 phase、owner、createdAt 等字段未被「开始」改写（前后快照一致）；check 的 currents 仍包含该运行；该运行随后照常交回执。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-recovery-bug-20261204-003.test.mjs","method":"testC09CreateKeepsInflightRunIntact"}
```

#### 异常流程

终止本身对在途的影响已由 SC-08 覆盖；「开始」对在途只读不改已由 SC-09 覆盖。
