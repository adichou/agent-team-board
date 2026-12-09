# 设计 — BUG-20261209-007 文档合并先把根文档与技能文档的最终版带进 main，挑选合并里改过这些文档的历史提交无法重放

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261208-003 的修复只覆盖“逐行完全相等”。更早的起因是 REQ-20260926-002 把流程排成“先文档合并、后挑选合并”，这让文档的最终版先于改过它的历史提交进入 main。

## 根因分析

（2026-12-09 读代码与 git 历史确认）

- **流程顺序**：发布流程先做文档合并，把 dev 上根目录发布文档、技能文档的最新内容以一个新提交放进 main（本次是 `9e4d14e0` 根文档、`4655135f` 技能文档，都在 12-08 00:37）。挑选合并在其后执行。
- **cherry-pick 的机制**：重放提交 A 时，Git 需要 A 的父提交里那一段旧文字才能完成三方比对。文档合并之后，main 上那一行已经是更新的文字，比对失败，报冲突。
- **“内容已包含”探测的局限**（`f_probeContentIncluded` → `f_deltaContainedInMain`）：按行计数比对，要求 A 新增的每一行都原样出现在 main 上。只要同一行后来又被扩写或改写（例如 `AGENTS.md` 那一行表格后来加进了 GUIDE 的说明），就不相等，探测返回 null，按冲突处理。
- **规模**：`af9e3d59` 之后，dev 上还有 18 个提交改过同样两个技能文档文件。它们和 `af9e3d59` 是同一个成因。

现场对照：

| 提交 | 它新增的内容 | main 上现在 |
| --- | --- | --- |
| `af37cb36` | AGENTS.md 表格行加入“特性分支豁免”说明 | 同一行存在，且多了后来加的 GUIDE 等字样 |
| `c3924afe` | AGENTS.md 第 17 行改成“套件内自证”口径 | 同一行是更后来的“覆盖率报告”口径；“套件内自证”在 dev 和 main 上都已不存在 |
| `af9e3d59` | `skills/litenvi-dev/SKILL.md` 等新增段落 | 技能文档最终版已由 `4655135f` 带入 |

前两条是靠人工补重放证据（指向 `9e4d14e0`）越过的，属于绕过而非修复。

## 方案

（2026-12-09 开发轮定稿，依据已查清）

**「文档合并已完成」与「技能文档合并已完成」的判定依据**（读 server.mjs / build-store.mjs / version.json 确认）：

- 文档合并：`v.docsMerge && v.docsMerge.commitHash`——`i_recordDocsMerge`（scripts/lib/build-store.mjs 673 行起）落账结构为 `{ commitHash, replayedHash, mainSha, replays, mergedAt, history }`；既有消费同口径：推送门禁（scripts/server.mjs 2521 行「发布文档尚未合并入 main」）与 docs/merge 幂等回填（2245 行）。
- 技能文档：`v.docsSkills && v.docsSkills.commitHash`（`i_recordDocsSkillsCommit`，build-store.mjs 710 行起，结构 `{ commitHash, runId, files, committedAt }`）；它在 main 上的重放证据 = `v.docsMerge.replays` 里 `original === docsSkills.commitHash` 的行（`itemId='技能文档'`，技能文档提交由 server.mjs 2240 行以 `extraCommits` 随文档提交一起重放）。2.0.0 实测：`docsSkills.commitHash = a4d9f9bc` → 重放 `4655135f`（即 docsMerge.mainSha）。
- 归文档合并管理的路径 = 文档合并带入 main 的提交的实际变更文件集合：发布文档提交（`v.docsMerge.commitHash`，2.0.0 是 12 个根目录 .md：README / CHANGELOG / FEATURES / AGENTS / GUIDE × cn,en + API-bin × cn,en）∪ 技能文档提交（`v.docsSkills.commitHash`，2.0.0 是 `skills/` 下 6 个 .md）。按「实际变更文件」而不是按白名单（`i_publishDocFiles(i_docLangsOf(v), i_customDocsOf(v), i_hasGuideOf(v))`，server.mjs 2238 行）展开——白名单内本次未随文档提交进入 main 的文件（如 LICENSE.md）不托管、照常比对（从严，不扩大托管范围）。

