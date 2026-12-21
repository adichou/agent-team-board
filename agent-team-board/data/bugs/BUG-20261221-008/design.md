# 设计 — BUG-20261221-008 批量合回：前一条带回主仓的未提交根文档会挡住同批后续条目的合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20261213-003（引入了「未提交且未登记的根第一层文档默认带回主仓保持未提交」的收口默认值——登记标记为唯一开关，未登记一律带回）。该默认值与本单现象的因果关系已在代码级核实（见「根因分析」）：合回分组函数把未提交未登记的根文档落进带回集合，是本 Bug 挡住后续条目的直接原因。关联单：REQ-20261216-001（已提交随收口进 doc 组，SPEC-04/05 只豁免了「已提交」形态）、REQ-20261212-001（并发批量合回，使「带回」变成后续条目的冲突源）、REQ-20261125-005（独立工作区合回框架）。编号均经 `atb list` 核验存在。

## 已知线索（登记时读代码得到的事实，根因归因见下节）

- 判定入口在 `scripts/lib/worktree.mjs`：`f_groupChangedPaths`（分组）与 `f_committedRootDocsOf`（判断根文档是否算「已提交」）。后者明确把只出现在 `chore: 上报前保存现场 <单号>` 提交里的路径排除在「已提交」之外（注释标为 REQ-20261216-001 SPEC-05 的既有行为），这些路径随后落到 `groups.rootDocs`，由收口带回主仓。
- 登记标记 `f_registeredRootDocsOf` 读的是条目 README 里独占一行的 `<!-- atb:root-docs 路径… -->`（REQ-20261213-003）。
- 实测对照（atb-eslint-plugin，2026-12-21）：根文档在子代理普通提交里（REQ-20261217-003，`47217ae`）→ 随文档组进 dev；根文档只在上报时系统代存的现场提交里（REQ-20261216-002，`e4370b8`）→ 带回主仓，并挡住下一条 REQ-20261217-003。与代码读到的行为一致。
- 相关既有需求：REQ-20261213-003（登记标记为唯一开关，未登记的带回）、REQ-20261216-001（已提交随收口进 doc 组）、BUG-20261217-023（按位置扩面）。本 Bug 的产品方向改动会调整 REQ-20261213-003 的默认值，开发前需读这几条的规格与用例，确认哪些要随本单修订（见「方案」影响面）。
- 执行规范缺口：`skills/atb-req/batch.md`（系统快照为各项目的 worker-spec.md）与 `skills/atb-req/closeout.md` 没有面向批量路线开发子代理的根目录文档处理说明。

## 根因分析

调用链（`scripts/lib/worktree.mjs`，行号以领取时工作区版本为准）：

1. **分组判定**：`f_mergeBack`（约 1643 行起）在收口时调用 `f_groupChangedPaths`（约 839 行）。根第一层文档（`f_isRootLevelDoc`，约 619 行：根目录 `.md` 与无扩展名 `LICENSE`）只有两条路进 `groups.doc`——条目 README 登记标记命中（`f_registeredRootDocsOf`，约 657 行），或出现在工作分支普通提交里（`f_committedRootDocsOf`，约 794 行：排除只出现在现场保存提交里的路径）。两条都不满足 → `groups.rootDocs`（约 846 行），不进任何提交。
2. **带回主仓**：合回成功后的清理计划把 `groups.rootDocs` 与 `groups.returned` 登记进 `rec.cleanup.files`（约 1846 行），清理阶段 `f_restoreCleanupFiles`（约 1003 行）把这些文件从工作区复制回主仓、保持未提交。
3. **挡住后续条目**：合回前的冲突检查把 `groups.rootDocs` 与 `groups.returned` 对主仓（目标分支检出目录）的未提交改动核对（约 1770-1781 行），命中即失败「看板目录或目标分支检出目录里有会冲突的未提交改动」。批量合回（`scripts/lib/batch.mjs` `i_loopMergeback`，约 2015 行）逐条串行调用同一条 `f_mergeBack`——条目 A 带回的差异正是条目 B 的冲突项。
4. **为什么执行者普遍踩中**：开发子代理通常不提交根文档，上报时被系统收编为「现场保存提交」（`i_saveWorktreeScene`，约 606 行）；而现行判定只认普通提交、不认现场保存提交（REQ-20261216-001 SPEC-05 的本意是「区分 Agent 已提交与上报时仍未提交」），于是绝大多数根文档改动都落进带回集合。`worker-spec.md`（batch.md 快照）对此只字未提，子代理无从知道要把根文档做成普通提交或写登记标记。
5. **结论**：默认值本身（REQ-20261213-003 的「未登记即带回」）在单条手动 `/dev` 场景是人工把关设计，但在并发批量合回下，前一条的「带回」必然构成后一条的「冲突」，队列被迫停住——默认值与批量路线冲突，且对执行者不可见、对调度员不可核对。修复方向按人工决策（2026-12-21）：翻转默认值，根文档默认随收口进 dev；带回改为需要显式反向声明。

