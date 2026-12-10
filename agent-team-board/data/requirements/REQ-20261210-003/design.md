# 设计 — REQ-20261210-003 发布模块挑选条目的范围改为「待测试中已合入」的条目，发布成功后自动把条目置为已完成

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布模块候选现在是「已完成（done）条目」（`scripts/server.mjs` `/api/build/candidates`、创建 / 添加接口的 done 校验、前端 `scripts/web/actions/build.mjs` 的 `doneCandidates`）。条目完成只能人工确认，发布动作（`scripts/lib/build-publish.mjs` `i_start`）不改变条目状态。本需求把候选换成「待测试中已合入」，并在发布成功时自动完成条目。

## 方案

**候选范围（SC-1 / SC-4）**

- 判定输入复用既有事实源，不新造账本：条目状态取 `runtime/status/*.json`（in-progress 且 agentCompletedAt = 待测试）；关联提交取 `scripts/lib/git-flow.mjs` 的提交归属索引（`i_itemCommitStatusIndex` / `i_autoAssociationIndex`，账本核验 ∪ 主题归属）；「已合入」按这些提交逐一 `git merge-base --is-ancestor <commit> refs/heads/dev` 核对（同 build-publish 的条目包含性核验口径，命令失败视为未合入，安全侧不静默放行）。无关联提交视为未合入。
- `GET /api/build/candidates`：过滤条件从 `status === 'done'` 改为「待测试 && 已合入」，占用排除（`i_occupiedItemMap`）与 `commitMeta` / `broadCommits` 装配保持；`totalDone` 语义改为占用过滤前的候选总数（供前端区分两种空态），字段名可顺势更名（前端同步）。
- `POST /api/build/version` 与 `/api/build/version/items`（add）：done 校验换成同口径的范围校验（非待测试、未合入、未上报、占用均 400），校验顺序保持「先存在性 / 占用，再范围」——具体顺序以报错文案可区分为准。
- 前端 `actions/build.mjs`：`doneCandidates` 改为候选范围过滤（服务端已收窄，前端保留一道防御过滤）；面板副标题与两种空态文案更新；「暂无关联提交（仍可纳入版本）」提示随候选必有提交而移除。i18n 中英同步（BUG-20260912-001）。

**发布成功自动完成（SC-3）**

- 挂点：`build-publish.mjs` `i_start` 的 `released` 分支——`i_recordReleaseConfirm` 成功、`f_stepDone(dataDir, id, 'released')` 之后、进入 `npm` 步骤之前。此时 main / dev 已推送成功（前序步骤），满足决定⑤的发布成功判定；重试时 `released` 步为 done 直接越过，自动完成天然幂等（done → done 无操作）。
- 动作：读当前版本计划（`i_readVersion(dataDir, run.bldId)`，按当前清单而非冻结快照），对每个 `itemId` 读状态：仍为 in-progress 才经 `core.mjs` `i_setStatus(dataDir, id, 'done', { by: 'release', note: '发布成功自动完成（版本 <计划号> v<版本号>）' })` 置为 done（走既有 in-progress → done 通路：释放认领锁、关 blocked 批次、历史留痕都随既有实现）；已完成条目不动；非待测试条目与看板缺失条目跳过；单条失败（含待人工决策未答，见 README 待确认项）不回退已发布，逐条原因 console 留痕并在运行记录 `autoDone` 字段汇总（尽力而为，发布成功事实不变）。
- 中断边界：`i_recover` 把「已发布后中断」的运行置失败但不回退确认（既有口径）。置为已发布与自动完成之间的窗口极小；若确有「已发布但条目未完成」残留，重试发布（released 步幂等越过）不补做——恢复补做逻辑待实现时按 `run.steps` 中 released=done 且版本已发布、条目仍待测试的残差补一次自动完成（与 SC-3 同口径），成本可控。

**发布成功判定（SC-5 / SC-6）**

- 现有动作顺序（main-test → push-main → push-dev → released → npm）已满足「main 与 dev 都推送成功才置为已发布」；本需求不改顺序，只在其后接自动完成。npm 失败不回退已发布是既有 SPEC-05-1 口径（`build-store.mjs` `f_publishRunFailedLike`），自动完成结果同样不受 npm 影响。

**仓库规则**：AGENTS.md「状态铁律」措辞随本需求同步修订（发布自动完成例外），属根第一层发布文档，走发布文档流程，不随收口提交。

