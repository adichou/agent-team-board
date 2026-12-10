# 测试用例 — BUG-20261204-002 AI 分析 loop 终止标记无清除入口

阅读说明：

- README 无带编号规格，不做规格映射核对。用例按 README「期望行为」的 EXPECT-01～EXPECT-04 分组，编号与 README「验收标准」AC-01～AC-06 一一对应。
- 分析阶段只写文档用例；开发阶段（BUG-20261204-002）已把 6 条全部登记为可执行测试并跑绿（先红后绿：C01、C02、C03、C06 在修复前跑红，C04、C05 守住既有终止语义、写出即绿）。
- 用例全部是黑盒：从面板、CLI 或公开接口触发，独立核对 runtime/refine/loop.json 的内容与运行记录；不把「接口返回成功」单独当作业务正确的证据。

## 用例统计

总数：9 条（C01～C09），全部已登记可执行测试文件与方法（scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs）。其中 C01～C06 来自开发阶段；C07～C09 为 QA 阶段对照规格与头脑风暴新增（见「QA 补充用例」组）。

| 预期行为（README） | 用例编号 | 数量 |
| --- | --- | --- |
| EXPECT-01 终止后可以再点「开始」开新一轮，并清除终止标记 | C01 | 1 |
| EXPECT-02 清除终止标记后，派发与核对恢复正常 | C02、C03 | 2 |
| EXPECT-03 没有可完善候选或未点「开始」时，保持终止语义 | C04、C05 | 2 |
| EXPECT-04 在途运行回执不受影响（回归） | C06 | 1 |
| QA 补充（循环重开、busy 优先级、残留 loop.json 恢复） | C07～C09 | 3 |

用例影响：开发阶段全部为新增用例（Bug 新缺陷，此前没有本单相关用例）；QA 阶段新增 C07～C09 三条（同样只增不改）；无保留、修改或删除的既有用例。开发阶段 6 条已全部登记为可执行用例并通过（C01/C02/C03/C06 修复前红灯，C04/C05 写出即绿）。

## 具体用例

### QA 补充用例（头脑风暴，2026-12-04）

QA 阶段对 C01～C06 做路径分支头脑风暴后新增三条：反复终止-再开循环（重复操作）、再开后在途达并行上限的 busy 分支（确认不再误报终止）、loop.json 被人工删改成残留终止标记后仍可恢复（README 提到的旧手工恢复路径）。

##### C07 反复终止-再开循环每次都清除标记并恢复派发

- 对应预期行为：EXPECT-01 / EXPECT-02 补充分支（重复操作路径）。
- 前置条件：三条「已接受、未完善」条目；loop 已开轮并领取一条。
- 操作步骤：面板终止 → 面板再开 → 再领取；随后连续两次接口终止（重复终止）→ 接口再开 → 再领取。
- 预期结果：
  - 每次再开返回 200，loop.json 的 aborted 回 false、abortedAt 移除且回到 { aborted, startedAt, version } 重置形态。
  - 每次再开后 refine next 都能继续领取剩余已接受条目。
  - 重复终止不报错，aborted 保持 true。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC07RepeatedAbortRestartCycles"}
```

##### C08 再开后在途达上限时领取报 busy 而非 aborted

- 对应预期行为：EXPECT-02 补充分支（在途并行上限 3 与终止拦截的状态优先级）。
- 前置条件：四条「已接受、未完善」条目；领满 3 条在途后终止，再点「开始」清除标记。
- 操作步骤：再开后执行 refine next；refine check；任一在途回执后再领取第四条。
- 预期结果：
  - 再开后的领取返回 stop: busy（提示「在途已达 3」），不再返回 stop: aborted，不领取条目、不产生新运行记录。
  - check 为 running、nextAction 为 needs_attention，不再提示人工终止。
  - 首条在途回执后空出名额，可补领第四条。
- 备注：busy 停止按 REQ-20260922-004 是预期调度态（exit 0 明确提示而非报错），用例按 JSON 输出核对 stop 字段。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC08BusyNotAbortedAfterRestart"}
```

##### C09 人工残留的部分 loop.json 再开仍能恢复

- 对应预期行为：EXPECT-01 补充分支（README 提到的旧手工恢复路径：人工删改 runtime/refine/loop.json）。
- 前置条件：两条「已接受、未完善」条目；loop 已终止；loop.json 被人工改写为只含 { version: 1, aborted: true } 的残留形态（无 abortedAt）。
- 操作步骤：残留形态下点「开始」（POST /api/refine/create），随后 refine next、刷新面板。
- 预期结果：
  - 再开返回 200，loop.json 回到 { aborted: false, startedAt, version } 重置形态、不补写 abortedAt。
  - refine next 能正常领取；面板不再显示「已终止」；未领取条目状态不被改动。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC09PartialLoopFileRecoversOnRestart"}
