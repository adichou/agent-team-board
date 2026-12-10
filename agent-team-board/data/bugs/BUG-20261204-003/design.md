# 设计 — BUG-20261204-003 分析 loop 人工终止后无法开新一轮：aborted 标记无清除路径，refine next 永久拒绝派发

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-012（已用 `node scripts/atb.mjs show REQ-20261201-012` 核验编号真实存在，2026-12-04；该条目当前 in-progress、Agent 已完成待人工确认）。

该需求把 AI 分析与 AI 开发从「批次」改造成各一个实时 loop，并新增「终止本轮」能力。其 SPEC-03-4 写明：终止后 `loop next` 返回 `stop: aborted`、在途执行不受影响，且「终止后可以再点『开始』开新一轮」。实现时开发侧补齐了「再开一轮」的对称能力（`/api/batch/create` 启动即调 `i_loopReset` 清终止标记），分析侧只实现了终止置位（`i_abortRefineLoop`），漏掉了对称的清除路径——本缺陷随该需求引入。

与 BUG-20261204-002 同根因、同引入来源（002 早约一小时登记，003 补充开发侧对称实现证据），两单独立成单、独立分析。修复落在其中一单内即可同时消除两单现象；哪一单先进入开发由人工排单决定，另一单开发时按既有实现补用例验证即可，不重复改码。

## 根因分析

一句话：终止标记只有「置位」没有「复位」，而派发入口读到标记就拒绝，于是终止一次就永久停摆。

1. 置位：`scripts/lib/refine-store.mjs` 的 `i_abortRefineLoop`（约 L1318）把 `runtime/refine/loop.json` 写成 `aborted: true`（面板「终止本轮」`POST /api/refine/abort` 与 `atb refine abort` 共用此入口）。
2. 无复位：该文件里唯一的另一个写状态函数 `f_saveRefineLoopState`（约 L1313）只被 `i_abortRefineLoop` 调用；全仓搜索确认不存在任何把分析 loop 终止标记置回 `false` 的代码路径。
3. 拒绝点：`i_nextRefineItemLoop`（约 L1394）读到 `loop.aborted` 就返回 `{ stop: 'aborted', … }`（约 L1401）；`i_checkRefineLoop`（约 L1356）在 aborted 时给出 status `aborted`、nextAction `stop`。所以无论新开多少个调度会话，领取都会被同样拒绝。
4. 「开始」不清状态：`scripts/server.mjs` 的 `POST /api/refine/create`（约 L3073）只检查存在可完善候选并返回提示词，从不写 loop 状态——人工显式开新一轮的动作没有机会清标记。
5. 对称证据（开发侧做对了）：`POST /api/batch/create`（server.mjs 约 L2935）启动即调 `i_loopReset`（约 L2946）；`scripts/lib/batch.mjs` 的 `i_loopReset`（约 L864）写 `{ version: 1, aborted: false, startedAt: … }`（约 L867）。分析侧缺的就是这一个对称调用。

影响：分析 loop 一旦终止，只能人工手改 `runtime/refine/loop.json` 才能恢复；所有已接受条目堵在分析入口外，看板 AI 分析停摆。

## 方案

采用与开发侧对称的清除点：**面板「开始」/ `POST /api/refine/create` 在存在可完善候选时清除终止标记**。

- 在 `scripts/lib/refine-store.mjs` 新增内部重置函数（如 `i_resetRefineLoop`，与 `batch.mjs` 的 `i_loopReset` 同构）：写 `{ version: 1, aborted: false, startedAt: <now> }` 到 `runtime/refine/loop.json`。
- `server.mjs` 的 `POST /api/refine/create` 调整为：先按现有口径判断是否存在可完善候选（为空则维持现有报错「当前没有可完善候选：…」，不动标记）；非空则先清除终止标记，再返回提示词。拦截顺序与开发侧 `/api/batch/create` 完全一致（先拦空队列、后清标记）。
- 「开始」是人工显式动作，语义上就是「开新一轮」，与 REQ-20261201-012 的「领取即开一轮」（SPEC-02 / SPEC-03）一致；在这里清除正合 SPEC-03-4「终止后可以再点『开始』开新一轮」。

备选方案及不采原因：

- **新增 `atb refine reset` 命令**：不采。会新增一个 CLI 子命令面（帮助文案、参数校验、配套测试），而恢复场景已由面板「开始」/ `POST /api/refine/create` 完全覆盖；若将来需要「不借面板、纯终端侧恢复」，再议加命令，不在本单范围。
- **在 refine next 里顺手清除**：不采且应明确避免。终止后残留的调度会话会继续轮询 refine next；如果在读取标记时顺手清除并恢复派发，等于「用户刚终止就被自动复工」，直接违背终止语义（终止后不再派发后续项）。清除必须挂在人工显式动作（点「开始」）上。

**开源选型（REQ-20260909-015）**：本修复是既有自研 store 内的一处遗漏写回（与 `batch.mjs` 既有 `i_loopReset` 同构的一个布尔标记重置），不存在可用成熟开源库替代的场景，无引入必要，维持自研。不创建 licenses.md。

## 风险与边界

- 在途运行不受影响：清除只写 `loop.json`，不改 `runs/` 下任何在途运行；「终止 → 在途回执 → 再开始」的既有回执路径不变（回执路径不读终止标记）。
- 终止语义不变：abort 仍只置标记、不杀在途；无候选时「开始」仍报错且不清标记，不会借错误路径把终止态洗掉。
- 并发与原子性：`loop.json` 沿用 `i_writeJsonAtomic` 原子写；refine next 的领取锁（`runtime/.locks/refine-next.lock`）不变；清除动作在 create 处理器内同步完成。
- 同源条目：BUG-20261204-002 描述同一缺陷，实现落一单即可两单同愈；避免两单各改一版造成重复实现。
