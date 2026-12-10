# 设计 — REQ-20261208-003 版本计划合并入 main 时，所选提交依赖的无条目归属提交自动纳入计划一并合入，未被依赖的不纳入

> 由 Agent 在 /dev 开发前补充，人可随时批注。本设计由分析阶段（run-20261208-013234-2575）起草，供开发实现与用例对齐；规格契约以 README「规格」节为准。

## 背景

「合并入 main」现状（REQ-20260920-003 / BUG-20260921-015 / REQ-20260926-002 落定的隔离合并）：

- `scripts/lib/build-git.mjs` `i_mergeIsolatedIntoMain(root, { versionId, versionName, items, replays })`：把（条目 × 提交）展开、`f_replayPairsOrdered` 按 `rev-list --topo-order --reverse` 排出祖先序，提交 hash 去重后逐条 `cherry-pick -x` 重放进临时工作树检出的 main；单条冲突即 `cherry-pick --abort`、报「隔离合并冲突（提交 …；冲突文件：…）」并中止；已在 main 的提交幂等记 `alreadyIncluded`；重放证据 `replays`（original → replayed）随返回落账 `merge.replays`。
- 服务端入口 `scripts/server.mjs` `POST /api/build/version/merge`：`i_assertOnDev`（dev 前置）→ `i_analyzePublishIsolation`（只读分析）→ `i_precheckMerge` → `i_beginMerge`（merging）→ 执行 → `i_finishMerge`（逐条目结果，全过 merged / 有败 failed）→ `i_saveMergeReplays`。
- 合并页 `scripts/web/build.js` `renderMergePane`：隔离分析一行汇总 + `.bld-iso-deps`（源码祖先）/ `.bld-iso-docs`（发布文档祖先）折叠 + 合并按钮 + 失败状态条；UI 模型 `scripts/web/actions/build.mjs` `mergeScopeModel`。
- 版本计划存储 `scripts/lib/build-store.mjs`：版本文件 `version.json`，`items[]`（itemId / commits / mergedAt / mergeError）、`merge{ startedAt, finishedAt, error, baseBranch, replays[], mainSha }`；`i_saveMergeReplays` 按 original 去重累积。

缺口：重放冲突时，被依赖的无条目归属祖先提交（已删除条目 / 无单号）无法进入计划，合并死锁在冲突上；报错也不点名缺失前置。

## 方案

（技术选型、接口设计、影响面）

**总体思路：不做独立的「试重放」预演通道，把判定叠加进现有重放循环。** 现有隔离合并本身就是「在临时工作树里试重放」——冲突即中止。本需求在其冲突分支上增加「依赖判定 + 自动纳入 + 继续重放」：执行到冲突时现场判定、现场纳入、现场继续，判定依据与用户确认的初步设想一致（实际重放冲突 + 改过同一批冲突文件），且天然只有一条执行路径，不引入「预演通过、正式重放又失败」的双通道不一致风险。

### 1. 依赖判定与纳入循环（build-git.mjs）

在 `i_mergeIsolatedIntoMain` 的逐提交重放循环里，把「冲突即中止」扩展为：

1. 冲突时采集冲突文件清单（现有 `git diff --name-only --diff-filter=U`，abort 前读取，现有代码已具备）。
2. 求候选：对该所选提交的未选祖先（`git log <target>..<commit> --name-only`，与 `i_analyzePublishIsolation` 同一读取方式），取**改过任一冲突文件**且尚未重放/纳入的提交；按依赖序（祖先在前）排列。
3. 归属分类（纯函数，可独立单测）：提交主题解析 `/((?:REQ|BUG)-\d{8}-\d{3})/`；编号在当前看板不存在或无编号 → 无条目归属（deleted-item / no-ticket）；编号仍存在 → 有条目归属（范围外，见第 4 步）。看板条目清单由服务端入口读出后作为参数传入（build-git 不直接依赖数据层，维持现有分层）。
4. 无条目归属候选 → 自动纳入：插入重放序列（祖先序保证先于依赖它的提交执行），记入返回值 `depsIncluded`；有条目归属候选 → 不纳入，构造「缺少前置提交」诊断（短 hash + 主题 + 依赖它的所选提交短 hash + 条目号），中止置失败；无任何候选 → 维持现有「隔离合并冲突」报错（与依赖无关的真实冲突）。
5. 纳入的提交重放成功后继续原循环；重试续传时纳入提交同样走 `alreadyIncluded` / `knownReplays` 幂等路径，无需特殊处理。

新增可选参数 `knownItems`（看板现存条目号集合，缺省空集=按无归属处理）；返回值增加 `depsIncluded: [{ hash, subject, origin, ticket?, dependedBy, includedAt }]`。发布文档祖先（`docOnly`）不进候选——`git log --name-only` 已带回文件清单，复用 `f_isReleaseDocCommit` 过滤。

### 2. 留账（build-store.mjs）