## 方案

**方向决策（2026-12-21，人工）：按产品方向实施，文档补充作为配套并入本单。**

### 主改动：默认值翻转（EXPECT-01 / EXPECT-02）

改动集中在 `scripts/lib/worktree.mjs`，`f_mergeBack` 与 `f_mergeBackAsync` 两个孪生体同步：

1. 新增 `f_heldRootDocsOf(worktreePath, itemRel)`：解析条目 README 里独占一行的 `<!-- atb:root-docs-hold 路径… -->`，实现与 `f_registeredRootDocsOf` 同构（同一行首空白容忍、整行匹配、README 缺失按空集处理）。语义：这些根第一层文档「暂不进 dev」，本单对它们的未提交改动合回后带回主仓。
2. `f_groupChangedPaths` 增加第 6 参 `heldRootDocs`（默认空集）。根第一层文档分支的判定顺序改为：
   - `heldRootDocs.has(p)` 且不在已提交集合（`committedRootDocs`）→ `groups.rootDocs`（带回主仓，即人工出口）；
   - 其余一律 → `groups.doc`（登记、已提交、默认三种来源都进 dev；默认翻转即在此生效，`f_registeredRootDocsOf` 的登记标记保留为显式「进 dev」声明）。
   两个调用点（约 1768、2024 行）补传 `f_heldRootDocsOf(rec.path, itemRel)`。
3. `f_committedRootDocsOf` 保留现状：它的职责变为「hold 不得撤回已提交内容」——已在工作分支普通提交里的根文档，即使被声明也随文档组进 dev（EXPECT-02 的边界）。
4. 冲突检查、兜底闸 spare 集合（`groups.rootDocs` + `groups.returned`）、清理带回 `rec.cleanup.files` 的既有机制不动——`groups.rootDocs` 从「未登记默认落点」变为「声明暂不进 dev 的落点」，三类路径天然复用：主仓同文件人工改动仍冲突失败（不覆盖人工改动）、声明的文档带回、兜底闸继续放行归还路径。

### 配套改动：回执可核对（EXPECT-03）

5. `i_mergeBack` / `i_mergeBackAsync` 的返回值增加 `rootDocs`：本单改动的每个根文档一条 `{ rel, destination, hash?, subject? }`——`destination: 'held'`（声明的带回文档，取 `groups.rootDocs`）或 `destination: 'dev-doc-group'`（随文档组进 dev 的根文档）；当场合回模式能在提交计划里定位承载提交时附 `hash` 与 `subject`（doc 组提交主题恒为 `doc: <标题> <单号>`）。
6. `scripts/lib/batch.mjs` 三处透传：回执收口结果（约 743-773 行当场合回分支）、`i_retryAutoCommit`（约 919-926 行）、`f_mergebackOne` 逐条结果（约 1575-1591 行，串行合回的 `results` 条目）。延迟合回模式的回执在报告时计算：读工作区 porcelain + hold 解析，给 `{ rel, destination }`（无 hash——提交尚不存在），并在 reason 文案说明去向规则。

