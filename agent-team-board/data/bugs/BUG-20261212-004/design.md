# 设计 — BUG-20261212-004 标准模式和 beta 模式的项目列表互相独立，当前在标准模式中还能看到 agent-team-board 的项目，但是切换过去界面很多地方报错

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261211-002（编号经条目目录 `data/bugs/BUG-20261211-002/` 与提交历史核验，真实存在：`git log --all` 含该单 test/fix/doc 提交）。

该单确立了「默认模式只列出非 agent-team-board 项目」的口径（其 EXPECT-03 / EXPECT-05），但实现只覆盖了两处下发通道：`scripts/server.mjs` 的 `/api/health` `projects`（`f_visibleProjectsByMode`）与默认项目解析（`f_defaultProjectRoot`）。同一能力（向前端提供项目列表）的其余使用点没有同步同一口径，留下本单的三条泄漏通道；这是上一单修复不完整的遗留，不是新功能引入的回归。

## 根因分析

调用链核查（分析轮步骤四：谁下发项目列表、谁消费、同一能力还有哪些使用点）：

**服务端（`scripts/server.mjs`）**——向前端下发项目列表的全部使用点：

| 使用点 | 现状 | 口径 |
| --- | --- | --- |
| `GET /api/health` 的 `projects`（`f_visibleProjectsByMode()`） | 已按模式过滤 | BUG-20261211-002 修复 |
| `f_defaultProjectRoot()`（无参默认项目） | 已按模式过滤 | BUG-20261211-002 修复 |
| `POST /api/register` 响应 `projects`（原样 `f_loadRegistry().projects`） | **未过滤** | 本单 EXPECT-01 |
| `POST /api/init` 响应 `projects`（同上） | **未过滤** | 本单 EXPECT-01 |
| `POST /api/project/remove` 响应 `projects`（同上；`defaultProject` 已走 `f_defaultProjectRoot`） | **未过滤** | 本单 EXPECT-01 |
| `POST /api/project/remove-missing` 响应 `projects`（同上） | **未过滤** | 本单 EXPECT-01 |
| `POST /api/project/scan` 响应 `rows` 与 `defaultProject`（`reg.projects` 原样 map） | **未过滤** | 本单 EXPECT-01 |
| `GET /api/batch/global` 全局任务聚合 | 只读监控、无切换入口，非「项目列表」 | 不在本单范围（未覆盖范围说明） |

**前端（`scripts/web/actions/project.mjs`、`scripts/web/app.js`）**——消费下发列表的使用点：

- `f_applyProjectList(components, r.projects)` 把导入（`f_importProject`）、初始化（`f_initProject`）、移出（`f_removeProjectFromList`）、批量移出（`f_removeMissingDirectories`）四个业务路径的响应列表写进 `state.projects`；`f_refreshProjectRegistry`（boot 首帧与切换）写 `/api/health` 列表。`state.projects` 是顶栏下拉框（`f_renderProjectSel`）与管理项目面板行列表（`f_renderProjPanelList`）的唯一展示来源——管理接口响应未过滤，agent-team-board 项目在任一管理操作后「回现」。
- 切换落位不校验目标：下拉框选择与面板「切换」按钮（`switchProjectFromPanel`）都直接 `f_switchProject(next)`；落位后所有数据请求带 `?project=<目标>`，默认模式下指向 agent-team-board 项目的请求被 `lib/project-resolve.mjs` 的 `i_assertProjectAllowedByMode` 统一 400（「默认模式不支持导入 agent-team-board 项目…」）——大面积报错的直接来源。
- 启动定位不校验记忆值：`f_createProjectBootActions().resolveInitialProject` 按「URL 深链 > localStorage `atb.project` > health.defaultProject」取值；记忆值指向被过滤项目时直接落位，且经 `rememberProjectChoice(state.project)` 原样写回——报错跨刷新持续。首页无深链时从「列表回现」到「记忆落位」形成闭环。

结论：根因是「默认模式项目列表过滤」这一口径只落在了健康接口一处，管理接口响应与前端启动定位两处使用点未同步；前端两条切换路径又缺乏「目标必须在可见列表内」的兜底。

## 方案

**开源选型（REQ-20260909-015）**：本单是既有代码的口径统一，不引入任何新库，无需 licenses.md。

