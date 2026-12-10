# BUG-20261204-003 分析 loop 人工终止后无法开新一轮：aborted 标记无清除路径，refine next 永久拒绝派发

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-03T18:27:51.155Z

## 现象

人工终止一轮 AI 分析 loop 之后（任务面板「终止本轮」或 `atb refine abort`），refine next 从此永远返回 `stop: aborted`（提示「任务已终止：不再派发后续项」）：剩余已接受的条目无法再进入分析，重新点「开始 AI 分析 loop」也不行，新开一个调度会话继续执行 refine next 依旧被拒。看板的 AI 分析因此停摆，只能人工手改 `runtime/refine/loop.json` 才能恢复。

已核实的代码事实（2026-12-04 只读核实，不改代码）：

- 终止标记只置位、从不复位：`scripts/lib/refine-store.mjs` 的 `i_abortRefineLoop`（约 L1318）把 `runtime/refine/loop.json` 的 `aborted` 写成 `true`；全仓不存在任何把它置回 `false` 的代码路径。
- 派发读到标记就直接拒绝：`i_nextRefineItemLoop`（约 L1394）在 `loop.aborted` 时返回 `stop: aborted`（约 L1401）；`i_checkRefineLoop`（约 L1356）此时显示 status 为 `aborted`、nextAction 为 `stop`。
- 面板「开始」不清状态：`scripts/server.mjs` 的 `POST /api/refine/create`（约 L3073）只检查存在可完善候选并返回提示词，不写 loop 状态——人工「开新一轮」的动作没有机会清标记。
- 开发侧对称场景已做对：`POST /api/batch/create`（约 L2935）启动即调 `i_loopReset` 清除终止标记（`scripts/lib/batch.mjs` 约 L867 写 `aborted: false`），对应 REQ-20261201-012 的 SPEC-03-4「终止后可以再点『开始』开新一轮」。

本缺陷与 BUG-20261204-002 描述同一问题（002 早约一小时登记，003 补充开发侧对称实现证据），两单独立成单、独立分析。

## 复现步骤

1. 让 AI 分析 loop 处于运行中：项目里有已接受且未完善的条目，至少一条分析运行在途。
2. 人工终止本轮：在任务面板对「AI 分析」点「终止本轮」（二次确认），或执行 `atb refine abort`。
3. 等在途分析运行交回执（回执不受终止影响，能正常完成）。
4. 再点「开始 AI 分析 loop」（`POST /api/refine/create`）：接口能正常返回提示词，看似已开始新一轮。
5. 新开调度会话执行 `atb refine next --json`：观察到 `stop: aborted`、提示「任务已终止：不再派发后续项」；无论重复点多少次「开始」、换多少个新调度会话，领取都被永久拒绝。此时 `atb refine check` 显示 `[aborted]`、nextAction 为 `stop`。

## 期望行为

与分析侧「领取即开新一轮」的既有语义一致（REQ-20261201-012 的 SPEC-02 / SPEC-03）：人工终止只是结束当前一轮，之后应当能再开新一轮。开发侧对称场景已按此实现：`/api/batch/create` 启动即调 `i_loopReset` 清除终止标记，SPEC-03-4 明确「终止后可以再点『开始』开新一轮」。分析侧应同样处理：终止后再点「开始」即清除终止标记并恢复派发。

- EXPECT-01 终止后能再开新一轮：存在可完善候选时，再点「开始」清除终止标记，refine next 恢复正常领取，新开调度会话同样可用。
- EXPECT-02 无候选时「开始」仍按现有口径报「当前没有可完善候选」，不改写终止标记；等队列有候选后再「开始」即可恢复。
- EXPECT-03 清除后状态口径恢复：`atb refine check` 回到 idle（无在途）或 running（有在途），不再显示 aborted。
- EXPECT-04 终止不影响在途回执（回归保持）：终止只拦新派发，在途运行照常交回执；清除标记也不改写任何在途运行。

## 验收标准

1. 终止（面板「终止本轮」或 `atb refine abort`）后，在存在可完善候选时调用 `POST /api/refine/create`：返回 200 与提示词，且 `runtime/refine/loop.json` 的 `aborted` 变回 `false`（EXPECT-01）。
2. 清除后执行 `atb refine next` 不再返回 `stop: aborted`，能按「已接受且未完善」队列正常领取下一个条目；换新调度会话同样可用（EXPECT-01）。
3. 所有已接受条目均已完善时调用 `POST /api/refine/create`：返回「当前没有可完善候选」错误，`runtime/refine/loop.json` 的 `aborted` 保持不变，refine next 仍返回 `stop: aborted`（EXPECT-02）；此后人工再接受新条目并点「开始」，标记清除、领取恢复。
4. 清除后执行 `atb refine check`：无在途时 status 为 `idle`，重新领取产生在途后为 `running`；不再显示 status `aborted` / nextAction `stop`（EXPECT-03）。
5. 终止后已在途的分析运行仍能照常交回执并落账（回执路径不看终止标记）；清除终止标记不改写任何在途运行记录（EXPECT-04）。