### 配套改动：文档（EXPECT-04）

7. `skills/atb-req/batch.md`（worker-spec 真源）：新增「根目录文档」处理说明——默认随收口进 dev、`atb:root-docs-hold` 反向声明用法、上报后去向（回执 rootDocs 清单）、不要在声明后再提交该文档。
8. `skills/atb-req/closeout.md`：改写「根第一层文档收口三分法」两处（正常收尾第 2、4、6 条）——默认进 dev；只有反向声明的才带回；登记标记保留。
9. 本仓库根 `AGENTS.md` 的「根第一层文档收口三分法」段落与 `agent-team-board/runtime/skills/atb-req/SKILL.md` 的对应描述同步改写（根文档随本单收口提交，不受锁限制）；中英文如有对应版本一并同步。closeout.md 现无英文变体，不需要新增翻译文件。

### 明确不做

- 不改同步合并算法：同批条目改同一根文档的非重叠区域照旧自动合并；重叠区域走既有「同步 dev 冲突」路径交执行者解决（UC-01）。
- 不迁移或改写既有主仓里已存在的未提交差异（EXPECT-06）：本单不写任何「升级清理」逻辑，主仓既有差异只被读取（冲突检查）不被提交或丢弃。
- 不动 `f_isRootLevelDoc` / `f_isPositionDocConfigPath` 的判定口径（REQ-20261220-007 / BUG-20261217-023 既有边界）。

## 影响面（既有用例与文档清单，分析阶段已按新默认修订）

**受影响、已修订为断言新默认（登记为本单红灯用例）：**

| 用例 | 文件 | 修订 |
| --- | --- | --- |
| SC-03 未声明根文档默认随收口进 dev（原「未登记路径不受登记影响」） | `scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` | 未声明的 GUIDE.md 由「带回主仓保持未提交」改为「随本单 doc 组进 dev、主仓无未提交差异」 |
| SC-07 已提交与未提交未声明的产品文档都随收口进 dev（原「各按其路径处理」） | `scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` | 未提交未声明的 GUIDE.md 由「带回」改为「随 doc 组进 dev」 |
| SC-08 根目录文档改动默认随收口进 dev（原「差异带回看板目录」） | `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` | 根 README.md 由「不进任何提交、带回」改为「随 doc 组进 dev」 |
| SC-02 写明根文档默认进 dev 与反向声明（原「区分已登记收口与未登记保留」） | `scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` | closeout.md 文案断言改新口径（hold 反向声明、旧三分法删除） |

**核查不受影响（依据）：**

- `scripts/tests/bin/tasks/doc-config-closeout-bug-20261217-023.test.mjs`：只覆盖「已提交的按位置文档与配置进 doc 组」，没有未提交场景断言，不受默认值翻转影响。
- `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` SC-13（人工改同文件冲突）：新默认下根 README.md 进 doc 组，检出目录的冲突检查仍拦截（`checks` 对 checkout 目录核对 doc/test/biz 组），预期不变。
- root-doc-closeout 两文件的其余用例（SC-01/02/04/05、SC-06）：登记、已提交、同步归属、冲突重试路径不涉新默认。
- `scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` 等批量合回用例：工作区只写 `src/` 实现文件，无根文档改动，分组结果不变。

**护栏修订（保持绿灯，不登记红灯）：**

- `worktree-lifecycle-req-20261125-005.test.mjs` 的三个 BUG-20261203-006 兜底闸用例：根文档改用条目 README `atb:root-docs-hold` 声明表达「归还」语义，闸门放行与带回断言不变（闸门 spare 集合的 rootDocs 半边改由声明文档承载）。
- `worktree-cleanup-release-bug-20261204-004.test.mjs` SC-10/23/24 的夹具（`f_reachDeadlock` rootDraft）：草稿 DRAFT-NOTES.md 配套加声明行，保持「未提交形态留在工作区」的现场。

