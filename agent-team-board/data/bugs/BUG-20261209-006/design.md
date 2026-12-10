# 设计 — BUG-20261209-006 已在旧版本发布的条目挡住新版本合并：它从未入选的提交既加不进计划，又被报成缺少前置

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261208-003（合并冲突时查找依赖，引入「归属现存条目、未入选的提交不自动纳入，报缺少前置提交并提示加入版本计划」）。从那时起这个提示在“条目已纳入旧版本”的场景下就不可执行；BUG-20261208-004 把候选范围扩大后才稳定触发。

## 根因分析

两条规则各自合理，合在一起成了死局（2026-12-09 读代码确认）：

1. **依赖查找**（`scripts/lib/build-git.mjs`，`i_mergeIsolatedIntoMain`）：无主候选用尽时，归属现存条目、未入选的提交被报成「缺少前置提交」，并提示「请把该提交加入版本计划后重试」。
2. **版本计划的条目占用**（`scripts/lib/build-store.mjs`，`i_assertNotOccupied`）：任意条目已被其他版本计划占用时，`addItems` 拒绝，报「已纳入版本 X，不可重复纳入」。占用只看条目，不看提交。

现场核实：REQ-20260907-001 在 1.0.0（BLD-20260927-001）的计划里，选的提交是 `6f2ead60`；`7fa6ea02` 的主题挂着同一个单号，不在 1.0.1、2.0.0 的任何计划里，也不是 main 的祖先、main 上没有它的重放副本。`fd86c4f2` 与它共同改过 `scripts/state-guard.mjs`。

## 方案

2026-12-09 用户选定方案 A。规则全文见 README 的 EXPECT-02。

- **判定位置**：`scripts/lib/build-git.mjs` 的 `i_mergeIsolatedIntoMain` 依赖查找循环。现在对归属现存条目的候选一律记为 `blocker`；改为先判断是否满足 EXPECT-02 的四个条件，满足的进无主候选同一条纳入路径，不满足的才留在 `blocker`。
- **需要的新输入**：合并函数要拿到“哪些条目已纳入过已合并或已发布的版本”。`i_occupiedItemMap`（`scripts/lib/build-store.mjs`）已经有“条目 → 版本”的映射，但不带版本状态，需要在服务端调用处（`scripts/server.mjs` 的合并接口）读出版本状态后传入，或扩展该函数返回状态。取哪一种由开发时按改动面小的定。
- **归属记录**：`depsIncluded` 的行新增一种 `origin`（已发布条目），带条目号和原版本编号；前端的归属徽标加对应的一种，中英文同步。
- **不改的部分**：条目占用规则（一个条目不重复纳入两个版本）不动；没有改过冲突文件的现存条目提交仍然不点名（BUG-20261209-005 已修）。

放弃的两个方案（留档）：方案 B 给已发布条目开“补入提交”的界面入口，改动大；方案 C 每次人工重放并补证据，不可持续。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。本单未引入新的开源库（改动全部落在既有自研模块内，无新增依赖），不创建 licenses.md。

## 开发实现留痕（2026-12-09，开发轮按方案 A 完成）

实现落在六个文件，用户可见的变化是：合并停住的场景里，归属「已发布条目」的漏选提交会被自动纳入并在纳入清单标明条目号与原版本；报错不再引导做不到的操作；界面徽标新增一种并中英文同步。

- **判定与纳入路径（`scripts/lib/build-git.mjs` 的 `i_mergeIsolatedIntoMain`）**：依赖查找循环里归属现存条目的候选先判 EXPECT-02 四条件——(1) has-item 已满足；(2) 条目已纳入已合并/已发布版本（新入参 `occupiedItems`）；(3) 改过本次冲突文件或改名前旧路径（沿用 BUG-20261209-005 的 `touchedConflict` 口径）；(4) 非 main 祖先且无在 main 的重放副本（既有 filter 已排除）。满足的进无主代码提交同一条纳入路径，候选数组统一为 `{ hash, subject, files, origin, ticket?, releasedIn? }` 元素（保持祖先序，两类提交混排不错位），depsIncluded 记 `origin='released-item'` 附 ticket 与 releasedIn；不满足的才留作 blocker。
- **报错文案（EXPECT-01）**：blocker 条目在占用映射中存在时，报错改为「其条目 <P> 已纳入版本 <X>，不能重复纳入，不自动纳入」并去掉「请把该提交加入版本计划后重试」引导；条目未纳入任何版本时维持原指引（照提示可加入）。未纳入与已纳入两个分支都有用例护栏（SC-04 / SC-01）。
- **占用映射（`scripts/server.mjs` 合并接口）**：按 design「服务端读出后传入」的选项，遍历全部版本计划（含当前版本，EXPECT-02 条件 2「当前版本或其他版本都算」）构建 `Map<条目号, { versionId, released }>`，`released = status==='merged' || i_isReleased(v, dataDir)`；读取异常降级为 null（合并层从严不自动纳入，不阻塞合并）。`i_occupiedItemMap` 未改动（它有三个既有消费者，扩展返回值形态改动面更大）。
- **落账透传（`scripts/lib/build-store.mjs` 的 `i_saveMergeDeps`）**：新增 `releasedIn` 字段透传（原实现只保留 hash/subject/origin/ticket/dependedBy/includedAt，新增字段会被丢弃）。落账仍按 hash 去重累积，重试不重复纳入（SC-05 验证）。
- **界面（`scripts/web/build.js` / `scripts/web/actions/build.mjs`）**：`bld-iso-auto` 折叠区块的归属徽标新增「已发布条目 <条目号>（原版本 <版本编号>）」分支（沿用 `bld-iso-doc-tag` 胶囊样式，与已删除条目 / 无单号提交并列）；`mergeScopeModel` 的 autoRows 透传 `releasedIn`。
- **i18n（`scripts/web/i18n.js`）**：EN_DYNAMIC 新增 `'已发布条目 ◇（原版本 ◇）': 'Released item $1 (originally in version $2)'`（两占位插值，反向词典字面量锚点充足）。
- **验证**：本单 6 条用例（SC-01 ~ SC-06）先红后绿——红灯 4 条（SC-01/02/05/06，ERR_ASSERTION，红灯点均为旧「缺少前置提交…请把该提交加入版本计划后重试」文案）、护栏 2 条（SC-03/04 登记即绿）；`npm run lint` 0 错误 0 警告；关联回归 005 / 002 / 004（recover + swallow）/ REQ-20261208-003 / 003 已包含 / build-workflows 共 7 文件 49 条全绿；i18n 两个测试文件 8 条全绿。
- **真实数据预演（EXPECT-05，2026-12-09）**：临时共享克隆（`git clone --no-checkout --shared`）上用工作区合并代码按 server.mjs 口径重放 2.0.0 真实数据（待合并条目 200、误标提交 29、跨计划重放证据 453 行、占用映射 656 条目其中已合并/已发布 437）。结果：不再停在 `da34e5f4`（结果行 ok=true）；`7fa6ea02` 被自动纳入，留账 `origin=released-item, ticket=REQ-20260907-001, releasedIn=BLD-20260927-001, dependedBy=fd86c4f2`，重放证据存在；共重放成功 281 行提交、62 个条目完成（此前模拟估计约 299 提交 / 55 条目，量级一致）；最后停在 `af9e3d59`（REQ-20261031-001，与 main 在 `skills/agent-team-board/SKILL.md`、`skills/litenvi-dev/SKILL.md` 上冲突）——即 BUG-20261209-007 处理的技能文档问题。预演后克隆已删除，真实仓库 main 头（4703ab59fcf512dbe63c0c4bd8b733b172db278f）前后一致。
