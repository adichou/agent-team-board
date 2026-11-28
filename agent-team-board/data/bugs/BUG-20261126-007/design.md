# 设计 — BUG-20261126-007 工作区目录场景，详情页面无法正确显示界面设计 tab

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261125-005（独立工作区的详情视图，经 `atb list` 核验真实存在）。该需求让「说明」等文档读取按数据源切换（`?source=worktree`），并在详情载荷里带上工作区条目目录的 `worktree.docs`，但没有同步扩展 REQ-20261107-003 引入的「界面演示」页签：`uiDemo` 显隐标记仍恒取看板目录，`demo-embed` 内嵌路由也不支持工作区数据源。两个已合回需求的组合缝隙暴露本 Bug。

## 根因分析

三处独立代码都只认看板目录，共同造成三种现象：

1. `scripts/lib/core.mjs` `i_getItemDetail`：`detail.uiDemo = i_hasItemUiDemo(dir)` 的 `dir` 恒为看板条目目录（`i_resolveItemDir(dataDir, id)`），工作区条目目录从未判定 → 现象 1（工作区有演示页签丢失）与现象 3（看板有演示页签不该显示却显示）的显隐失真。
2. `scripts/web/actions/items.mjs` `f_drawerDocTabs`：`licenses.md` 页签已按 `worktree ? it.worktree?.docs : it.docs` 切换，`it.uiDemo` 却不区分视图 → 前端显隐同样失真。
3. `scripts/lib/demo-embed-routes.mjs` `i_handleDemoEmbedApiRoutes` 与 `scripts/web/actions/items.mjs` 的 `f_uiDemoEmbedUrl` / `f_probeUiDemoEmbed` / `loadUiDemoFrame`：iframe 地址固定为 `/api/item/:id/demo-embed/ui-demo.html`，服务端用 `i_resolveItemDir(board, id).dir` 恒读看板目录，没有类似文档路由 `?source=worktree` 的数据源参数 → 现象 2（内容取错目录）。

对照：同详情页的 `test-report.md` / `README.md` 已按 `wtDrawerSourceOf` 传 `source=worktree` 读取工作区内容（server.mjs 文档路由），本 Bug 即「界面演示」页签漏掉了同一套数据源切换。

## 方案

沿用 REQ-20261125-005 已有的数据源切换模式，把「界面演示」页签补进同一口径（总原则：显隐与内容都按当前查看目录判定）：

1. **详情载荷**（`core.mjs i_getItemDetail`）：工作区有效时额外判定 `detail.worktree.uiDemo = i_hasItemUiDemo(worktreeDir)`（复用既有 `worktreeDir` 计算路径），看板目录的 `detail.uiDemo` 语义不变。
2. **页签序列**（`items.mjs f_drawerDocTabs`）：`const demo = worktree ? it.worktree?.uiDemo : it.uiDemo`，按当前视图取标记决定是否插入 `ui-demo`；`f_drawerTabValid` 走同一函数自然生效，失效页签回落沿用 `normalizeDrawerTab` 现有规则（`ui-demo` 失效回落「说明」）。
3. **内嵌路由**（`demo-embed-routes.mjs`）：支持 `?source=worktree`——对齐 server.mjs 文档路由守卫：工作区记录缺失或目录失效回 `409 {error: 工作区目录无效…}`；工作区条目目录内文件缺失回 `404 {error: 工作区中未找到：…}`；其余守卫链（文件名白名单、realpath 圈定、2MB 上限、CSP）不变。
4. **前端装载**（`items.mjs`）：`f_uiDemoEmbedUrl` / `f_probeUiDemoEmbed` 增加数据源参数（追加 `?source=worktree` 查询串）；`loadUiDemoFrame` 用 `wtDrawerSourceOf(drawer.id)` 取当前数据源传入；`refreshDrawer` 对 `ui-demo` 页签的重建路径自动携带新数据源，无需额外改动。

**开源选型（REQ-20260909-015）**：本单为既有产品行为的口径修正，全部落在项目自有模块与既有 litenvi-node 门面上，未引入新的第三方依赖——无成熟开源库对应「看板条目工作区视图」这类业务行为，复用 REQ-20261125-005 已验证的切换模式比引入依赖成本更低；不创建 licenses.md。

## 风险与边界

- **不改既有无工作区行为**：没有工作区记录的条目仍恒按看板目录判定（载荷不带 `worktree.uiDemo`，前端回落看板标记），REQ-20261107-003 的存量用例（页签显隐矩阵、内嵌交互、失败重试、删除回落）不受影响，属护栏范围。
- **数据源切换瞬间的页签态**：切换视图后当前页签失效时依赖 `normalizeDrawerTab` 回落「说明」，需确认切换路径会触发重校验（`renderDrawer` → `normalizeDrawerTab` 已覆盖）；若实测出现残留 iframe，补切换时的视图重置，不扩规格。
- **安全边界不变**：工作区路径计算沿用 `i_worktreeItemDirOf`（仓库根相对路径拼接）+ realpath 圈定，不引入新的路径穿越面；`409/404` 错误形态与文档路由一致，前端失败态直接复用既有 `showUiDemoFailed` 与重试。
- **待确认**：线上受影响版本与发现渠道登记时未提供；本设计仅按 dev 分支现状（2026-11-27）归因。

## 实施记录（2026-11-27 开发）

四处改动全部按「方案」落地，另有下节「SC-WTDEMO-03 用例前置问题」需分析修订一条用例。

