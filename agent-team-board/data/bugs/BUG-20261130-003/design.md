# 设计 — BUG-20261130-003 打开看板条目详情时长时间显示加载中

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261129-008（「合回复验失败后 dev 已前进，修复入库仍无法重试复验」）。该单为支持「在当前 dev 上重新复验」，在 `scripts/lib/worktree.mjs` 新增 `f_reverifyView`（提交 6d728727），并把工作区复验视图挂进 `i_worktreeView`；从此凡是工作区记录带 `cleanup.verification` 的条目，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（`f_targetCheckout` 的 `branch --show-current`、`worktree list`、`rev-parse HEAD`，`spawnSync` 实现）。Git 慢或排队时详情响应被整体拖住，主线程被同步等待占住期间 README、首页等无关请求一并排队。登记时的排查（进程采样见 Node 主线程在 spawnSync 中等待、同期反复启动 Git）与该路径吻合。

## 根因分析

- 条目详情的读取路径（`core.mjs` 组装 `detail.worktree = i_worktreeView(...)`）里嵌了同步 Git 查询：工作区带收口待复验信息时，`f_reverifyView` 每次都实时核对目标检出目录与当前提交。
- 这些查询用 `liteChildProcess.spawnSync`（生产实现）在 HTTP 主线程内联执行；Git 变慢（锁竞争、慢盘）时详情响应被拖住，主线程被占住后其他请求也排队——与 2026-11-30 实测的详情 3.9–4.9 秒、README/首页 5–10.5 秒首字节一致。
- 复现现场的「当时是否处于待复验状态」已不可考（2026-12-02 人工作答：现有记录无法确认），但代码路径的存在使该症状在任一条目进入收口待复验后必然可复现，无需依赖对当时现场的确证。

## 方案

方向（实现细节由开发定）：把 Git 核对从详情读取路径移出——详情首屏立即返回基本信息；工作区复验视图改为详情返回后的独立异步加载（或按需触发），Git 失败只影响工作区复验信息区，不影响详情其余部分与无关请求。既有「在当前 dev 上重新复验」入口的行为保持不变（该操作仍显式执行 Git）。

### 实施记录

- `worktree.mjs`：`i_worktreeView` 增加 `{ reverify }` 选项——`reverify: false` 时跳过目标检出核对（同步 Git），以 `targetTipPending: true` 标记待异步补齐，`mergedTip` 是记录字段读取仍随视图下发；默认（省略选项）保持原同步口径，CLI `atb show`、收口重试等场景行为不变。
- `core.mjs`：`i_getItemDetail` 以 `reverify: false` 取工作区视图，详情首屏零内联 Git。
- `server.mjs`：新增只读端点 `GET /api/item/<编号>/worktree`，返回完整工作区视图（含核对）。
- `actions/items.mjs`：新增 `fetchWorktreeView(id)` 动作。
- `app.js`：提示条在 `targetTipPending` 时同步渲染等待态按钮与「正在核对 dev 提交…」提示，抽屉装配后经 `f_loadWtTargetTip` 异步补齐（每条目在途去重；成功并入视图重渲染，失败降级为 `targetTipFailed` 提示「Git 查询失败，复验信息暂不可用」）；「在当前 dev 上重新复验」点击时先等待在途核对再弹确认框，避免空提交信息确认。
- `i18n.js`：新增两句话中英文（「正在核对 dev 提交…」「Git 查询失败，复验信息暂不可用」）。

**开源选型（REQ-20260909-015）**：本单为行为修复，不引入新依赖；未使用开源库，不创建 licenses.md。

## 风险与边界

- 详情的工作区视图改为异步后，既有依赖「详情同步携带复验信息」的用例需按加载完成后的最终状态断言（Playwright 等待语义不破坏既有交互断言）。
- 详情接口不再内联 Git 后，Git 调用账本在详情响应完成时不应有新增——这是验收的独立观测口径（见 test-cases.md SC-01）。
- 范围仅限详情读取路径；收口、认领、同步等其他 Git 操作入口不在本单范围。