**实现**（四个文件 + i18n）：

- **托管集合（scripts/lib/build-git.mjs 新导出 `i_docsMergeManaged`）**：读文档/技能提交的实际变更文件（复用 `f_changedFilesOf` diff-tree），构建 `Map<路径, 依据提交>`——依据提交 = main 上把该文件最终版带进去的重放提交（docs 行 / 技能行的 `replayed`，发布包含性核验可消费）。文档提交缺重放证据或变更文件读不到时返回 null（不托管，行为不变）；技能文件读不到只影响技能文件（文档文件仍托管）。合并循环内逐文件再校验依据是 main 祖先（main 回退后旧依据失效的文件降级照常比对，从严不静默丢改动）。
- **合并循环（`i_mergeIsolatedIntoMain` 新入参 `docsManaged`，缺省 null = 文档合并未做 / 降级，行为不变，EXPECT-02）**：
  1. 纯托管提交（全部变更文件都在托管集合）在 cherry-pick 之前短路：不重放、不在 main 产生新提交，记成功 `alreadyIncluded` + `via='docs-merge'` + 依据；合入证据行（merge.replays）同源落账——「文档部分以文档合并为准」（EXPECT-01 第三条留痕）。
  2. 混合提交（托管文件 + 代码都有）：cherry-pick 成功时把托管文件恢复为合并前 main 版本并 `--amend`（重放提交只保留代码部分）；cherry-pick 冲突时走定向重放（复用并扩展 `f_replaySkippingDocs`，返回值形态改为 `{ status: 'ok' | 'empty' | 'conflict' }`，托管文件经新增 skipFn 跳过）——代码部分三方核对照常应用，代码核对不上仍报真实冲突（「只有代码部分冲突才算冲突」）；定向重放无代码可应用（全部已含 / 全托管）按已包含留痕。冲突文件清单把已托管的文件剔除（托管文件不是冲突）。
  3. 留痕：条目内全部提交均为纯托管的条目记 `mergedVia='docs-merge'` + `mergeBasis`（`i_finishMerge` 聚合扩展）；混合提交的重放证据行附 `docsManaged: true`（`i_saveMergeReplays` 透传）。
- **服务端组装（scripts/server.mjs 合并接口）**：`v.docsMerge` 落账时经 `i_docsMergeManaged` 构建 `docsManaged` 传入合并（技能文档以 `v.docsSkills` 为提交来源、`docsMerge.replays` 对应行为重放证据）；读取异常降级 null（不托管，照常比对）。
- **界面（scripts/web/build.js / scripts/web/i18n.js）**：条目行徽标新增「文档随文档合并」（title 带依据提交短号），中英文同步；「合并完成：…重放证据 N 条」的计数排除带来源标记的行（`via` content / docs-merge 都不是真重放，原实现只排除 content）。
- **EXPECT-03**：「同一行后来又被改写」的形态由托管跳过覆盖——提交新增行不在 main（逐行相等探测返回 null），但文件归托管集合 → 不报冲突、按「文档部分以文档合并为准」留痕，不需要人工补证据。

**开源选型（REQ-20260909-015）**：无合适开源库——本问题是本项目合并流程内的判定策略，操作对象是自家 Git 仓库与版本账本，Git 原生命令加上既有 `build-git.mjs` 编排模式已覆盖全部所需能力，引入依赖反而增加边界。沿用纯自研（同 BUG-20261208-003 口径），不创建 licenses.md。

## 风险与边界