## 风险与边界

- **同步合并**：根文档默认进 dev 后，后续条目同步 dev 会把先合回条目的文档改动合进自己的工作分支（非重叠区域自动合并）。重叠区域仍走既有同步冲突路径，失败原因从「带回冲突」变为「同步冲突」，都是诚实失败、不静默。
- **人工把关出口的可见性**：closeout.md / batch.md 必须把 `atb:root-docs-hold` 写清楚，否则「暂不进 dev」的内容会在开发不知情时进 dev。登记标记保留双通道，人工可按旧习惯写 `atb:root-docs`（无行为差异）。
- **升级兼容**：不写迁移逻辑；主仓既有未提交差异因「只读不写」自然保持原样（EXPECT-06）。唯一行为变化是「未声明根文档的去向」，对已合回条目无追溯影响。
- **回执字段兼容**：`rootDocs` 为新增可选字段，消费方（调度提示词、看板）按存在与否降级；不影响既有回执字段（commits/pendingManual/ignoredDocs）。
- **开放授权检查**：本方案不引入任何开源库（纯自研行为调整），无需 licenses.md。

## 实施记录（开发阶段，2026-12-21，owner dev-17 / run-20261221-1332）

按「方案」实施完成，改动全部在本条目工作区（未提交，随交回分析停放）：

1. **主改动（EXPECT-01/02，`scripts/lib/worktree.mjs`）**：
   - 新增 `f_heldRootDocsOf(worktreePath, itemRel)`：解析条目 README 独占一行的 `<!-- atb:root-docs-hold 路径… -->`，实现与 `f_registeredRootDocsOf` 同构（README 缺失按空集；带目录分隔的名字不命中 `f_isRootLevelDoc` 天然不生效）。注意登记标记正则 `atb:root-docs\s` 要求标记后是空白，不会误吞 `-hold` 行；两个标记互不串扰。
   - `f_groupChangedPaths` 增加第 6 参 `heldRootDocs`（默认空集）：根第一层文档分支改为「held 且未提交 → `groups.rootDocs`（带回，人工出口）；其余（登记 / 已提交 / 未声明默认）一律 → `groups.doc`」。hold 优先于登记（同写按「暂不进 dev」），`committedRootDocs` 优先于 hold（声明撤不回已提交内容）。冲突检查、兜底闸 spare 集合、清理带回三处既有消费方不动。
   - `f_mergeBack` / `f_mergeBackAsync` 两个孪生体同步：分组调用补传 `f_heldRootDocsOf(rec.path, itemRel)`；`rec.cleanup` 增记 `rootDocs`（`f_retryWorktreeCleanup` / Async 的成功与复验失败返回都透出，重试合回同一口径）。
   - 实现细节：`rootDocs` 的 `dev-doc-group` 承载提交定位改用「一次 `git log --format=%H%x00%s --name-only --no-renames regroupBase..HEAD` 全量解析 + 内存按路径匹配最新一笔」（与 `f_keptItemDocCommits` 同款解析），不用 `-1 <range> -- <路径>`——litenvi mock git 的 log 忽略 pathspec，带路径参数会错拿范围内最新提交（开发时实测踩过）。