```

### EXPECT-01 终止后可以再点「开始」开新一轮，并清除终止标记

#### 正常流程

##### C01 终止后点「开始」开出新一轮并清除终止标记

- 对应预期行为：EXPECT-01（README 验收标准 AC-01）。
- 前置条件：看板已初始化；存在至少 1 条「已接受、未完善」的条目（可完善候选非空）；AI 分析 loop 已被终止——先点一次「终止本轮」（或 POST /api/refine/abort）构造，读 runtime/refine/loop.json 确认 aborted 为 true。
- 操作步骤：
  1. 打开任务面板「AI 分析 loop」分区，确认状态显示「已终止」。
  2. 点「开始 AI 分析 loop」，记录 POST /api/refine/create 的返回。
  3. 读 runtime/refine/loop.json 的内容，再看面板状态。
- 预期结果：
  - 接口返回 200，ok 为 true，并带调度提示词（与未终止时开始一轮的返回一致）。
  - loop.json 的 aborted 变回 false，abortedAt 被移除；文件其余内容不被破坏。
  - 面板不再显示「已终止」。
  - 已接受条目的状态不被这次操作改动。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC01RestartClearsAbortFlag"}
```

### EXPECT-02 清除终止标记后，派发与核对恢复正常

#### 正常流程

##### C02 清除标记后 atb refine next 能正常领取

- 对应预期行为：EXPECT-02（README 验收标准 AC-02）。
- 前置条件：C01 已执行（终止标记已清除）；仍有未领取的「已接受、未完善」条目；在途分析运行未达并行上限。
- 操作步骤：
  1. 以子代理身份执行 atb refine next --json（或把 C01 返回的调度提示词交给子代理执行）。
  2. 读返回与运行记录目录。
- 预期结果：
  - 不再返回 stop: aborted，不出现「任务已终止：不再派发后续项」。
  - 返回一条待分析条目的编号与工作区信息，并产生对应的运行记录；被领条目按既有口径进入运行中状态。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC02NextClaimsAfterRestart"}
```

##### C03 清除标记后 atb refine check 回到 idle 或 running

- 对应预期行为：EXPECT-02（README 验收标准 AC-03）。
- 前置条件：C01 已执行；在「无在途运行」与「有在途运行」两个时机各核对一次（可在 C02 领取前后分别执行）。
- 操作步骤：执行 atb refine check（或 GET /api/refine/current），读 status 与 nextAction。
- 预期结果：
  - status 为 running（有在途）或 idle（无在途），不再是 aborted。
  - 有剩余候选且未达并行上限时 nextAction 为 continue，不再出现「任务已人工终止」提示。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC03CheckRecoversAfterRestart"}
```

### EXPECT-03 没有可完善候选或未点「开始」时，保持终止语义

#### 异常流程

##### C04 没有可完善候选时点「开始」报错，终止标记保留

- 对应预期行为：EXPECT-03（README 验收标准 AC-04）。
- 设计决定（写明）：终止标记只在真正开出新一轮（候选非空、接口成功返回）时清除。无候选报错说明没有开出新一轮，此时保留终止标记，不因一次无效点击悄悄解除人工终止——与开发侧 /api/batch/create「先拦截、后重置」的顺序一致。
- 前置条件：AI 分析 loop 已被终止（loop.json 的 aborted 为 true）；所有已接受条目均已完善（可完善候选为空，可用 GET /api/refine/candidates 确认）。
- 操作步骤：
  1. 面板点「开始 AI 分析 loop」。
  2. 查看接口返回与 loop.json、面板状态。
- 预期结果：
  - 返回错误提示「当前没有可完善候选：已接受条目均已完善（或尚无已接受条目）」，不带调度提示词。
  - loop.json 的 aborted 保持 true；面板仍显示「已终止」。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC04NoCandidatesKeepsAbortFlag"}
```

##### C05 未点「开始」前，后台领取仍被终止拦截

- 对应预期行为：EXPECT-03（README 验收标准 AC-05）。
- 设计决定（写明）：清除点放在人工开新一轮的接口，不放在子代理领取动作里。若放在 refine next 清除，终止后遗留的后台子代理会在下一轮 check / next 时自行清标记并继续派发，「终止后不再派发、等人工确认」就失效了。
- 前置条件：AI 分析 loop 已被终止；存在可完善候选；未点「开始」。
- 操作步骤：
  1. 以子代理身份执行 atb refine next --json。
  2. 执行 atb refine check，读 loop.json。
- 预期结果：
  - next 返回 stop: aborted（「任务已终止：不再派发后续项」），不领取任何条目、不产生新运行记录。
  - check 的 status 为 aborted、nextAction 为 stop；loop.json 的 aborted 仍为 true。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC05NextStillBlockedBeforeRestart"}
```

### EXPECT-04 在途运行回执不受影响（回归）

#### 正常流程

##### C06 终止与再开都不影响在途运行交回执

- 对应预期行为：EXPECT-04（README 验收标准 AC-06）。
- 前置条件：AI 分析 loop 运行中，且有一个在途分析子代理（运行记录未收尾）。
- 操作步骤：
  1. 点「终止本轮」。
  2. 让在途子代理按其本来的回执口径交回执（如 atb refine done），不做任何人工干预。
  3. 点「开始 AI 分析 loop」开新一轮，再读原运行的运行记录与对应条目状态。
- 预期结果：
  - 第 2 步回执照常成功（回执路径不看终止标记），条目按回执口径正常流转，与未终止时的回执行为一致。
  - 第 3 步开新一轮后，原运行的记录（阶段、回执内容、时间）不被改写或清除；新一轮领取按既有候选口径只领「已接受、未完善」条目，不重跑已完善条目（除非走既有的重新接受口径）。
  - 全程除终止与开始两次点击外，不需要人工改 runtime/refine/loop.json。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-loop-reset-bug-20261204-002.test.mjs","method":"testC06InflightReceiptUnaffected"}
```
