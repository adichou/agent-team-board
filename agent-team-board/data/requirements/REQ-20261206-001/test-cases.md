# 测试用例 — REQ-20261206-001 看板任务面板：在途开发运行支持人工强制收尾并释放实施锁

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总用例数**：本单新登记红灯用例 **7 例**（SC-01～SC-07），全部是真实行为用例，没有占位用例；给开发实现前预期红灯、实现后应转绿。
- **分组**（按规格维度，跨组用例只计一次）：
  - SPEC-01 在途运行上提供人工强制收尾入口 → SC-01、SC-05、SC-07，3 例（确认框内容、取消与空原因、失败重试、英文界面）。
  - SPEC-02 收尾效果与命令行一致 → SC-02、SC-03、SC-04，3 例（未认领、已认领、已上报未交回执）；SC-05 关联本规格（失败现场不变），主分组计在 SPEC-01。
  - SPEC-03 收尾留痕 → SC-04，1 例。
  - SPEC-04 核对提示给出处理入口 → SC-06，1 例。
- **测试文件与方法**：全部在 `scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs`，七个具名测试回调（见各规格条目内的 code-ref-js 引用）。
- **测试入口与装配（ui/ 分区）**：文件在 `scripts/tests/ui/`；入口链 `i_openDevelop`（`scripts/tests/lib/batch-util.mjs` → `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard`：spawn `scripts/atb.mjs serve` + lite-browser 真实浏览器）→ 导航业务首页 `/?project=…` → 带 `view=runs&batchMode=develop` 重进任务页的 AI 开发分区。种子数据 `i_boardData` + `i_item`（两条已计划条目）。在途运行不手写：由 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）经真实 CLI `atb loop next` / `atb claim` / `atb report` 产生。断言读取真实命令行输出（`atb loop check` / `atb loop next --json`）与内存卷上的账本文件（运行记录、条目状态、工作区记录、锁文件）。
- **环境边界说明**：文件系统、子进程走 litenvi 门面（由 `i_openBoard` 统一装配）；SC-05 用 `environment.http.injectFault` 在传输层替换一次强制收尾请求的回包（500），属于故障注入，不替换任何业务步骤。不检查源码字符串、不 Mock 自研业务函数。
- **既有用例影响**：没有需要修订的既有用例。核查范围与结论见下一节。
- **实际运行命令**：`node --test scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs`（在分析工作区 `/Users/adichou/Documents/src/agent-team-worktrees/REQ-20261206-001` 执行）。
- **预期红灯与实际结果**：7 例全部红灯（`ERR_ASSERTION`，2026-12-06 实跑，`# pass 0 / # fail 7`）：
  - SC-01 / SC-02 / SC-03 / SC-04 / SC-05 / SC-07：`有在途运行时任务面板应提供「强制收尾」按钮`——expected `1`，actual `0`（面板已轮询读到在途运行，按钮缺失）。
  - SC-06：`提示应带释放预留的命令写法：当前执行未收尾（run-20261206-001 REQ-20261001-001 owner w1），执行状态待核对`——现状提示没有命令写法。
  - 说明：入口存在性用 `locator.count()` 即时判定先行判红；实现只做一半（有按钮但收尾、留痕、英文没做）时，后续断言仍会红。
- **lint**：`npx eslint scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs --max-warnings 0` 0 错误 0 警告（2026-12-06 实跑）。
- **未覆盖范围**（已写进 README 异常流程，但本单没有立可执行用例，原因如下）：
  - 原因超过 200 字被拒：前端字数限制的纯输入校验，未单独立例。
  - 确认前运行已被收尾（服务端拒绝重复收尾）：需要精确控制「确认框打开后、点确认前」的时序，本单未立闸门用例。
  - 实施锁属于别的认领时不被误删：现实里实施互斥使这种现场难以出现，未立例。
  - 成功后页面提示「已收尾 …，实施锁已释放」与按钮退场：SC-02 只断言到账本与命令行结果，页面提示文案未断言。

## 用例影响（既有用例修订与淘汰清单）

没有受影响的既有用例，本轮不修订、不淘汰任何用例。核查过程：

| 核查对象 | 文件 / 方法 | 结论 | 依据 |
| --- | --- | --- | --- |
| 面板「终止本轮」二次确认 | `scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` 的 SC-13、SC-14、SC-15 | 不受影响 | 它们按按钮名「终止本轮」定位并只读终止相关文案；新增的「强制收尾」是另一个按钮，不改变终止行为。SC-13 断言确认框里不出现「释放项目占用」——那是终止的确认框，不是强制收尾的 |
| 调度核对提示文字 | `scripts/tests/ui/batch/batch-autocommit.test.mjs`、`scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` | 不受影响 | 两处用正则 `/当前执行未收尾/` 断言；SPEC-04 要求保留原提示文字、只在后面追加命令写法，前缀不变 |
| 核对响应大小上限（2048 字节） | `i_checkLoop` 的字节数校验 | 需开发留意，不涉及用例 | 追加两条命令后仍远小于 2 KiB |
| 命令行失败回执（`run receipt --result failed`）的既有行为 | `scripts/lib/batch.mjs` 的 `i_finishRun` 及其既有用例 | 不受影响 | 强制收尾在失败回执之后补做「条目回已计划 + 删除实施锁」，不改命令行回执本身的行为 |

