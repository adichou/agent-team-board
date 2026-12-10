# 设计 — BUG-20261110-001 构建页签快照恢复在首次加载失败后永久丢失（无重试消费）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260913-001（构建模块引入，含浏览态快照与 `pendingRestore` 暂存恢复机制；快照协议底层为 REQ-20260910-001，本缺陷位于构建模块对暂存快照的消费侧）

## 根因分析

恢复链路与丢失点（scripts/web/actions/build.mjs）：

1. boot：`poll()` → `applyViewSnapshot()` → `restoreModule('build', snap)` → `restoreView(snap)` 仅把快照暂存进 `state.pendingRestore`（build.mjs:2354-2356），不立即落位（数据未到位）。
2. `setView('build')` → `enter()`（build.mjs:186-219）：首次进入 `state.data` 为空 → `await refresh()`。
3. **丢失点**：`refresh()` 的 catch 分支 `state.phase = state.data ? 'ready' : 'error'`（build.mjs:471）——首次失败时 data 为空 → `phase='error'`；`enter()` 内唯一消费点 `if (state.pendingRestore && state.phase === 'ready') { applyPendingRestore(); render(); }`（build.mjs:214-217）条件不成立，**跳过且不再重试**。
4. 全模块 grep 确认 `applyPendingRestore` 仅此一处运行时消费（build.mjs:214）；此后轮询 / 手动重试调用 `refresh()` 均不检查暂存——快照恢复永久丢失。

对比：marketing（marketing.mjs:347、1652、1658）与 release（release.mjs:369）模块的 `pendingRestore` 均有多处消费点兜底，唯独 build 是单点、单次尝试。

间歇性来源：注入的瞬时失败（fixture 服务端冷启动竞态）偶发触发；一旦触发即永久丢失，与「恢复慢」无关——SC-BUILD-FLOW-12 此前把等待 5s→15s 是误判负载慢，实际掩盖了本缺陷。

## 方案

修复方向（开发阶段定稿）：在数据最终就绪的路径上补消费暂存快照，消除「单次尝试」。候选：

- A（最小改动）：`refresh()` 成功置 `phase='ready'` 后统一检查 `if (state.pendingRestore) { applyPendingRestore(); }`（refresh 末尾 render 前后），使重试/轮询拉成后恢复仍生效；
- B：错误态重试入口（重试按钮 / 重新 enter）显式补 `applyPendingRestore`。

倾向 A：与 marketing/release 的多点兜底形态一致，改动集中在 build.mjs 单文件。需注意 `applyPendingRestore` 的幂等语义（消费后置空 `pendingRestore`，重复调用无害）与项目切换时 `pendingRestore` 保留逻辑（enter 的 changed 重置块已保留该字段）不回归。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 本轮验证方案（2026-11-17）

用户已授权修复前次全量失败，当前特性分支免源码认领锁。使用真实页面页签切换建立快照；用 lite-server 的一次 503 和可释放闸门控制首次失败、重试与成功的顺序。先跑红，再在 refresh 成功路径统一消费 pendingRestore。新用例不能证明前次偶发失败一定来自同一路径；同时改正 FLOW-12 在初始加载尚未结束时直接覆盖会话存储的输入竞态，保留页签恢复断言。无需新增依赖：沿用已有状态与故障注入能力即可。

新回归在首次修正后进一步暴露：失败启动期间默认页签会被主应用保存；重试虽已恢复界面，但若不通知快照写者，下一次刷新仍读到默认值。因此消费 pendingRestore 后需沿既有 notifyState 通道同步会话快照，不能只修当前 DOM。