2. **回执透传（EXPECT-03，`scripts/lib/batch.mjs`）**：当场合回分支与 `i_retryAutoCommit` 的 autoCommit 增加 `rootDocs`（截前 10 条）；回执装配同口径透出；延迟合回分支新增 `i_rootDocDestinationsOf`（worktree.mjs 导出：读工作区 porcelain + hold 解析，给 `{ rel, destination }` 无 hash）；`f_mergebackOne` committed 返回与 `i_loopMergeback` results 条目透传 `rootDocs`。
3. **文档（EXPECT-04）**：`skills/atb-req/batch.md` worker 流程第 4 步新增「根目录文档改动默认随收口进 dev」两条说明（默认去向、反向声明用法与「声明后勿再提交」、回执 rootDocs 核对）；`skills/atb-req/closeout.md` 正常收尾第 2/4/6 条按新默认改写（旧「未提交且未登记即带回」口径删除）；`skills/atb-req/SKILL.md` CLI 速查 report 注释与第 5 步同步改写——`agent-team-board/runtime/skills/` 是源 skills/ 的覆盖式刷新副本（atb init / serve / refine next / loop next / loop prompt 五命令触发），源文件更新后任一看板命令即同步，未直写主仓 runtime；根 `AGENTS.md`「三分法」段改写为「根第一层文档收口去向」并同步速查表引用，`AGENTS_en.md` 对应两处同步（closeout.md / batch.md 无英文变体，不新增）。
4. **护栏补一处**：分析侧护栏修订清单漏了 `worktree-lifecycle-req-20261125-005.test.mjs` 的第四个 BUG-20261203-006 兜底闸用例（「只改根发布文档没有实现时合回照常完成」，testGateSparesWhenOnlyRootDocChanged）——旧断言「未声明根文档带回主仓」在新默认下必红。按同款声明语义迁移：夹具补 `atb:root-docs-hold README.md` 声明行，闸门放行与带回断言不变（属 test-cases.md「护栏修订」既有口径的补全，不是改已确认红灯用例）。迁移后该文件 69 例全绿。
5. **验证结果**：`npm run lint` 通过（0 错误 0 警告）；9 例登记用例中 8 例绿灯（SC-02～SC-09），SC-01 红——**失败点不在本单分组行为，而在测试世界能力缺口**：SC-01 夹具让两条条目改同一批根文档（互不重叠区域），依赖同步 dev 时行级三方自动合并；litenvi-node 1.3.0 的 mock git（`lite-cmd-git.mjs` `f_applyTreeDelta`）是文件级三方合并，同文件两单改动在 `i_syncWorktreeToDev`（`git merge dev`）必然冲突（实测报「同步 dev 冲突：FEATURES.md」；独立探针证实 mock 对不相邻行改动也判冲突）。真实 git 可自动合并，生产行为正确；按 atb-dev v2「能力缺口交回分析」流程，本单以 returned 交回分析，建议分析侧走 litenvi-node 上游能力需求（mock git 行级三方合并）或按用户批准修订该夹具。完整证据见 `runtime/dispatch/runs/run-20261221-1332/`。
6. **明确未做**：未改同步合并算法与 `f_isRootLevelDoc` 判定口径；未写主仓既有差异的迁移逻辑（EXPECT-06 靠「只读不写」天然保持）；未动 `worktree-cleanup-release` 夹具（分析侧已改好，20 例全绿）。

## 重新分析修订（2026-12-21，owner refine-19 / run-20261221-231354-5bbe）

开发轮以 SC-01 交回分析（夹具在 mock git 同步合并处必红）。本轮在停放工作区核对代码后做了两件事：修订 SC-01 夹具使判别力在测试世界可落地；同时新发现并定位了一个真正的业务实现缺陷（本轮红灯的新失败点，交开发修复）。业务源码本轮未改。

### 1. SC-01 夹具由「同批并发一次合回」改为「两条先后开发、先后合回」（能力缺口适配，判别力不变）

