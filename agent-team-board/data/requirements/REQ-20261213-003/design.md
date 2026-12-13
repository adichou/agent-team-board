# 设计 — REQ-20261213-003 允许条目开发的根目录 Markdown 随独立工作区收口

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

独立工作区收口（`scripts/lib/worktree.mjs`）把工作区改动按 doc / test / 业务三组重新提交后快进合回 dev；仓库根第一层 Markdown 由 `f_isRootLevelDoc` 判定、归入 `rootDocs` 组，不随收口提交，合回后由清理步骤带回主工作区保留为未提交差异（REQ-20260923-002 口径）。本单要给条目一个登记出口：条目 README 用机器标记行列出自己要改的根目录文档，收口时这些文档随 doc 组提交进 dev。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为既有收口逻辑的登记开关，纯仓库内实现，未引入任何新依赖，不创建 licenses.md。

**实现位置与改动**（全部在 `scripts/lib/worktree.mjs`，无独立工作区的运行、分析产出提交与发布文档提交通道不动——`git-flow.mjs` 的 `i_autoCommitForRun` 对根文档的忽略口径保持不变）：

1. `f_registeredRootDocsOf(worktreePath, itemRel)`（新增，文件私有）：读工作区里的条目 README，逐行识别登记标记行——独占一行、行首允许空白、整行形如 `<!-- atb:root-docs 路径… -->`（正文中嵌在句子里写的同形片段不是整行，不算登记）；命中行的路径按空白拆开收集成集合。README 缺失、无法读取或标记行残缺按未登记处理（返回空集），收口不因此失败（README 异常流程）。集合只做整名匹配：登记项里带目录分隔符等非根第一层形态的名字永远不会命中 `f_isRootLevelDoc` 的路径，天然按未登记处理（SPEC-02，如 `docs/notes.md` 维持既有业务归组）。
2. `f_groupChangedPaths(projectRoot, itemId, paths, registeredRootDocs)`（扩展签名，缺省空集）：根第一层文档先查登记集合——命中改入 doc 组随收口提交（SPEC-01，含新增与删除）；未命中的照旧进 rootDocs 带回主工作区（SPEC-02 登记为唯一开关）。
3. 合回主流程 `f_mergeBack`（同步面，atb CLI 收口与 `run autocommit` 重试）与异步孪生 `f_mergeBackAsync`（看板后台确认 / cron 空闲补做）**两体同步维护**：分组前用 `f_registeredRootDocsOf(rec.path, itemRel)` 解析登记（工作区已同步 dev，以最新内容为准），传入分组。登记文档进入 doc 组后自动获得既有合回编排的全部行为，无需新增分支：
   - 冲突检查：doc 组路径会对照主工作区（目标分支检出目录）的未提交改动，同文档冲突即合回失败、现场保留，人工处理后 `atb run autocommit` 重试成功时文档提交照常落实（SPEC-03 冲突边界，SC-05）；
   - 归属边界：分组依据是「上报时未提交改动快照 + 工作分支相对 dev 的最终差异」（`f_reportedChangeSet`），同步自 dev、本单未改的登记文档不在差集里，不会进本单文档提交，也不产生额外空提交（SPEC-03 归属边界与异常流程，SC-04）；
   - 提交与记账：登记文档随 doc 组提交（主题「doc: 标题 单号」）随快进进 dev，写入合回账本，`atb commit log` 可按单号查到（SPEC-01）；清理带回清单（`files`）仍只含 rootDocs 与 returned，登记文档不再被带回主工作区，收口后无未提交遗留。

**两体一致性说明**：分析阶段注明异步孪生 `i_mergeBackAsync` 未单独立例、实现须两体同步维护——本次对分组与登记解析的改动经同一函数（`f_registeredRootDocsOf`、`f_groupChangedPaths`）供两体调用，孪生体内仅各加一行解析传参，无逻辑分叉；既有看板合回用例（deferred-mergeback-server-timer 等）继续兜底。

**测试世界说明**：虚拟 Git（lite-cmd-git）对同一文档双侧修改一律按内容冲突处理，故 SC-04 的 dev 侧改动落在另一份登记文档（GUIDE.md）上，仍验证「同步自 dev 的文档内容不计入本单文档提交」。

## 风险与边界

- 登记为唯一开关：没有标记行的条目行为与现状完全一致（`registeredRootDocs` 为空集，分组逐路径与旧逻辑等价）。
- 收口时登记文档无差异：不在改动差集里，不进提交计划，不产生空提交。
- 重试场景（上次合回在快进前失败）：软重置会撤销上一轮未快进的分组提交，重试按同一登记重新分组重提，不产生重复提交。
- 根目录非 .md 文件、其他条目目录文件、板级共享路径的既有归组与提交行为不受影响（登记匹配以 `f_isRootLevelDoc` 为前提）。

## 实施记录（2026-12-13，开发阶段）

- 红灯基线：`node --test scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` 5 跑 5 红，失败均为 ERR_ASSERTION「dev 应有触及 FEATURES.md 的文档提交」（SC-05 为重试后同款断言），与分析记录一致。
- 实现后：同文件 5 跑 5 绿；`npm run lint` 0 错误 0 警告；护栏用例 worktree-lifecycle-req-20261125-005（69 例）、dev-loop-concurrency-req-20261212-001 与 deferred-mergeback-server-timer-req-20261211-009（合计 7 例）全绿。
- 未新增开发用例，test-cases.md 无需补登记。
