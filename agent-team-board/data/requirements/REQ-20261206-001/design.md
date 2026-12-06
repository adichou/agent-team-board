# 设计 — REQ-20261206-001 看板任务面板：在途开发运行支持人工强制收尾并释放实施锁

> 由 Agent 在 /dev 开发前补充，人可随时批注。本文是 AI 分析阶段给出的方案建议，开发时可按实际情况调整实现细节；规格以 [README.md](./README.md) 为准，用例以 [test-cases.md](./test-cases.md) 为准。

## 背景

子代理会话意外中断后，它的运行永远不会交回执：实施锁（`runtime/.locks/impl.lock`）一直被占着，`atb loop check` 持续返回 `needs_attention`，新一轮取不到单。面板上只有「终止本轮」，它只停止派发后续项、不动在途运行，所以没有任何界面入口能收尾这条运行。

现有的两条命令行收尾路径已经能处理，本需求不新造收尾逻辑，只是把它接到面板上，并补上「条目回已计划 + 释放实施锁」这两个结果：

| 运行所处阶段 | 现有命令 | 现有代码入口 | 做了什么 |
| --- | --- | --- | --- |
| 已预留、未认领 | `atb run release <RUN-ID>` | `scripts/lib/batch.mjs` 的 `i_releaseReservation` | 运行记为 `interrupted`，删除本运行的实施锁 |
| 已认领 | `atb run receipt <RUN-ID> --result failed --reason "…"` | `scripts/lib/batch.mjs` 的 `i_finishRun`（`result: 'failed'`） | 运行记为 `failed`，停放工作区（改动提交到书签分支、目录保留） |

## 方案

### 1. 服务端：一个强制收尾接口

新增 `POST /api/batch/run/force-closeout`（请求体 `{ runId, reason }`），在 `scripts/server.mjs` 的批量开发路由区注册，与 `/api/batch/abort` 相邻。处理步骤：

1. 校验：`runId` 对应的运行存在且未收尾（`phase` 不是终态）；`reason` 去空白后非空且不超过 200 字。不满足时返回 400 并说明原因，不改任何数据。
2. 按运行是否已认领分流（判定方式与 `i_releaseReservation` 一致：条目状态不是 `accepted` 且 `owner` 等于运行的 `owner` 即已认领）：
   - 未认领：调用 `i_releaseReservation(dataDir, runId, { reason })`。
   - 已认领：调用 `await i_finishRun(dataDir, runId, { result: 'failed', reason, safeToContinue: false })`，然后补做两件事——条目回已计划、删除实施锁。
3. 「条目回已计划」复用 `scripts/lib/core.mjs` 里现成的系统专用通路（`i_resumeItemToPlanned` / `i_returnReportedItemToPlanned` 同类做法：清空 `owner`、删除认领锁、写 history 留痕），由服务端以人工操作者身份（`i_actor()`）调用，不经过 Agent 可用的 `atb status` 流转表，Agent 的状态铁律不变。已上报的条目同时清除 `agentCompletedAt` 与 `lastReport`。
4. 删除实施锁：只删除 `runId` 等于本运行、或没有 `runId` 且 `owner` 等于本运行占用者的锁；别人的锁不动。注意现有 `f_releaseImplLockIf` 的条件是 `runId 相同 或 owner 相同`——同一个主会话派发的多次运行 `owner` 相同，直接套用可能误删别的运行的锁，强制收尾这里要收紧判定。
5. 留痕：在 `run.json` 写 `manualCloseout: { by, at, reason, source: 'task-panel' }`。
6. 返回 `{ ok: true, runId, itemId, phase, worktree? }`，页面据此提示。

建议把第 2～5 步收拢成 `scripts/lib/batch.mjs` 里的一个函数（例如 `i_forceCloseoutRun`），路由只做参数解析，方便以后别的入口复用。

### 2. 调度核对提示追加命令写法

`scripts/lib/batch.mjs` 的 `i_checkLoop`：`needs_attention` 分支的 `notice` 在原文后面追加两句，示例：

```text
当前执行未收尾（run-20261206-811 BUG-20261206-001 owner sess_subagent_agent_528d7c25），执行状态待核对；可在任务面板「强制收尾」，或命令行收尾：未认领时 atb run release run-20261206-811；已认领时 atb run receipt run-20261206-811 --result failed --reason "原因"
```

前缀「当前执行未收尾（…），执行状态待核对」保持不变——既有用例按这段文字断言。核对响应有 2048 字节上限，追加后仍远低于上限。

### 3. 前端：入口按钮与确认框

- **入口**：`scripts/web/app.js` 里 AI 开发分区概览的操作区（现有 `#batchAbort`「终止本轮」所在位置），有在途运行（`data.current` 非空）时多渲染一个按钮 `#batchForceCloseout`「强制收尾」。
- **确认框**：现有 `f_uiConfirm` 只支持「确定 / 取消」，没有输入框。给它加一个可选的输入配置（例如 `{ input: { id, label, required, maxLength } }`），返回值从布尔值变为「取消返回 false，确认返回输入的文本」；不传 `input` 的既有调用行为不变。确认框内：原因输入框 `#forceCloseoutReason`，原因为空时确认按钮 `disabled`，失败时在输入框下方显示错误并保留输入。
- **动作**：`scripts/web/actions/tasks.mjs` 新增 `forceCloseoutFlow` 与对应的 action 函数，成功后清 `state.batchSig` 并 `refreshBatch()`，页面提示「已收尾 <运行编号>，实施锁已释放」。
- **文案**：全部走 `scripts/web/i18n.js`，中英文同步。英文取值（用例 SC-07 按此断言）：按钮「Force close out」，确认框标题「Force close out this run?」，原因标签含「Reason」，按钮「Cancel」「Force close out」。
- **运行记录页**：`i_listLoopRuns` 返回的结果里带上 `manualCloseout`，运行记录列表在原因旁标注「人工强制收尾 · 操作人 · 时间」，让人能一眼看出这条是人工收的。

### 4. 不做的事

- 不新增命令行「强制收尾」命令；命令行仍用现有两条命令。
- 不改「终止本轮」的行为和文案。
- 不改命令行失败回执的既有行为（条目留在开发中、实施锁标记待核对）。

**开源选型（REQ-20260909-015）**：本单不引入新的开源库——需要的能力（释放预留、失败回执、停放工作区、条目回已计划、自绘确认框）项目内都已有，直接复用，所以不创建 licenses.md。

## 风险与边界

- **人还在运行时被强制收尾**：这是本功能最大的风险——子代理若其实还活着，收尾后条目被重新领取，两个执行会撞在一起。缓解：确认框明确写「仅在执行子代理的会话已确认结束时使用」并要求填写原因；这是使用纪律，技术上无法自动判断会话是否结束。
- **迟到回执**：收尾后原子代理若又来交回执，`i_finishRun` 对已收尾运行会按「已有回执」拒绝不同结果，与现有口径一致，不会改写收尾结果。开发时请用一条说明或补充护栏确认这一点（本单未登记为红灯用例）。
- **已上报未交回执的条目**：改动已经写进工作区但没合回。强制收尾后条目回已计划、上报标记清除，下次领取沿用「恢复停放工作区」流程继续做，不丢改动；测试报告文件留在工作区里随下次收口处理。
- **实施锁判定**：见方案第 1 节第 4 点，`owner` 相同不等于同一条运行，不能沿用宽松判定。
- **未覆盖的异常分支**：原因超过 200 字、确认前运行已被收尾、实施锁属于别的认领——三条都写进了 README 异常流程，但没有登记可执行用例，开发实现时请按规格处理并自测。