- 为什么不能错开文件：合回前的冲突检查（`scripts/lib/worktree.mjs` 约 1827-1839 行）是「本单将写入的路径（doc/test/biz/rootDocs/returned 组）∩ 主仓未提交路径」的交集判定——旧默认下只有两条条目改到**同一批文件**，前一条带回的残留才会命中后一条的检查。错开文件后交集为空，旧默认也全绿，用例失去判别力。重叠是不可让的。
- 为什么并发形态在测试世界不可行：第二条合回前的同步 dev（`git merge dev`，worktree.mjs 约 1759 行）必须把第一条已进 dev 的同名文档改动并进第二条的工作分支；litenvi-node 1.3.0 mock git 是文件级三方合并（开发轮探针已证实，不相邻行也判冲突），必红。真实 git 行级合并可自动解决，生产行为正确。
- 串行形态为何等价：第二条在前一条合回后的最新 dev 上认领（工作分支已含 dev 最新提交），合回前的同步按 merge-base 判定天然跳过，全程无内容合并，mock 世界可跑通。判别力逐点保持——旧默认下第一条合回即把根文档带回主仓（预期 1 的 porcelain 断言红）、第二条合回被冲突检查挡下（预期 2 红）；新默认下两轮全绿。EXPECT-01 正文与验收标准 1 不改：它们描述的是生产行为（真实 git 下同批多条一次 `loop mergeback` 全部成功成立），测试世界以同一因果链的串行形态验证。
- 两轮之间按调度口径执行 `loop fulltest --result pass` 归档（串行合回结束后 loop 进入待全量测试相位，归档后回空闲才能开下一轮，batch.mjs `i_loopFulltest`）。

### 2. 新发现业务实现缺陷（本轮红灯失败点，交开发修复）：延迟合回回执的 rootDocs 恒为空

- 现象（SC-01 预期 6，本轮实测）：并发模式（延迟合回）下 `run receipt` 的收口结果里没有 rootDocs 清单。
- 根因（机制顺序缺陷）：`atb report` 在写报告前已把工作区全部未提交改动收编为现场保存提交并同步 dev（`scripts/lib/core.mjs` 约 1624-1628 行）；随后 `atb run receipt` 才装配回执（`scripts/lib/batch.mjs` `i_finishRun` 约 725-745 行），此刻 `i_rootDocDestinationsOf` 读工作区 porcelain 只剩条目目录内的 test-report.md——「读工作区 porcelain」这个机制在报告之后执行必然拿到空集，「延迟合回模式下回执先给文件与去向」（EXPECT-03）在该模式从未达成。既有用例从未跑到该断言：原 SC-01 在预期 1 提前红，其余用例都是当场合回（读合回结果的另一条路径，SC-06 绿）。
- 修订「方案 · 配套改动」第 6 点的机制描述为：延迟合回回执的根文档集合改取「本单改动差集」的同一来源——条目工作分支上自认领基点（baseCommit）以来的提交触及路径（现场保存提交 + 普通提交，与合回分组 `f_reportedChangeSet` 同口径），叠加条目 README 反向声明解析得去向；或在 report 流程收编现场**之前**先采集 porcelain 根文档路径存入运行记录、回执读取。实现取其一即可，行为以 EXPECT-03 为准：延迟合回回执对本单改动的每个根文档给 `{ rel, destination }`（无 hash，准确去向随合回结果与 `atb commit log <单号>` 可查）。

### 3. 本轮改动范围

- 只改测试与条目文档：SC-01 用例说明、测试数据形状说明与测试文件夹具按串行形态改写（code-ref 引用块 path/method 保持原文逐字不变，仍解析到 `testBatchMergebackRootDocsRideDev`）；其余 8 例与护栏用例未动。
- 原夹具遗留的「主仓不应出现工作区的实现文件」（`existsSync(<主仓>/src)` 为假）是从未被执行到的潜在错误断言（原 SC-01 在预期 1 提前红，从未跑到它）：实现经 biz 组提交进 dev、快进后 dev 检出必然包含实现文件（worktree-lifecycle 同类场景即断言检出含 `src/fix.js`）。本轮改为正向断言「dev 检出含两单实现文件」，无未提交遗留由 porcelain 断言覆盖；已用去掉预期 6 的临时副本实跑验证该断言成立。
- 本轮验证（工作区实测）：SC-02～SC-09 与护栏全绿（worktree-lifecycle 69/69、worktree-cleanup-release 20/20），lint 0 错误 0 警告；SC-01 的预期 1～5、7 全绿（EXPECT-01 行为已达成），仅预期 6 红（上述实现缺陷，有效断言红灯，作开发输入）。

