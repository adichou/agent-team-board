# 设计 — BUG-20261101-001 SC-DISPATCH-10 脆弱：Playwright dispatchEvent 在 busy 禁用按钮上仍触发监听致计数竞态

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260906-024（经 `atb list` 核验存在，状态 done）——retry-item「以新模型重试」链路
  自始以 `btn.disabled` 作为唯一 busy 门控（app.js 绑定回调），action 层 `retryCodex` 无状态守卫；
  排查过程：REQ-20261025-001 / REQ-20261031-004 将用例迁移为 blackbox SC-DISPATCH-10 并补「在途
  重复触发」断言（e96c4b5，dispatchEvent 形态）后，该既有缺口在本机 Chromium 暴露为确定性失败；
  同链路 `probeModel`（REQ-20260906-024 同期）已有 `codex.probing` 守卫，重试侧缺失同款。

## 根因分析

1. **监听器仍执行**：DOM 规范下程序化 `dispatchEvent` 无条件派发（disabled 只抑制用户代理产生的
   激活行为），本机 Chromium 实测 disabled 按钮上 fires=1——用例若依赖「disabled 吞掉程序化事件」
   即为不成立前提（原 e96c4b5 形态）。
2. **门控只在 View 层**：busy 语义仅由 app.js 绑定的 `(busy) => { btn.disabled = busy }` 回调承载；
   action 层 `retryCodex` 可重入——在途期间任何再次触发（程序化事件、轮询重渲染重建按钮后的真实
   点击）都会发出第二个 retry-item 请求（实测预期 2 实得 3）。
3. **重渲染丢 busy 态**：轮询重渲染会重建按钮节点，`btn.disabled` 随旧节点丢弃，仅靠 disabled 的
   门控在重渲染窗口内完全失效。

## 方案

对齐 `probeModel` 的 `codex.probing` 单飞守卫（本仓库既有模式，非新造轮子）：

1. `scripts/web/actions/app.mjs` `createState()`：codex 补 `retrying: false` 初始值（与 `probing` 同口径）。
2. `retryCodex()`：入口 `if (codex.retrying) return;`，随后置位 `codex.retrying = true`；收尾统一
   `finally { codex.retrying = false; }`（成功路径保持占位直至 `refreshCodex()` 完成，覆盖重渲染窗口；
   失败 / 异常即复位允许重试；视图切换时守卫随旧 codex 对象自然失效，不泄漏到新视图）。
3. 黑盒 `SC-DISPATCH-10` 预期 4 改回 `dispatchEvent('click')` 复现（预期 4a 保留 busy 窗口内按钮
   disabled 断言）：dispatchEvent「必然触发监听器」使守卫成为被测对象，红灯确定性复现
   （3 !== 2），修复后稳定通过——不再依赖「disabled 吞事件」。
4. 新增 `scripts/tests/bug-20261101-001.test.mjs`：vm 片段跑真实 `retryCodex`（依赖真实
   `normalizeModelSelection`），覆盖在途重复触发 / 成功 / 失败（error 有无双分支）/ 传输异常 /
   视图切换（项目换、codex 换）/ 守卫复位再重试矩阵，EV 组对变更函数（retryCodex、createState）
   做 istanbul 插桩自证：全部函数执行、全部分支 100%、与 HEAD 基线变更范围比对、源码 SHA-256
   一致性校验。

**开源选型（REQ-20260909-015）**：未引入开源库——修复为对既有 action 层单飞守卫模式的 5 行对齐
（守卫 + finally 复位 + 状态初始值），无合适库可替代本仓库自有状态模型，引入成本高于自研。
未使用开源库，不创建 licenses.md。

## 风险与边界

- 守卫以 `state.codex` 对象身份为界：视图 / 项目切换后新 codex 对象自带 `retrying: false`，旧对象
  的在途收尾（finally 复位）不影响新视图——与 `probeModel` / `mine()` 既有语义一致。
- 成功路径守卫保持至 `refreshCodex()` 完成：期间用户无法对同一详情再次发起换模型重试（语义上该
  详情已收起、列表在刷新，属预期收紧而非回归）。
- 服务端 `retryItemWithConfig` 仍有调度侧互斥（S.current / 项目锁），本守卫是前端防重复请求的第
  一道闸，不改变服务端行为。
- 黑盒 SC-DISPATCH-08（probe 侧同型断言）在聚合入口 `--experimental-vm-modules` 环境下的响应闸门
  失效属另一问题，已登记 BUG-20261102-003，不在本单范围。
