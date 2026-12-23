# 设计 — BUG-20261222-015 删除根文档「暂不进 dev」反向声明（atb:root-docs-hold）：带回主仓的路径连同卡死风险一并下线

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261221-008（翻转根文档收口默认值时新增 `atb:root-docs-hold` 反向声明与 `f_heldRootDocsOf` 解析，设计文档「方案」第 1、2 条）。它复用的带回机制来自更早的 REQ-20261213-003（未登记根文档带回主仓）；修复阶段用 `git log -S` 复核后再定最终归属

## 根因分析

这不是实现错误，是特性本身与当前产品方向不符：

- 声明把根文档改动送回「带回主仓保持未提交」的路径，而这条路径在主仓文件后续被改时没有出路（BUG-20261222-014 的卡死就发生在这里）。
- 默认值翻转后它已无实际使用者，却让代码里多一条需要维护和测试的分支。

## 登记时统计的引用位置（修复阶段以实际检索为准）

源码与文档：

- `scripts/lib/worktree.mjs`：`f_heldRootDocsOf`、路径分组的 `heldRootDocs` 参数、回执去向 `held`
- `AGENTS.md`、`AGENTS_en.md`：「根第一层文档收口去向」一段
- `skills/atb-req/SKILL.md`、`skills/atb-req/closeout.md`、`skills/atb-req/batch.md`

测试（5 个文件）：

- `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs`
- `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`
- `scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`
- `scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs`
- `scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs`

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。本单为纯删除型改动，不引入任何开源库，未创建 licenses.md。

## 实施记录（开发阶段）

### 源码改动（scripts/lib/worktree.mjs、scripts/lib/batch.mjs）

- 删除 `f_registeredRootDocsOf` 与 `f_heldRootDocsOf` 两个 README 标记解析函数（含注释）。
- `f_groupChangedPaths`：删除 `registeredRootDocs` / `heldRootDocs` 死参数与 `groups.rootDocs` 分组及声明分支；根第一层文档一律进 doc 组。
- `groups.rootDocs` 全部消费点随分组删除：主仓冲突检查只剩 `groups.returned`；兜底闸 `sparePaths` 只剩 `groups.returned`；cleanup `files` 带回清单只剩 `groups.returned`。
- 收口回执 `rootDocs` 清单保留：去向恒为 `dev-doc-group`，附承载提交 hash 与主题（同步孪生 `f_mergeBack` 与异步孪生 `f_mergeBackAsync` 同改）。
- `i_rootDocDestinationsOf`（延迟合回的回执预判）保留导出但不再读声明、不再区分已提交，签名收窄为 `{ wtPath, base }`；batch.mjs 调用点与注释同步更新，去向恒 `dev-doc-group`。
- `f_committedRootDocsOf` 保留：已提交集合仍用于子目录文档与配置的 doc 组归组（BUG-20261217-023 SPEC-07），注释更新为「对根第一层文档不再有分流作用」。

### 文档改动（检索归零核验 2026-12-22）

- 根 `AGENTS.md` / `AGENTS_en.md`：「根第一层文档收口去向」段改写为「一律随收口进 dev、反向声明与旧登记标记下线、无暂不进 dev 出口」，中英文内容对应一致。
- `skills/atb-req/SKILL.md`（report 命令注释与第 5 步收尾规则）、`closeout.md`（正常收尾第 2/4/6 条）、`batch.md`（实施规范第 4 步与回执去向说明）：两个标记的说明与处理逻辑全部删除。
- 核验口径：`grep -rn "atb:root-docs"` 在 scripts/lib、scripts/web、bin、hooks、commands、arch、根 AGENTS.md 中英文版、atb-req 三份分发文档全部为 0；scripts/tests 里仅剩两类必要出现——本单红灯用例与 008 单 EXPECT-02 用例的夹具输入（写标记验证其失效），文档守护用例里为 `doesNotMatch` 反向断言。

### 测试处置（6 个受影响文件全部改写，无删文件、无删有效断言）