## 具体用例

### SPEC-01 在途运行上提供人工强制收尾入口

预期原文：在途运行上提供人工强制收尾入口：任务面板「AI 开发」分区里，有在途开发运行（已预留或已认领、尚未交回执）时，在「终止本轮」旁显示「强制收尾」按钮；点击弹出二次确认，写明条目编号、运行编号、当前占用者和收尾后果；原因必填且不超过 200 字；点「取消」或原因为空时不发请求、不改任何数据；请求失败时保留确认框并显示具体原因，可直接重试；中英文界面同步。

#### 正常流程

##### SC-01 强制收尾需二次确认且取消或空原因不产生改动

- **对应规格**：SPEC-01（入口、确认框内容、取消与空原因）。
- **前置数据**：甲、乙两条已计划条目；模拟 Agent 经 `atb loop next --by w1` 预留甲（未认领），面板轮询读到这条在途运行。
- **真实入口操作**：任务页 AI 开发分区点「强制收尾」→ 读确认框文字 → 点「取消」→ 再点开 → 原因留空读确认按钮状态 → 填写原因后再读。
- **预期**：按钮恰有 1 个；确认框含条目编号、运行编号、占用者 `w1`、「释放实施锁」「回到已计划」；取消后确认框关闭、没有 `/api/batch/run/force-closeout` 请求、运行记录逐字不变、实施锁文件仍在；原因为空时「确认强制收尾」不可点，填写后可点，且仅填写不点确认不发请求。
- **观测位置**：页面确认框文字与按钮状态；`f.requests` 请求账本；`runtime/dispatch/runs/<runId>/run.json`；`runtime/.locks/impl.lock`。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testForceCloseoutNeedsConfirmAndCancelKeepsRun"}
```

##### SC-07 英文界面下强制收尾入口与确认框显示英文

- **对应规格**：SPEC-01（中英文同步）。
- **前置数据**：同 SC-01（甲已预留）。
- **真实入口操作**：点「中/EN」切英文 → 按「Force close out」找入口按钮并点击 → 读确认框。
- **预期**：`html lang=en`；入口按钮名「Force close out」；确认框标题「Force close out this run?」、含条目与运行编号、原因标签含 `Reason`，有「Cancel」与「Force close out」两个按钮。
- **观测位置**：页面 `html` 的 `lang`、按钮可访问名称、确认框文字。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testEnglishLocaleTranslatesForceCloseout"}
```

#### 异常流程

##### SC-05 强制收尾失败时保留确认框且可重试

- **对应规格**：SPEC-01（失败反馈与重试）；关联 SPEC-02（失败现场不变、重试成功后的收尾效果）。
- **前置数据**：甲、乙两条已计划条目；甲已预留未认领；为 `POST /api/batch/run/force-closeout` 注入一次 500 回包（错误文字「强制收尾失败（注入）」）。
- **真实入口操作**：点「强制收尾」、填写原因、点「确认强制收尾」→ 读确认框 → 再点一次确认（重试）。
- **预期**：失败后确认框仍在并显示注入的错误文字；运行记录逐字不变、实施锁仍在；确认按钮恢复可点；重试请求返回 200，运行记录 `phase=interrupted`，实施锁文件删除。
- **观测位置**：确认框显隐与文字；请求账本最后一条强制收尾请求的状态码；运行记录；实施锁文件。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testForceCloseoutFailureKeepsDialogAndAllowsRetry"}
```

### SPEC-02 收尾效果与命令行一致

预期原文：收尾效果与命令行一致：确认后复用现有的收尾逻辑，不另造一套：运行还没认领条目时等同 `atb run release`——运行记为已中断（interrupted）、预留释放、条目仍是已计划；运行已认领条目时按失败回执收尾——运行结果为 failed，工作区停放（已写入的改动保留、不合回 dev），条目回到已计划队列（清空认领者、删除认领锁；已上报的条目同时清除上报标记）；两种情况都删除实施锁，`atb loop check` 不再返回 needs_attention（队列还有条目时返回 continue），`atb loop next` 能立即取单。

#### 正常流程

##### SC-02 未认领的运行强制收尾后释放预留并恢复取单

- **对应规格**：SPEC-02（未认领的运行，等同释放预留）。
- **前置数据**：甲、乙两条已计划条目；甲经 `atb loop next --by w1` 预留、未认领。操作前基线：`atb loop check` 为 `needs_attention`，`atb loop next --by w2` 返回 `stop=busy`，实施锁文件存在。
- **真实入口操作**：点「强制收尾」、填写原因「子代理会话已中断」、点「确认强制收尾」；随后命令行 `atb loop check`、`atb loop next --by w2 --json`。
- **预期**：只发一次请求且返回 200；运行记录 `phase=interrupted`、`reason` 等于填写的原因；实施锁文件删除；甲仍是 `planned`、`owner` 为空、无认领锁文件；`atb loop check` 的 `nextAction=continue`、`current` 为空；`atb loop next` 立即领到甲（创建时间最早的队首）。
- **观测位置**：请求账本；运行记录；`runtime/.locks/impl.lock`；`runtime/status/<甲>.json`；两条命令行的标准输出。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testForceCloseoutReleasesReservationAndLock"}
```

