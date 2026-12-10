# 设计 — BUG-20261202-034 批量开发沿用旧执行规范，将新日志写入 docs 旧目录

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- **引入来源：REQ-20260916-007**（状态 done，`atb show` 核验真实存在）——「用户数据 / 应用数据分离」把运行目录从 `docs/agent-team-board/` 迁到 `agent-team-board/runtime/`，并提供 `atb migrate` 迁移既有数据；但批量开发「执行规范快照进项目数据目录」的初始化逻辑是**只在副本缺失时复制**（`scripts/lib/batch.mjs` 的 `f_ensureDispatch`：`if (!fs.existsSync(specDst)) copyFileSync(...)`），迁移后的存量项目里旧文案副本一直留存，插件规范升级后不再更新——旧副本连同「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/」的旧指引一起被后续批次继续快照使用。

## 根因分析（2026-12-02 AI 分析，逐条实测核实）

1. **副本只增不改**：`f_ensureDispatch` 只在 `runtime/dispatch/worker-spec.md` 不存在时才从插件源 `skills/agent-team-board/worker-spec.md` 复制；插件升级后两边内容不一致也不会刷新。
2. **本仓实测的旧副本**：`agent-team-board/runtime/dispatch/worker-spec.md` 仍是旧版文案（标题「批量实施执行规范（Zcode worker）」），两处引用 `docs/agent-team-board/dispatch/...`（第 4 行快照路径说明、第 26 行「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/<runId>/」）；与插件当前规范（标题「批量开发执行规范（batch worker）」、引用 `agent-team-board/runtime/dispatch/worker-spec.md`）内容不同。
3. **新批次确实沿用旧文案**：`batch create` 的主调度提示词与 worker 指引都指向 `runtime/dispatch/batches/<batchId>/`（litenvi 冻结）或直接引用 runtime 副本；批次 164/165 的快照文件内容与旧副本逐字一致（含 docs 路径），worker 按指引把受阻说明写进了 `docs/agent-team-board/dispatch/runs/run-20261201-638/`、`run-20261201-642/`（本仓 docs 旧目录实测存在这两份 blocked-detail.md）。
4. **真实浏览器不受影响的部分**：运行账本本体（run.json）一直在 `agent-team-board/runtime/dispatch/runs/` 落账（batch.mjs 的 `f_runsDir`）；写错位置的只是 worker 按**规范文本指引**落盘的附属文件（完整日志、受阻说明）。

## 方案

1. **副本刷新（EXPECT-01 核心）**：`f_ensureDispatch` 改为「缺失时复制、存在但内容与插件源不同时刷新」——读插件源比对内容，不一致才写（避免无谓重写）；副本刷新后，新批次（无论经页面「启动」还是 `atb batch create`）引用与冻结的规范都是当前插件版本。
2. **历史证据不动（EXPECT-03 回归边界）**：刷新只作用于 `runtime/dispatch/worker-spec.md` 这一份副本；`batches/<已结束或在途批次>/worker-spec.md` 快照与 batch.json 不被改动（已启动批次的规范快照按 REQ-20261124-004 冻结口径保留）。
3. **本仓旧目录清理（登记「旧目录清理」节）**：开发收口后在**主仓**执行——把 `docs/agent-team-board/dispatch/runs/` 下的历史运行材料（blocked 说明、测试日志）迁入 `agent-team-board/runtime/dispatch/runs/`（同名不覆盖，逐份核对后移动），确认迁移完整后删除 `docs/agent-team-board/` 整目录并提交（属仓库文档/数据整理，随开发收口的 doc/业务组提交口径处理）；迁移后在 dev 上跑一轮批量创建验证不再重建 docs 目录。注意：runtime 不进版本控制，迁移后的运行材料仅本地留存（与 REQ-20260916-007 口径一致），如需长期留证由人工决定是否另行归档。
4. **验证**：SC-WS-01（红灯登记）转绿；SC-WS-02 / SC-WS-03 护栏保持通过；`scripts/tests/ui/tasks/` 下既有 dispatch / batch 用例不回归。

**开源选型（REQ-20260909-015）**：未引入开源库——修复是对本项目既有初始化逻辑的内容比对刷新，无外部能力需求，不创建 licenses.md。

## 风险与边界

- 刷新会使**在途 worker 正在读的副本内容变化**：理论上有会话正在按旧副本执行时被更新（读到混合内容）。缓解：副本只在创建批次时读取/快照，执行中的 worker 已拿到自己的提示词与路径；刷新发生在下一次 init（创建批次）时，与本仓现状（批次间隔自然错开）一致，不再额外加锁。
- 内容比对以「逐字节相等」为准：插件规范任何更新（含措辞）都会触发刷新，符合「升级后的存量项目刷新旧副本」的预期。
- `atb migrate`（REQ-20260916-007）继续负责旧布局数据迁移；本单不改动 migrate 行为，只处理「迁移后副本内容陈旧」这一缺口。