**已落地改动**：

1. `scripts/lib/core.mjs` `i_getItemDetail`：工作区有效时补 `detail.worktree.uiDemo = i_hasItemUiDemo(worktreeDir)`，看板目录 `detail.uiDemo` 语义不变。
2. `scripts/web/actions/items.mjs` `f_drawerDocTabs`：`const demo = worktree ? it.worktree?.uiDemo : it.uiDemo`，页签显隐按当前视图取标记；`f_drawerTabValid` / `i_normalizeDrawerTab` 原本就透传 worktree 标志并带 `ui-demo` 失效回落「说明」，切换视图的页签回落自动生效，无需改动。
3. `scripts/lib/demo-embed-routes.mjs` `i_handleDemoEmbedApiRoutes`：支持 `?source=worktree`——工作区记录缺失或目录失效回 `409 {error: 工作区目录无效：…}`；工作区内文件缺失（含工作区条目目录整个缺位）回 `404 {error: 工作区中未找到：…}`，不回落看板目录；其余守卫链（文件名白名单、realpath 圈定、2MB 上限、CSP、错误双形态）不变；`source` 缺省或其他值仍按看板目录取。
4. `scripts/web/actions/items.mjs` `f_uiDemoEmbedUrl` / `f_probeUiDemoEmbed` 增加可选 `source` 参数（追加 `?source=worktree`，`i_apiUrl` 对已带查询串的路径自动改用 `&` 拼 project）；`loadUiDemoFrame` 用 `wtDrawerSourceOf(drawer.id)` 取当前数据源，按视图取显隐标记并传入预检与装载地址；`refreshDrawer` / 页签重建 / 重试按钮都走 `loadUiDemoFrame`，自动携带新数据源。

**新增路由级守卫用例**（依据本文件「方案」与 test-cases.md「未覆盖范围」的授权）：`scripts/tests/ui/requirements/wt-ui-demo-embed-routes-bug-20261126-007.test.mjs` 三条——SC-WTDEMO-04 记录缺失/目录失效 409（含错误双形态与不带 source 对照）、SC-WTDEMO-05 工作区文件缺失 404 不顶替（含条目目录缺位形态）、SC-WTDEMO-06 工作区有演示装载工作区版本（双数据源互不顶替 + 安全头同口径）。

**验证结果（2026-11-27，本工作区）**：

- 页面红灯三条：SC-WTDEMO-01、SC-WTDEMO-02 转绿；SC-WTDEMO-03 仍红——**红灯原因是用例自身前置失真**，见下节，不是业务实现缺陷。
- 新增路由守卫三条：SC-WTDEMO-04/05/06 全部通过。
- 护栏四文件 36 条全部通过（`req-ui-demo-embed-tab` / `req-ui-demo-embed-routes` / `drawer-tabs-row` / `worktree-drawer-req-20261125-005`），无工作区条目行为无回归。
- `npm run lint`（eslint --max-warnings 0）通过。
- `npm test` 全量回归（交回分析前执行）：919 条中 879 过、40 失败。40 条里 1 条是本单 SC-WTDEMO-03（上节已归因用例前置失真）；其余 39 条与本单无关——在同一工作区检出 dev 基线提交 `4cb2322d`（不含本单改动）的临时工作区里复跑同样的 10 个失败文件，失败名单与本单改动后逐一相同（case-registration-req-20261125-004、build-beta-*、test-change-details / test-changes、tasks 区 browser-timer / confirms / dispatch / tasks / worktree-records 等），即这 39 条是 dev 现状存量失败，非本单引入。全量收口复验随用例修订复工后执行。

## SC-WTDEMO-03 用例前置问题（开发发现，交回分析修订）

**现象**：业务修复落地后（SC-WTDEMO-01/02 转绿证明载荷、页签与数据源链路全部生效），SC-WTDEMO-03 仍断言失败「工作区目录无演示文件时不应显示界面演示页签」，页签序列含 `ui-demo`。

**根因在用例夹具，不在业务实现**：测试基座 `i_openBoard` 的执行顺序是先跑用例 `seed` 回调、再执行 `i_seedGitRepository`（`scripts/tests/lib/lite-board.mjs`）——播种进看板条目目录的 `ui-demo.html` 会被提交进 dev 基线（`.gitignore` 只忽略 `agent-team-board/runtime/`）。认领经真实 `git worktree add` 检出（`scripts/lib/worktree.mjs` `i_ensureWorktreeForClaim`），工作区条目目录因此**继承**了看板目录的演示文件。用例前置写的「工作区检出不含未提交文件」在该基座下不成立：此时工作区条目目录**有** `ui-demo.html`，按本单总原则（显隐按当前查看目录判定）页签显示恰是正确行为，任何符合规格的实现都无法让该用例转绿。

**修订建议**（供分析参考，未动已确认用例）：保持场景意图「工作区无演示」不变，把夹具改为认领创建工作区后用 `liteFs.rmSync` 删除工作区条目目录里的 `ui-demo.html`（与 SC-WTDEMO-01/02 用 `liteFs` 直写工作区目录同一形态）；「切回后恢复」断言不变。

**复分析结果（2026-11-28）**：修订 SC-WTDEMO-03，认领后删除工作区内继承的演示文件并核对两个目录的实际文件状态，保留原页面断言。相关 6 条用例均通过，业务代码沿用停放工作区中的修复。