- `root-docs-hold-removal-bug-20261222-015.test.mjs`（本单红灯用例）：实现后 2/2 由红转绿。
- `root-doc-default-closeout-bug-20261221-008.test.mjs`：EXPECT-02 用例按新行为翻转断言并更名（SC-03）；EXPECT-03 标题与断言逻辑保持，「预期 3」注释与断言诊断文案按新行为更新（去向清单恒为 dev-doc-group、不再有 held，分析轮补登记进影响表）；EXPECT-01 保持。
- `worktree-lifecycle-req-20261125-005.test.mjs`：4 处声明夹具改「只改根文档、不写标记」，断言改为根文档随 doc 组进 dev（两例更名 SC-04/SC-05，两例标题不变）；69/69 通过。
- `worktree-cleanup-release-bug-20261204-004.test.mjs`：旁路未提交文件夹具从「根目录草稿 + 反向声明」换为「别的条目目录文档（退回路径）」，清理/停放/被拒入口不触碰旁路文件的原意图保持（选项更名 `rootDraft` → `returnedBystander`）；20/20 通过。
- `root-doc-default-docs-bug-20261221-008.test.mjs`、`root-doc-closeout-guide-bug-20261218-025.test.mjs`：文档守护断言按新文档内容改写，新增 `doesNotMatch /atb:root-docs/`（更名登记 SC-06～SC-08）；4/4 通过。
- `root-doc-closeout-req-20261213-003.test.mjs`：`f_world` 去掉 marker 参数、5 个用例夹具不再写标记（SC-01～SC-03 更名登记 SC-09～SC-11；SC-04/SC-05 标题不变）；原断言（同步归属、主仓冲突停合回等）不弱化，仅「带目录分隔的登记项不生效」子断言随登记概念删除；5/5 通过。

### 验证（2026-12-22 真实运行）

- 本单关联用例：上列 7 个测试文件全部单跑通过（2 + 3 + 5 + 20 + 4 + 69 = 103 tests，0 fail）。
- lint：`npm run lint`（eslint . --max-warnings 0）全仓 0 错误 0 警告。
- 未跑全量 npm test（v2 口径：只跑 lint 与本单关联用例）。

### 上报受阻与处置（交回分析）

- `atb report` 被「已确认用例保护检查」拦下：本次按新行为改写的 17 个用例（8 个改正文 + 9 个改名，完整清单见 `agent-team-board/runtime/dispatch/runs/run-20261222-1352/case-protection-blocked.txt`）都在认领基线留存的测试文件里，属「已确认用例（标题加正文）」，开发侧只放行新增用例与用例之外的夹具/辅助代码调整。
- 这 17 个用例全部在本条目 README 验收标准与分析阶段「用例影响（既有用例修订清单）」点名的改写范围内（验证的是本单删除的旧行为，不改则断言必红）；守护给出的恢复路径 1（恢复原文再报）会让这些用例按已删除行为断言失败，不可行。按守护路径 2 交回 AI 分析阶段修订这批用例（`run receipt --result returned`）。
- 工作区现场完整保留：源码与文档改动、6 个测试文件的改写、本单红灯用例均已实现并全部跑绿（103/103 + lint 干净），分析阶段可直接在停放工作区核对并把这批改写确认为分析修订版，重新排计划后开发续跑。

### 分析轮基线重落（交回分析后，2026-12-22）

- 交回拦截涉及 17 例已确认用例（9 例改名 + 8 例改正文，清单见 `agent-team-board/runtime/dispatch/runs/run-20261222-1352/case-protection-blocked.txt`）。分析轮逐例与 README 验收标准、test-cases.md「用例影响（既有用例修订清单）」核对：16 例已在案（改名 9 例 = SC-03～SC-11；改正文 7 例分别在生命周期、清理、003 单同名修订行内），唯一漏登记的是 008 单 EXPECT-03 用例（标题与断言逻辑不变，仅「预期 3」注释与诊断文案按新行为更新），已补入影响表——至此 17 例全部有登记与修订说明，无其余遗漏。
- 登记引用块核对：test-cases.md 12 个 code-ref-js 引用块（11 个去重方法）逐块解析，全部定位到当前具名用例，无悬空引用；与领取记录逐字一致的引用块按再次分析口径不再重复执行红灯。
- 真实复核（停放工作区，2026-12-22）：本单 7 个关联测试文件 103 例全部通过（红灯用例 2 + 008 单 3 + 003 单 5 + 文档守护 4 + 清理 20 + 生命周期 69），`npm run lint`（eslint . --max-warnings 0）0 错误 0 警告。
- 结论：17 例改写与登记即为分析修订版，本单用例基线已在分析轮重新落定；开发续跑按此基线实施上报，不重做实现、不再改写用例正文。

## 风险与边界

- **「暂不进 dev」出口彻底消失**：开发改动根第一层文档一律随收口进 dev；想让某份文档改动暂不进 dev，只能在开发中不写这份改动（README「删除后的影响」同口径）。
- **旧声明行向后兼容**：两个标记删除后按普通 HTML 注释对待，不解析、不报错——历史上写过声明行的工作区升级后不会失败，只是声明不再生效。
- **与 BUG-20261222-014 的边界**：本单合入后「根文档带回主仓」路径消失，014 描述的「带回文件与主仓后续改动冲突」在常规路径不再可触发；「别的条目目录改动带回看板目录」（`returned`）路径保留，014 修复的清理重试对它仍然需要。014 范围是否收窄由其自身条目评估，两条并行不互阻塞。
- **分发滞后**：`skills/atb-req/` 三份文档随 npm 包分发，未升级的项目里旧版说明与新版行为短暂不一致，随下个发版对齐。
