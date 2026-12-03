# 设计 — BUG-20261204-002 AI 分析 loop 人工终止后无法再开新一轮：终止标记没有清除入口，已接受条目进不了分析

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-012（已核验存在：`node scripts/atb.mjs show REQ-20261201-012 --json` 返回该条目，状态 in-progress，标题「去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态」）。
- 归因依据：该需求把 AI 开发与 AI 分析都改造成实时 loop，分析侧的终止机制（写标记的 i_abortRefineLoop、面板接口 /api/refine/abort、领取时的拒绝）由其功能提交 26c602fe 引入（`git log -S i_abortRefineLoop -- scripts/lib/refine-store.mjs` 定位）。但它只给**开发侧**补了「开新一轮清终止标记」：POST /api/batch/create 会调用 i_loopReset 写入 aborted: false（scripts/server.mjs 约 2938–2946，scripts/lib/batch.mjs 约 864 行），面板用例 SC-14 / SC-15 也只守了开发侧；**分析侧同位置的 POST /api/refine/create 没有对称的清除调用**（scripts/server.mjs 约 3073 行），终止标记从此没有任何代码路径可以写回 false。

## 根因分析

一句话：终止开关只有「开」，没有「关」。

1. **写 true 的地方**：scripts/lib/refine-store.mjs 约 1318 行 i_abortRefineLoop（面板「终止本轮」与 CLI 共用）——写入 aborted: true 和 abortedAt。这是全仓唯一把分析 loop 终止标记置为 true 的位置。
2. **被标记拦截的地方**：约 1394 行 i_nextRefineItemLoop 在 1400–1403 行见到 aborted 就直接返回 stop: aborted（「任务已终止：不再派发后续项」），不领取任何条目；约 1356 行 i_checkRefineLoop 在终止时报 status: aborted、nextAction: stop。
3. **写回 false 的地方**：不存在。refine-store.mjs 全文没有任何代码把 aborted 置回 false；false 只出现在两处「非清除」位置——约 1309 行读盘缺省值（loop.json 文件不存在时当作未终止）和约 1568 行在途简报里的展示字段。
4. **面板「开始」不碰标记**：POST /api/refine/create（scripts/server.mjs 约 3073 行）只检查可完善候选是否为空、返回调度提示词，完全不写 runtime/refine/loop.json——所以「开始」名义上返回 200 成功，实际新一轮的第一个领取就被标记拦死。
5. **两侧不对称**：开发侧开新一轮时有 i_loopReset 清标记（batch.mjs 约 864 行、server.mjs 约 2946 行调用），分析侧缺同一动作。
6. **为什么不会自愈**：终止后 check / next 一律报 stop / aborted，上一轮遗留的后台子代理不会自行恢复派发；在途回执路径不读终止标记所以照常收尾。于是除了人工删改 runtime/refine/loop.json，没有任何解除路径——这正是本 Bug 的现象。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

### 修复方案

本缺陷是单侧遗漏的自有逻辑，无可复用的开源库（自研理由：修复对象是本项目内部的 loop 状态字段，改动就是在既有读写函数旁补一个对称的重置函数）。

一句话：把「清除终止标记」放在面板「开始 AI 分析 loop」的接口里——POST /api/refine/create 在存在可完善候选、确定要开出新一轮时，调用一个新的 i_resetRefineLoop 清除标记，再返回 200 与调度提示词。

**清除点选择及理由：**

1. **为什么选 /api/refine/create**：它是面板「开始」按钮唯一调用的接口（scripts/web/actions/tasks.mjs 约 34、169 行），语义就是「人工显式开新一轮」。终止是人工动作，解除终止也必须由人工动作完成。放在这里与开发侧 POST /api/batch/create 的 i_loopReset 位置和顺序完全对称（开发侧先拦截队列空、再重置标记），行为可直接对齐 REQ-20261201-012 的 SC-14 / SC-15 口径。
2. **为什么不能放在 refine next 里清**：atb refine next 是子代理在后台自动调用的领取动作，不是人工操作。终止后上一轮遗留的后台子代理还会继续跑 check / next；如果 next 发现有候选就自己把 aborted 清掉并继续领取，等于后台残留调度把刚被人工终止的轮次自动复活——「终止后不再派发、等人工确认再继续」的语义就失效了。所以标记的清除只能挂在人工显式动作（面板「开始」）上。
3. **无候选时的顺序（设计决定）**：保留现有拦截在前——可完善候选为空时照旧报「当前没有可完善候选：已接受条目均已完善（或尚无已接受条目）」并直接报错返回、**不清除标记**；只有真正开出新一轮（候选非空、走到返回 200）才清。理由：报错说明没有开出新一轮，此时悄悄解除人工终止会让「已终止」状态凭空消失；开发侧同位置也是先拦截后重置，保持一致。

**实现落点（供开发参考，本阶段不改代码）：**

- scripts/lib/refine-store.mjs：新增 i_resetRefineLoop，写入形态对齐开发侧 batch.mjs 约 864 行的 i_loopReset——写 { version: 1, aborted: false, startedAt: 当前时间 }，abortedAt 一并移除。
- scripts/server.mjs：POST /api/refine/create 在候选非空校验通过后、返回 200 前调用 i_resetRefineLoop；候选为空的报错分支保持现状。
- i_checkRefineLoop 与 i_nextRefineItemLoop 不改：标记清掉后它们自然回 idle / running 与正常领取。

## 风险与边界

- **在途未收尾也允许再开**：对齐开发侧 SC-14（在途未收尾仍可再点「开始」）。重置只写 loop.json 的终止字段与 startedAt，不改在途运行记录、不动实施锁；在途回执路径不读终止标记，行为不变（回归用例 C06 守住）。
- **不会误伤「终止」本身**：未点「开始」时 next 仍拒绝、check 仍报 aborted（用例 C05 守住）；无候选报错不清标记（用例 C04 守住）。
- **存量数据无需迁移**：当前 runtime/refine/loop.json 里遗留的 aborted: true 不需要手工处理，修复上线后点「开始」即可解除；loop.json 文件不存在时读盘缺省即「未终止」，重置只是把文件写回缺省形态，无版本问题。
- **手工恢复手段不受影响**：直接删改 runtime/refine/loop.json 的旧应急办法仍然可用。
