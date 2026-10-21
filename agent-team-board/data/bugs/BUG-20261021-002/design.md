# 设计 — BUG-20261021-002 需求详情刷新后筛选和搜索恢复但详情内容被空态覆盖

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260910-001（app 场景点击 Cmd+R 刷新后，需要回到刷新前的界面；`atb list` 核验存在、状态 done）
- 归因依据：详情抽屉随刷新重开由该条目引入——`actions/board.mjs` applyViewSnapshot 抽屉段
  （「条目仍存活才重开…activateDrawerTab 回落」）与 `actions/app.mjs` boot 的
  「REQ-20260910-001：Cmd+R 刷新回到刷新前——首轮数据到位后应用本项目会话快照」注释均标注该单；
  REQ-20260910-001 README 验收第 2 点明确「刷新前打开了某条目则重新打开同一条目，并回到刷新前页签」。
  快照引入前 boot 末尾无条件 `renderDrawerEmpty()` 是正确的初始空态（彼时抽屉必为空）；快照引入
  恢复抽屉后该调用未加守卫，覆盖恢复结果。`git log -S` 仅命中巨型 squash 合并提交（6f2ead6 /
  df891bd），无法按单提交归因，故以代码内条目标注 + README 验收口径 + `atb list` 核验收口。

## 根因分析

boot 时序（`actions/app.mjs`）：

1. `await poll()` 首轮数据到位；
2. `await applyViewSnapshot(...)`（`actions/board.mjs`）——快照含存活抽屉条目时
   `await openDrawer(id)`：`refreshDrawer` 拉取详情落定 `drawer.itemJson` 签名并
   `renderDrawer()` 渲染 DOM，随后 `activateDrawerTab(tab)` 恢复文档页签；
3. boot 无条件执行 `renderDrawerEmpty()`——把已恢复的抽屉 DOM 整体覆盖为空态引导
   （「选择左侧列表中的条目查看详情」），但 `state.drawer` 仍持有条目与 `itemJson` 签名；
4. 此后轮询 `refreshDrawer` 按签名剪枝（`JSON.stringify(item) === drawer.itemJson` 直接
   return），DOM 永不复绘——筛选与搜索恢复正常（各自独立链路），唯独详情停留空态。

即：快照恢复链路（REQ-20260910-001）与 boot 既有初始空态渲染叠加冲突，后者胜出且签名剪枝
封死了自愈路径。SC-REQ-DETAIL-07 断言 `#drawer h2` 不存在正是该覆盖的直接证据。

## 方案

最小守卫：boot 中初始空态渲染改为条件执行——快照恢复抽屉成功（`state.drawer.id` 非空）时
跳过 `renderDrawerEmpty()`，保留恢复结果；无快照 / 抽屉条目已删（applyViewSnapshot 静默
跳过重开）/ 详情读取失败（refreshDrawer 异常路径 closeDrawer 已自行渲染空态）时照旧渲染
初始空态引导。签名剪枝机制本身不动（其避免轮询打断抽屉内输入的既有价值保留）。

实施记录（2026-10-22，zcode-batch-110-4）：

- `scripts/web/actions/app.mjs` boot：`renderDrawerEmpty()` → `if (!state.drawer.id)
  renderDrawerEmpty()`，附 BUG-20261021-002 注释说明守卫原因。
- 回归用例 SC-REQ-DETAIL-07（`scripts/tests/blackbox/requirements/
  requirements-detail.test.mjs`，REQ-20261021-001 保留的正确预期）：标题断言定位器由
  `#drawer h2` 收窄为 `#drawer .drawer-head h2`——修复后说明页签文档正文内的
  `data-doc-kind="heading"` h2（「描述」「验收标准」）与标题 h2 同时存在，原定位器严格模式
  下命中 3 元素；预期语义不变（抽屉标题必须等于条目标题），修复前该断言仍因标题缺失而红。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

自研理由：无合适库——修复为 boot 一处条件守卫（一行），属本项目自有启动时序问题，引入库成本高于自研；未引入开源库，不创建 licenses.md。

## 风险与边界

- 恢复失败各路径均仍到达空态：无抽屉快照 → applyViewSnapshot 不开抽屉，`state.drawer.id`
  为空 → 照常渲染空态；快照条目已删 → 同上（board.mjs 存活校验静默跳过）；详情请求失败 →
  refreshDrawer 异常路径 toast + closeDrawer 自行渲染空态，boot 守卫下不会重复覆盖。
- 窄屏（overlay 模式）刷新后抽屉直接滑出属 openDrawer 既有行为，与本守卫无交互变化。
- 深链 view 优先级（REQ-20260910-001）不变：快照恢复抽屉后 setView(深链模块) 照旧隐藏需求
  视图，抽屉 DOM 随视图切换保留，回需求模块即见恢复的详情。
- 签名剪枝不动：轮询不再覆盖用户正在查看/输入的抽屉内容，既有语义完全保留。