开发方向建议（分析侧不定实现，开发可按同样验收口径调整）：

1. **服务端统一下发口径**：`/api/register`、`/api/init`、`/api/project/remove`、`/api/project/remove-missing` 响应中的 `projects` 改经既有 `f_visibleProjectsByMode()`；`/api/project/scan` 的 `rows` 只映射可见项目、`defaultProject` 改用既有 `f_defaultProjectRoot()`（或同口径只读值，保持「纯读取、不播种」的既有注释语义）。注册表文件读写路径零改动。
2. **前端启动定位校验**：`resolveInitialProject` 对「上次选择」记忆值按当次健康载荷的可见列表校验，不属可见列表时回退 `health.defaultProject`（无则 null 走既有空态）；落位后记忆写回值即回退值，报错不再跨刷新持续。
3. **不改**：模式闸门与深链拒绝（`lib/project-resolve.mjs` 既有判定与文案）、beta 模式全部行为、全局任务面板、空态引导形态。

验收口径见 README EXPECT-01～04 与 test-cases.md 登记的红灯用例（5 例：API 3 例 + 页面 2 例）。

## 风险与边界

- **过滤只作用于下发结果**：默认看板管理面板将看不到注册表里的 agent-team-board 项目（无法在默认看板移出它）；到 beta 看板管理。切换回 beta 后全部项目照常列出——注册表 `projects` / `removed` 不被过滤改动。
- **深链显式意图不在前端校验范围**：URL 深链指向 agent-team-board 项目仍由服务端 400 拒绝并给明确文案（既有设计）；页面级对深链被拒的呈现沿用现状。
- **扫描面板语义**：`/api/project/scan` 的 `summary.total` 随 `rows` 过滤后只计可见项目；「批量移出失效目录」的候选与确认仍以响应数据为准，过滤不影响其正确性（失效的普通项目照常识别与移出）。
- **既有用例**：断言管理接口的既有用例前置注册表均只含普通项目（过滤为空操作），断言对象是注册表文件与请求计数，不受影响；BUG-20261211-002 既有用例（下发过滤、拒绝文案、beta 全列）与本单口径一致，实现后必须保持全绿，转红即回归。

## 实施记录（2026-12-13 开发轮，bug-20261212-004 / run-20261213-1012）

引入来源核实：BUG-20261211-002 真实存在——本工作区 `git log --all` 含该单 7 个提交（fix / test / doc 等），沿用分析轮归因；README 头部「- 引入来源：」行与上文「引入来源（源单）」节一致，未改动。

按「方案」三条落地，注册表文件读写路径零改动（过滤只作用于下发结果）：

1. **服务端统一下发口径**（`scripts/server.mjs`）：`/api/register`、`/api/init`、`/api/project/remove`、`/api/project/remove-missing` 四个接口响应中的 `projects` 由 `f_loadRegistry().projects`（原样全量）改经既有 `f_visibleProjectsByMode()`；`/api/project/scan` 的 `rows` 改为只映射可见项目、`summary` 随可见口径计数，`defaultProject` 改取可见列表首项（`visible[0] ?? null`）。scan 不直接调 `f_defaultProjectRoot()`——该函数在注册表空时会播种写注册表，取可见首项保持「纯读取、不触发空表播种」的既有只读语义，且与 `/api/health` 同口径（beta 原样全列，默认模式不含 agent-team-board 项目）。
2. **前端启动定位校验**（`scripts/web/actions/project.mjs` 的 `resolveInitialProject`）：URL 深链仍不做校验（显式意图走服务端既有 400 拒绝口径）；「上次选择」记忆按当次健康载荷的可见列表（`health.projects`）校验，记忆项不在列表时回退 `health.defaultProject`（无则 null 走既有「暂无项目」空态）；健康载荷缺失（拉取失败）时无从校验，沿用既有回退链。boot 落位后 `rememberProjectChoice(state.project)` 写回的即回退值——报错不再跨刷新持续，`app.mjs` 调用点无需改动。
3. **不改**：模式闸门与深链拒绝（`lib/project-resolve.mjs` 既有判定与文案）、beta 模式全部行为、全局任务面板、空态引导形态。

无新增用例（分析轮登记的 5 例全部沿用）、无新增依赖，未发现 litenvi 能力缺口。