**开源选型（REQ-20260909-015）**：本需求全部用既有自研模块与 Node 内置能力，无新增第三方依赖，不创建 licenses.md。

## 实施记录（2026-12-11 开发轮）

- **「已合入」判定落地形态**：落在 `scripts/lib/git-flow.mjs` 新增 `i_itemMergedIntoDev(dataDir, projectRoot)`——直接复用 `i_autoAssociationIndex` 的自动关联集（其内部已合并 REQ-20261210-002 的合回账本 `i_committedItemIndex`（phase=committed）与主题末尾单号归属，不另造口径），对每个条目的全部自动关联提交逐一 `git merge-base --is-ancestor <commit> refs/heads/dev` 核对；全部包含才算已合入，无关联提交或命令失败视为未合入（安全侧不静默放行）。README 术语的「账本核验 ∪ 主题归属自动关联」由该索引一次覆盖；002 的 `f_isItemMerged` 是 core.mjs 文件私有，跨文件复用经由同一账本数据源（`i_committedItemIndex`）而非复制判定函数，避免两处口径漂移。
- **候选与校验（SC-1 / SC-4）**：`/api/build/candidates` 过滤条件改为「in-progress 且 agentCompletedAt 且 merged」，`totalDone` 更名 `totalCandidates`（语义=占用过滤前候选总数），payload 每条补 `agentCompletedAt` 供前端防御过滤；创建 / 添加条目接口换用 `assertCandidateScope`（先存在性、再范围：非待测试报「不在候选范围（当前状态 …）」，待测试未合入报「尚未合入 dev」），跨版本占用沿用数据层 `f_assertNotOccupied` 既有口径（顺序按报错文案可区分原则，见设计说明）。
- **发布成功自动完成（SC-3）**：`build-publish.mjs` 新增私有 `f_autoCompleteVersionItems`，挂点两处——① `i_start` 步循环里 `released` 步首次完成（`f_stepDone` 之后、npm 之前，满足「main/dev 推送成功 + 置为已发布」的发布成功判定）；② 步循环对已成功步骤越过时遇 `released=done` 补做一次（服务中断后重试发布的残差补做，幂等）。core.mjs 新增系统专用通路 `i_completeItemOnRelease`：前置校验「待测试」，活跃 hold（待人工决策未闭环）一律拒绝（调用方按保守口径跳过——README 待确认节用户未确认的处理方式，按跳过不阻塞实施，跳过原因写入运行记录 `autoDone.skipped`），置 done 时释放认领锁、释放手工实施占用、关闭 blocked 批次、history 留痕「发布成功自动完成（版本 <计划号> v<版本号>）」（by 记 release）。结果汇总写运行记录 `autoDone` 字段（completed / skipped / error），读取与写回失败均只 console 留痕，不回退已发布。
- **前端与文案（SC-2）**：`actions/build.mjs` 的 `doneCandidates` 更名 `scopeCandidates`（过滤 in-progress 且已上报），`selectableItem` 行级兜底同步；`build.js` 候选行「暂无关联提交（仍可纳入版本）」提示移除（候选必有已合入提交），两种空态文案与两面板副标题按界面设计更新；`scripts/web/i18n.js` 中英同步（新增四条静态词条，移除随口径失效的四条旧词条；「暂无关联提交」（版本详情行展示，不带括号后缀）保留不动）。
- **已知残留（如实记录）**：发布成功那一刻处于活跃 hold 的条目按保守口径跳过后，因 002 拦截了人工完成入口，该条目会停留在待测试直至人工处理决策后另行处理（发布运行 `autoDone.skipped` 留有原因，Status Board 待人工确认区可见该决策）；此为 README 待确认节标明的未决行为，待用户确认后如需变更属规格变更，不在本单范围内。

## 风险与边界

- **既有用例面**：候选口径翻转影响 4 个测试文件里以 done 条目创建 / 添加版本的既有用例（清单与修订依据见 test-cases.md 用例统计），已随分析轮直接修订；发布流用例（publish-*）版本条目在看板不存在，依赖「条目缺失跳过」保持绿灯。
- **发布失败不吞自动完成错误**：自动完成在 released 步之后，任何异常不得把已成功的发布改判失败（确认不可逆），只如实记录未完成清单。
- **与 REQ-20261210-002 的耦合**：若那条需求落地为独立「已合入」判定接口 / 字段，本条的判定应改调它，避免两处口径漂移；实现时先核对该条目的落地形态。
- **待确认**：hold 未答条目的自动完成行为（见 README 待确认节），实现前需用户确认。