## 开发第 2 轮（2026-12-21，owner dev-23 / run-20261221-1338）：修复延迟合回回执 rootDocs 恒空

按「重新分析修订」第 2 点给出的两条实现路线，取第一条（本单改动差集来源）实施，改动全部在本条目工作区：

1. **`scripts/lib/worktree.mjs` `i_rootDocDestinationsOf` 重写取数来源**：根文档集合不再读工作区 porcelain（report 已把未提交改动收编为现场保存提交，回执时 porcelain 恒近空——重新分析轮定位的机制顺序缺陷），改取「本单改动差集」的同一来源：当前未提交改动 + 工作分支自认领基点（`base`，认领时的 `baseCommit`）以来的最终差异（现场保存提交与普通提交都在分支上，`f_branchDiffPathsOf`，与合回分组 `f_reportedChangeSet` 同口径）。去向判定与合回分组同规则：反向声明且未被普通提交撤回声明效力（`f_heldRootDocsOf` + `f_committedRootDocsOf`，声明撤不回已提交内容）→ `held`；其余 → `dev-doc-group`。条目形状 `{ rel, destination }` 不带 hash 不变（EXPECT-03：延迟合回准确去向随合回结果与 `atb commit log <单号>` 可查）。无认领基点时退化到只看未提交改动（旧记录兼容，宁可少列不误列）。
2. **`scripts/lib/batch.mjs` 延迟合回分支补传 `base: wtRecord.baseCommit`** 并同步注释。
3. **并发时序核查（取 baseCommit 而非报告时 dev tip 的依据）**：延迟合回模式下 dev 只能经 `loop mergeback` 前进，而 mergeback 要求在途清零——条目认领到上报窗口内 dev 不会前进，自 baseCommit 的分支差异即本单自身改动，不会把别人合回的同名根文档误记进本单回执；合回时的实际分组仍以 mergeback 当场的 `regroupBase` 与 `reportedDirty` 为准，回执只是预判。
4. **验证（工作区实测，2026-12-21）**：`npm run lint` 通过（0 错误 0 警告）；9 例登记用例全绿——SC-01（含原红的预期 6：两笔延迟合回回执 rootDocs 均把 README.md、FEATURES.md 记为 dev-doc-group）、SC-02～SC-09；护栏全绿：worktree-lifecycle 69/69、worktree-cleanup-release 20/20。
5. **护栏外延核查发现既有环境缺口（与本单行为无关，已另登记 BUG-20261221-012）**：`mergeback-rerun-failed-bug-20261217-014.test.mjs`（4 例）与 `doc-config-closeout-bug-20261217-023.test.mjs` SC-06 在条目工作区布局下失败，失败点全在用例装配第一跳 `f_installedPath`（npm 依赖检查「依赖未准备：cron-parser」），先于任何断言与本单代码路径；同一批文件在主仓布局 5/5 全绿。根因是既有 mock-agent 测试的 fs mock 排除清单不含工作区存放根的 node_modules 链接（本单新增测试文件已带正确写法），121/126 个 mock-agent 测试文件受同一布局问题影响——属测试装配缺口，不是本单分组行为回归，不逐文件就地修补（打地鼠且会把他单用例改动混进本单收口），已按 worker-spec「新问题按 /bug 登记」登记 BUG-20261221-012 交人工排期。
6. **明确未做**：与第 1 轮相同（不改同步合并算法与 `f_isRootLevelDoc` 判定口径、不写主仓既有差异迁移逻辑）；另未修补 BUG-20261221-012 覆盖的既有测试装配。