新增 `i_saveMergeDeps(dataDir, id, deps)`：与 `i_saveMergeReplays` 同构，按 `hash` 去重合并累积到 `merge.depsIncluded`。服务端在 `/api/build/version/merge` 成功路径上，`(r.replays || []).length` 处并列调用（`itemId` 记 `dep` 的重放行仍走 `i_saveMergeReplays`，使发布创建 `i_create` 的「额外提交」排除清单（`bld.merge.replays` 的 replayed 集合）自动覆盖依赖纳入提交，包含性检验零改动即认可）；失败路径上纳入事实同样落账（已重放成功的纳入提交保留证据，重试续传）。

### 3. 展示（build.js / actions/build.mjs）

`mergeScopeModel` 增加 `autoRows`（读 `v.merge.depsIncluded`，短 hash、徽标文案、dependedBy 短 hash 与其条目号——条目号由 dependedBy 在 `v.items` 反查）；`renderMergePane` 在汇总行后渲染 `details.bld-iso-auto`（同构 `.bld-iso-deps`：summary + ul + 徽标 `.bld-iso-doc-tag` 同款）；无数据不渲染。汇总行文案改写为 README 界面设计节的新口径。新增文案全部在 `scripts/web/i18n.js` 同步中英（BUG-20260912-001 口径，跑 i18n 相关测试）。

### 4. 影响面

- 改动文件预计：`scripts/lib/build-git.mjs`（判定循环 + 归属分类纯函数）、`scripts/lib/build-store.mjs`（`i_saveMergeDeps`）、`scripts/server.mjs`（入口传 `knownItems`、落账）、`scripts/web/build.js`（渲染区块）、`scripts/web/actions/build.mjs`（模型）、`scripts/web/i18n.js`（文案）、`scripts/web/style.css`（徽标复用为主，如需小量样式）。
- 不改动：发布包含性检验 `f_assertItemsIncluded` / `i_create` 的排除逻辑（数据契约使其自动覆盖）、隔离分析 `i_analyzePublishIsolation`（只读口径不变）、`i_beginMerge` / `i_finishMerge` 状态机。

**开源选型（REQ-20260909-015）**：本单不引入新开源库——依赖判定与归属解析是对既有 git CLI 调用链与正则的增量，无可复用的成熟 npm 库（`cherry-pick` 依赖判定无现成轻量库，自研为十几行循环）。无新增依赖，不创建 licenses.md。

## 风险与边界

- **文件重叠是保守启发式**：改过冲突文件即纳入，可能带入实际未被依赖的提交。取向「宁多勿缺」：多带入的提交本就是所选提交的祖先，合入后 main 内容仍是 dev 历史的真实子集，不引入未评审代码；README「待确认」已声明，如需精确判定可改为逐个试探（轮次更多），本版不做。
- **依赖链深度**：纳入提交自身再冲突时按同一规则迭代，理论最坏 O(祖先数) 轮；每轮都有新增纳入才继续，无候选即止，不会死循环（祖先集合有限且单调消耗）。
- **归属解析误判**：主题编号撞号（引用了他单号的提交说明）会把「无单号」误判为「已删除条目」——两者同属无条目归属、判定与纳入行为一致，仅徽标文案差异，风险可接受；编号仍存在的误判会把可自动恢复的合并转为点名失败（安全侧：人工确认后才进 main），不产生错误合入。
- **发布文档祖先不纳入**：仅触及根第一层发布文档的祖先提交即使文件重叠也不随挑选合并纳入，维持 REQ-20260927-004 分类（随「文档合并」步处理）。
- **工作区安全**：全部新增 git 操作发生在既有临时隔离工作树（`worktree add` / `--force` remove 口径不变），不切换、不触碰用户当前工作区；SPEC-07 用例守护。
- **失败现场的部分纳入**：合并失败时已重放成功的纳入提交保留在 main 与账本中（与既有「成功条目保持、重试只补未合并」一致）；报错点名的是**未解决**的缺失前置。

## 实施记录（run-20261208-867，开发 zcode-dev-w8）

方案按第 1～3 节落地：`i_mergeIsolatedIntoMain` 重放循环改可变队列（冲突时现场判定、候选按祖先序原位换入、原提交重试），`i_saveMergeDeps` 留账 `merge.depsIncluded`，服务端传看板现存条目号集合与版本语言集，合并页新增只读折叠区块 `details.bld-iso-auto`（徽标沿用 `.bld-iso-doc-tag`，无纳入不渲染），文案在 `scripts/web/i18n.js` 中英同步。

落地时的一处补充决策（不改变已确认规格的判定口径）：冲突文件清单除既有 `git diff --name-only --diff-filter=U` 外，补解析 cherry-pick 输出的「CONFLICT …Merge conflict in <路径>」行，两处取并集。原因：litenvi lite git 的内存 Git 没有未合并清单模型（`--diff-filter=U` 恒空，是其明示的能力边界），只靠未合并清单会让依赖判定在本项目的 UI 测试环境里拿不到冲突文件、用例无法验证；而 CONFLICT 行是真实 git 冲突时的标准输出，解析它让真实 git 与 lite git 口径一致，未改 litenvi、未在测试侧补造能力。真实 git 下两份清单同源一致，判定仍以「改过冲突文件」为准。

验证（详见 test-report.md）：本单 7 例红灯先行、实现后全绿；lint（改动文件 --max-warnings 0）退出码 0；既有 merge-snapshot / workflows / local-deps / publish / service-contract / i18n 用例零修改保持绿色。