- **误判方向**：托管跳过会丢弃提交里的文档改动（以 main / 文档合并版本为准）——方向由仓库规则背书：根目录发布文档本来就不随条目收口提交、由发布文档流程处理（AGENTS.md 仓库规则；REQ-20260923-002），文档内容以文档合并的最终版为准。代码文件不进托管集合，冲突照常报（不放宽冲突判定）。
- **托管生效条件**：只在本版本的文档合并已完成（docsMerge 落账）且依据提交仍是 main 祖先时生效；文档合并未做（EXPECT-02）或 main 回退后依据失效时一律照常比对。
- **不回退前序修复**：逐行相等的「已包含」探测（BUG-20261208-003）保留在前（via='content' 优先）；依赖纳入、点名诊断、误标恢复（BUG-20261208-004 / 20261209-002 / 005 / 006）路径不动。

## 开发实现留痕（2026-12-09，按上方定稿方案完成）

实现落在五个文件，用户可见的变化：挑选合并重放时，归文档合并管理的文件不再把 main 上的最终版改回历史旧版（纯文档提交不再误报冲突、不再产生多余重放提交），条目行新增「文档随文档合并」徽标（悬停说明与依据短号，中英文同步），「合并完成」的重放证据计数只统计真重放行。

- **scripts/lib/build-git.mjs**：新导出 `i_docsMergeManaged`（文档 / 技能提交实际变更文件 → 依据提交的 Map；文档提交缺重放证据或读文件失败返回 null 不托管，技能文件读不到只影响技能文件）；`i_mergeIsolatedIntoMain` 新入参 `docsManaged`（缺省 null = 行为不变）——循环内新增纯托管短路（cherry-pick 之前，记 `via='docs-merge'` + 依据）、混合提交成功分支恢复托管文件并 amend（恢复失败记 warnings 不阻断）、冲突分支定向重放（`status==='ok'` 成功留痕 docsManaged / `'empty'` 按已包含留痕 / `'conflict'` 剔除托管文件后落回既有冲突处理）；`f_replaySkippingDocs` 加第三参 skipFn、返回值从 `hash | null` 改为 `{ status: 'ok'|'empty'|'conflict', replayed? }`（原「无代码可应用」与「真实冲突」同返回 null 无法区分，托管路径需要区分；既有条目文档跳过分支同步适配，判定语义不变）。
- **scripts/lib/build-store.mjs**：`i_finishMerge` 聚合扩展——全部提交 via='docs-merge' 的条目记 `mergedVia='docs-merge'` + `mergeBasis`（依据收集口径同扩）；`i_saveMergeReplays` 透传 `docsManaged` 标记。
- **scripts/server.mjs**：合并接口在 `v.docsMerge` 落账时经 `i_docsMergeManaged` 组装 `docsManaged` 传入合并（技能以 `v.docsSkills` 为提交来源、`docsMerge.replays` 对应行为重放证据）；读取异常降级 null。
- **scripts/web/build.js**：条目行徽标新增「文档随文档合并」分支（title「文档部分以文档合并为准（依据 main 提交 <短号>）」）；「合并完成：…重放证据 N 条」计数条件从「排除 via='content'」改为「只计无 via 的真重放行」（docs-merge 行与 content 行都不是真重放）。
- **scripts/web/i18n.js**：静态词条「文档随文档合并」/「文档部分以文档合并为准」+ EN_DYNAMIC 插值词条「文档部分以文档合并为准（依据 main 提交 ◇）」，中英文同步。
- **验证**：本单 5 条用例（SC-01 ~ SC-05）先红后绿——红灯 4 条（SC-01/02/05 红灯于合并未走完 `'failed' !== 'merged'`、实际报「隔离合并冲突（冲突文件：AGENTS.md）」；SC-03 红灯于「报错不得列出已托管的 AGENTS.md」），护栏 1 条（SC-04 登记即绿）；修复后 `node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs` 5 条全绿退出码 0。`npm run lint` 0 错误 0 警告退出码 0。关联回归 8 个测试文件 55 条全绿退出码 0（003 已包含 / REQ-20261208-003 deps / 004 recover+swallow / 002 重放副本 / 005 文档路径 / 006 已发布条目 / build-workflows）；i18n 两个测试文件 8 条全绿退出码 0。
- **真实数据预演**：见 test-report.md（收口时填写）。
