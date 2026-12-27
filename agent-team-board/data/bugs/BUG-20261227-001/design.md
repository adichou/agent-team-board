# 设计 — BUG-20261227-001 dev 根目录残留误提交的 Swift 探测夹具 tmp-probe-pkg/（无任何代码引用，将随 2.0.3 进入源码历史）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

**引入来源：BUG-20261222-012**（收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配；已经 `atb show BUG-20261222-012` 核验真实存在，当前状态 merged）。

引入路径（已在工作区基线 `62dfe6e6f` 上用 git 实测核实）：

1. BUG-20261222-012 修复「收口零匹配确认按目标首个文件查展示名」时，为了复现 Swift Testing 的 `@Test` 标题展示名行为，在仓库根手工搭了一个最小 SwiftPM 探测包 `tmp-probe-pkg/`（`Package.swift` 声明 `DemoSwift` 包，依赖指向占位地址 `https://example.com/litenvi/litenvi-swift.git`；`Tests/Library/LiteUITests/` 下两个 Swift Testing 样例文件，分别覆盖 `@Suite` 序列化套件与 `@Test("标题")` 单方法的展示名形态）。
2. 排查结论落进 `scripts/lib/worktree-verification.mjs` 的修复；探测夹具留在仓库根没有删。
3. 收口自动提交 `d4fe8a391`（2026-12-23 06:59:49 +0800，主题带 BUG-20261222-012 单号）把工作分支相对 dev 的最终差异整体收编，夹具 3 个文件随修复一起进了 dev（`git show --stat d4fe8a391`：worktree-verification.mjs +22/-7、tmp-probe-pkg/ 三个新文件 +27）。

## 根因分析

（四道固定检查步骤四：从收口链路定位根因，并把同能力其他使用点核对一遍。）

1. **直接根因——收口提交按「最终差异」整体收编，没有夹具拦截点**：收口提交的改动范围 = 上报时未提交改动快照 + 工作分支相对 base 的最终差异路径（`scripts/lib/worktree.mjs` 的 `f_changedPathsOf` / `f_reportedChangeSet`，`git diff --name-only --no-renames <base> HEAD` 加 `git status --porcelain`）。开发者在仓库根手工创建的任何文件只要没删，收口时都会被当成「本单改动」提交。这是有意设计（保证现场完整收编），代价是仓库根的临时产物没有防线。
2. **过程根因——探测夹具放在了仓库根而不是仓库外的临时目录**：排查 Swift 行为本应在仓库外（或至少加入 `.gitignore`）搭夹具；放在仓库根又恰逢收口整体收编，两者叠加才进历史。
3. **其他使用点核对**：收口链路（worktree.mjs 的快照/差异收集、`i_rootDocDestinationsOf` 的根文档判定）只有一处差异收集实现，发布链路（build-git.mjs）按显式 pathspec 收集，不涉及本问题；仓库里其他 `tmp*` 命名的被跟踪路径为零（`git ls-files | grep -i tmp` 仅命中 tmp-probe-pkg/ 三个文件），不存在第二处同类残留。

## 方案

删除 `tmp-probe-pkg/` 目录（含 `Package.swift`、`Tests/Library/LiteUITests/LiteAppTests.swift`、`Tests/Library/LiteUITests/ViewEndpointHubTests.swift` 共 3 个被跟踪文件），随本单收口提交进 dev，删除以提交留痕。

配套守护（本单分析阶段已落）：新增 `scripts/tests/config/package-bug-20261227-001.test.mjs`，SC-01 断言「检出仓库根不存在 tmp-probe-pkg/」+「`package.json` 的 `files` 白名单不声明 tmp-probe-pkg」——前者是本单新行为的红灯（当前 dev 红灯，删除后转绿），后者把「npm 发布清单不携带夹具」的不变量一并守护，防止后续以加白名单的方式把夹具「转正」。不改 lint 规则、不改 `.gitignore`（不靠忽略掩盖残留，删除才是修复）。

**开源选型（REQ-20260909-015）**：本单只删除误提交目录，不引入任何开源库，无需选型评估，不创建 licenses.md。

## 风险与边界

1. **改动面收敛**：只删 `tmp-probe-pkg/`，不动 `scripts/`、`skills/`、配置与文档；全仓零代码引用（已实测），删除不产生任何行为变化。
2. **发布窗口**：2.0.3 标签尚未打（现有标签仅 v2.0.2），本单合回 dev 后随 2.0.3 发布即干净；不会出现「发布后才发现」的追溯成本。
3. **守护用例的判定口径**：SC-01 按检出树磁盘口径断言（与 `scripts/tests/config/` 既有用例读真实仓库的形态一致）；若有人在检出里本地重建同名目录（未提交），用例也会红——这是有意的卫生语义：探测夹具应放仓库外的临时目录，不放仓库根。
4. **不做的事**：不改写 git 历史（已进历史的 `d4fe8a391` 保持原样，靠前端删除收尾）；不加 `tmp-*` 通配忽略或禁令（避免过度约束，定点断言足够且不误伤）。