##### SC-03 已认领的运行强制收尾后停放工作区并保留改动

- **对应规格**：SPEC-02（已认领的运行，按失败回执收尾、停放工作区、条目回已计划）。
- **前置数据**：甲、乙两条已计划条目；甲经 `loop next` + `claim --by w1` 认领，在甲的工作区写入 `src/wip.js`。操作前基线：甲 `in-progress`、实施锁在、工作区记录存在、记下 `dev` 的当前提交。
- **真实入口操作**：点「强制收尾」、填写原因、点「确认强制收尾」；随后命令行 `atb loop check`。
- **预期**：请求返回 200；运行记录 `phase=failed`、`reason` 等于填写的原因；工作区记录 `state=parked`，`src/wip.js` 内容原样保留，`dev` 提交不变（不合回）；甲 `planned`、`owner` 为空、认领锁文件删除、实施锁文件删除；`atb loop check` 的 `nextAction=continue`。
- **观测位置**：请求账本；运行记录；`runtime/workspaces/<甲>.json`；工作区里的文件内容；`git rev-parse dev`；条目状态文件；两个锁文件。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testForceCloseoutParksWorktreeAndKeepsChanges"}
```

##### SC-04 已上报未交回执的运行强制收尾后回已计划并留痕

- **对应规格**：SPEC-02（已上报的条目回已计划并清除上报标记）；SPEC-03（人工收尾留痕）。
- **前置数据**：甲、乙两条已计划条目；甲经 `loop next` + `claim` 认领并 `report --run <runId>` 上报（子代理在上报后、交回执前中断）。记下乙状态文件的原文。
- **真实入口操作**：点「强制收尾」、填写原因、点「确认强制收尾」。
- **预期**：操作前甲带上报标记；收尾后甲 `planned`、`owner` 为空、`agentCompletedAt` 与 `lastReport` 清空；运行记录 `phase=failed`，`manualCloseout.reason` 等于填写的原因、`by` 非空、`source=task-panel`、`at` 可解析为时间；乙的状态文件逐字不变。
- **观测位置**：条目状态文件（甲、乙）；运行记录的 `manualCloseout`。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testForceCloseoutClearsReportAndRecordsManualTrace"}
```

#### 异常流程

失败现场不变与重试成功归入 SC-05（主分组在 SPEC-01，此处为关联用例，不重复计数）。

### SPEC-03 收尾留痕

预期原文：收尾留痕：强制收尾在运行记录（`runtime/dispatch/runs/<运行编号>/run.json`）里写明是人工操作：操作人、操作时间、填写的原因，以及来源是任务面板（`source` 为 `task-panel`）。

##### SC-04 已上报未交回执的运行强制收尾后回已计划并留痕

- **对应规格**：SPEC-03（主验证：运行记录的 `manualCloseout` 四个字段）；关联 SPEC-02。
- **前置数据 / 真实入口操作 / 预期 / 观测位置**：同上条 SC-04（同一用例，不重复计数）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testForceCloseoutClearsReportAndRecordsManualTrace"}
```

### SPEC-04 核对提示给出处理入口

预期原文：核对提示给出处理入口：调度核对遇到「执行状态待核对」时，提示保留原有文字，并带上这条运行编号对应的两条收尾命令写法：`atb run release <运行编号>`（还没认领时用）和 `atb run receipt <运行编号> --result failed --reason "原因"`（已认领时用）。

#### 正常流程

##### SC-06 核对提示带出强制收尾命令写法

- **对应规格**：SPEC-04。
- **前置数据**：甲、乙两条已计划条目；甲经 `atb loop next` 预留、未认领。
- **真实入口操作**：命令行 `atb loop check --json`。
- **预期**：`nextAction=needs_attention`；`notice` 含「执行状态待核对」，并含 `atb run release <运行编号>` 与 `atb run receipt <运行编号> --result failed`。
- **观测位置**：`atb loop check` 的标准输出。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs", "method": "testLoopCheckNoticeCarriesCloseoutCommands"}
```

#### 异常流程

本规格只改提示文字，没有适用的异常分支，不设立异常用例。
