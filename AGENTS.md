# AGENTS.md — 开发本产品的仓库规则

[中文](./AGENTS.md) | [English](./AGENTS_en.md)

本文件面向「在本仓库开发 agent-team-board 本体」的 Agent 与人，只写硬约束和只对 ATB 成立的仓库专属约定；用本产品管理任务（含在本仓库登记条目、认领、上报的完整流程）时，规范入口是 [agent-team-board/runtime/skills/atb-req/SKILL.md](./agent-team-board/runtime/skills/atb-req/SKILL.md)（项目根相对路径的运行时技能目录，下同；文件不存在时先执行 `node scripts/atb.mjs init` 或任一看板命令刷新生成）——流程细节（用例登记、规格逐项对应、收口、批量路线）以它为唯一权威，本文件不复述。两个场景的详细边界见文末「双入口边界」。

本文随发布计划 BLD-20261220-001（版本 2.0.2）复核更新；以下为仓库协作规则，发布文档不替代任务管理 skill。

## 硬约束（PreToolUse 钩子会确定性拦截，不要尝试绕过）

1. **改前先登记**：改动本仓库任何源码（scripts/、commands/、skills/、hooks/、插件 manifest、根文档）前，必须先 `/req` 或 `/bug` 登记条目 → 人工在看板「接受」→ 人工「移入计划」→ `node scripts/atb.mjs claim <ID>` 认领（认领即产生认领锁，并为该条目检出独立工作区）。**例外：根目录产品文档全集**（REQ-20260918-002 根 README.md；REQ-20260923-001 扩展；REQ-20261216-001 并入产品文档全集）——根 `README.md` / `GUIDE.md` / `CHANGELOG.md` / `FEATURES.md` / `AGENTS.md` / `DESIGN.md` / `LICENSE` 及其语言变体 `<KEY>_<lang>.md`（许可证文件恒为无扩展名的 `LICENSE`，不是 `LICENSE.md`——REQ-20261220-007），加上发布看板文档编写页加入的自定义文档（版本记录 `v.customDocs` 清单内，如 `MIGRATION.md`），均为纯文档：用户与 Agent 无需认领锁即可直接更新，产品文档正文引用的本地图片随文档同口径放行（REQ-20260927-001），并可经 Bash 提交仅含这些文件、主题符合「类型: 描述 单号」提交规范（带条目编号）的改动。
2. **源码受硬保护**：无有效认领锁时，PreToolUse 钩子（hooks/hooks.json → scripts/state-guard.mjs）会确定性拦截对源码的写入（REQ-20260901-003）。**特性分支例外（REQ-20261008-001）**：写目标所属的本仓库工作区在 dev / main 以外的明确本地分支（如 codex/tdd-mock）时，无认领锁也允许修改与新建源码（Write/Edit 与 Bash 同一口径，按写目标实际工作区实时判定分支；非 Git、detached HEAD 或判定失败仍拦截）；该例外只放宽源码写入的锁要求——runtime/status 直写、人工专属状态、Git 提交门禁与收口规则不变。dev / main 分支上不要尝试绕过锁；看板用户数据目录（agent-team-board/data/ 的条目 markdown）编辑不受限。
3. **状态铁律**：绝不直写任何条目状态文件（`agent-team-board/runtime/status/*.json`）；绝不把条目置为 accepted / planned / done；merged（已合入）是系统专属状态，人工与 Agent 都不能直接置（REQ-20261215-003）。状态机主干为 submitted → accepted → planned → in-progress → merged → done：代码合回 dev（合回落账成功）那一刻系统自动把开发中条目置为已合入（merged，历史留痕「代码合回 dev，自动置为已合入」）；done 没有人工入口：已合入条目由发布流程在版本计划置为已发布那一刻自动完成（REQ-20261210-003，条目历史留痕「发布成功自动完成」），Agent 用 `atb status <ID> done`、`atb status <ID> merged` 或状态接口做这类流转会被系统拒绝。Agent 的常规状态操作只有 claim 与 report。已合入条目不能退回已计划 / 已接受 / 开发中，已完成条目不能驳回完成；需要放弃时由人工在看板点「取消合入」或「取消发布」（新建回退单与复制单，REQ-20261210-002 / REQ-20261210-012），不要替人工作出这类决定。

## 本仓库的开发与收口约定

- **TDD 与收口的流程规则**（先写用例跑红、用例不能迁就实现、覆盖率口径、过程证据不归档、测试时间可控、report 自动收口提交、受阻走 hold、用例有误走 `atb return-analysis` 交回分析）统一见 [agent-team-board/runtime/skills/atb-req/SKILL.md](./agent-team-board/runtime/skills/atb-req/SKILL.md) 与 [agent-team-board/runtime/skills/atb-req/closeout.md](./agent-team-board/runtime/skills/atb-req/closeout.md)，分析方法与开发方法的分态（是否引入 litenvi）见 [agent-team-board/runtime/skills/atb-refine](./agent-team-board/runtime/skills/atb-refine/SKILL.md) 与 [agent-team-board/runtime/skills/atb-dev](./agent-team-board/runtime/skills/atb-dev/SKILL.md)。本仓库现为 Node 项目、已引入 litenvi-node：AI 开发跑 `npm run lint` 加本单关联用例，不必跑全量；写 ATB 本体测试时另读 [agent-team-board/runtime/skills/atb-refine-ext/test-writing.md](./agent-team-board/runtime/skills/atb-refine-ext/test-writing.md)。
- **在独立工作区里开发（REQ-20261125-005）**：认领后系统在 `<仓库上级目录>/<仓库名>-worktrees/<条目编号>/` 检出本单的独立工作区（工作分支 `atb/<条目编号>`），认领输出给出该路径——本单的源码、测试与条目文档都写在工作区里，不要写进看板目录；误写进看板目录的源码会被守卫拦截，遗留文件在上报时提示。
- **公共接口变更先在分析阶段提出**：新增、修改、删除公共接口（技术栈栈目录契约方法与 `lang-router.mjs` 门面导出，清单事实源为 `arch/stack-public-api.json`），必须在需求的分析阶段提出，并在条目规格里逐项列出要加、要改、要删的接口；开发阶段不得自行增加。清单与代码的一致性由 lint 在开发期核对（`atb-local/stack-api-manifest-consistency`），约定详见 [技术栈接入指南](./skills/references/stack-support.md) 第七节。
- **开发收口不要手工 git commit**（收口提交由系统自动完成，不经 Agent Bash；**例外**：持本单认领锁时，可经 Bash 在条目工作区内按显式 pathspec 提交根第一层产品文档及其正文引用的本地图片，主题须符合「类型: 描述 单号」——REQ-20261216-001，pathspec 混入其他路径或主题不合规仍拦）、**不要自动 push**、**不要把条目置为 done**；report 后用 `atb show <ID> --json` 与 `atb commit log <ID>` 核验已合入状态与提交 hash（上报后代码合回 dev，条目自动进入已合入）。**根第一层文档收口去向**（原「三分法」，BUG-20261221-008 起默认值翻转；REQ-20261216-001 / REQ-20261213-003 口径并入）：条目工作区里未提交的根第一层文档改动默认随本单收口 doc 组进 dev；条目 README 用独占一行 `<!-- atb:root-docs-hold 路径… -->` 反向声明「暂不进 dev」的才带回主仓保留为未提交差异（回执 rootDocs 清单点名去向），由人工 / 发布文档流程处理；旧登记标记 `<!-- atb:root-docs 路径… -->` 保留（语义为显式「进 dev」，与默认行为一致）；工作分支上已提交的产品文档照旧随收口 doc 组进 dev（提交即视同已登记，声明撤不回已提交内容）。

   **当前技术栈对照表**（本仓库现为 Node.js；换用或新增其他语言时，只改这张表，规则不动——这只对不引入 litenvi 的 V1 模式成立；要让看板真实执行该语言的测试、走完整 V2 闭环，须按 [技术栈接入指南](./skills/references/stack-support.md) 改源码）：

   | 规则里说到的 | 本仓库对应 |
   | ---- | ---- |
   | 测试文件放哪、怎么命名 | `scripts/tests/`，`<前缀>-<单号小写>.test.mjs` |
   | 全量测试 | `npm test` |
   | 静态检查 | `npm run lint` |
   | 覆盖率报告 | `npm run test:coverage`（Node 内置的测试覆盖率机制） |
   | 条目用例文档 | `test-cases.md`（项目既有名称为 `testcase.md` 时沿用） |
   | 共享库目录 | `scripts/lib`；边界由静态检查规则 `atb/no-business-imports-in-lib` 守护 |
   | 等待真实时间的写法（举例） | 用 `setTimeout` 模拟延迟 |

## 质量基线

- **所有文档说人话**：所有新建、修改和自动生成的文档都必须通俗易懂，按用途先讲清问题、结论、影响或操作，再给必要的技术细节；术语和缩写应解释，不能只堆编号、路径、命令、表格或日志。保留准确条件、固定格式和原始证据，不为了简化表达改变事实。具体写法见 [通俗文档指引](./agent-team-board/runtime/skills/references/plain-language.md)。
- **中英文同步**：界面文案集中在 scripts/web/i18n.js（中文原文为键：静态精确 EN / 动态 EN_DYNAMIC 插值），任何文案改动必须同步两语言并跑 i18n 相关测试（BUG-20260912-001）。
- **开源选型**：按 REQ-20260909-015 执行——优先复用成熟开源库并以依赖方式引入（npm），禁止复制库源码进仓库；License 仅用 MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense 白名单；引入时在该条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址）。
- **提交主题**：带条目编号，规范校验在 scripts/lib/commit-store.mjs（自动收口提交已按此生成）。

## 测试与拦截速查

| 场景 | 命令 / 处理 |
| ---- | ---- |
| 全量测试 | `npm test`（= `node --test scripts/tests/**/*.test.mjs`，递归发现全部用例） |
| 单个测试 | `node --test scripts/tests/<area>/<name>.test.mjs` |
| 覆盖率报告 | `npm run test:coverage`（`node --test --experimental-test-coverage`，内置报告仅参考，不设门槛） |
| 直写条目状态文件 / 置人工与系统专属状态被拦 | 改用 atb 子命令；接受 / 置计划请人工操作；置为 merged / done 都没有人工或 Agent 入口（分别随合回落账与发布自动完成），已合入条目不能退回、已完成条目不能驳回，回退由人工点「取消合入」/「取消发布」 |
| 无认领锁改源码被拦 | 先登记 → 人工接受并移入计划 → `atb claim` 认领后再改；根目录产品文档全集（README / GUIDE / CHANGELOG / FEATURES / AGENTS / DESIGN / LICENSE 及语言变体，`v.customDocs` 清单内自定义文档沿用，正文引用的本地图片同口径）无锁可直接改（REQ-20260918-002 / REQ-20260923-001 / REQ-20261216-001）；写目标工作区在非 dev/main 明确本地分支（如 codex/tdd-mock）时源码写入免锁（REQ-20261008-001，分支按写目标实时判定，非 Git / detached HEAD / 判定失败不豁免） |
| Bash 里 git commit 被拦 | 开发收口：`atb report` 后系统自动收口提交（源码、测试与条目文档；根第一层文档按「收口去向」处理——见「本仓库的开发与收口约定」），无需手工提交。文档讨论轮放行口径（REQ-20260917-002）：仅含 `agent-team-board/data/{requirements,bugs}/<条目ID>/` 条目目录用户数据 + 命令带 pathspec + 提交主题含条目编号（`doc: … REQ-/BUG-…`）三者同时满足才放行。产品文档放行口径（REQ-20260918-002 / REQ-20260923-001；REQ-20261216-001 扩展）：主仓内 pathspec 全为根第一层产品文档全集（含语言变体与 `LICENSE`）或其引用的本地图片 + 主题行「类型: 描述 单号」合规。条目独立工作区通道（REQ-20261216-001 SPEC-03）：命令落在条目工作区内 + pathspec 全为该工作区第一层产品文档或其引用图片（不带 glob / magic）+ 主题合规 + 该条目认领锁在效 + 无裸提交 / `-a` / `--amend`，五者同时满足放行，已提交的随收口 doc 组进 dev；无 pathspec 裸提交、范围含源码 / runtime 应用数据 / status.json、主题无单号、`--amend` 等不可静态核验形态仍拦 |

## 数据与发布协作

- 条目说明、设计、用例和报告保存在 `agent-team-board/data/`，随 Git 管理（条目创建与删除由系统同步提交留痕——REQ-20260927-001 / REQ-20260923-004）；状态、锁、设置、确认留痕和执行账本保存在 `agent-team-board/runtime/`，仅本地留存，不作为发布文档提交。
- 编写发布材料时，以版本计划关联提交及其实际代码为依据。未发布版本计划的范围是当前所有已合入条目，发布成功时固化留痕；发布动作把 dev 合并进 main。需求文字、当前 dev 分支功能和文档提交本身都不能单独证明功能已进入该版本，已回退或入口隐藏的能力须按实际状态描述。
- 发布 README 链接同语言 CHANGELOG、FEATURES 与 GUIDE；GUIDE 是上手教程，按「安装 → 第一次使用 → 常见任务」组织，只写本版实际合入的功能；AGENTS 只写适用协作规则。完成文档不代表已验收、已合并或已发布，不擅自执行推送和部署。发布由人工在看板点「发布」发起：点下即按十三步动作清单执行（四项检查 → dev 全量测试与打包 → 合并 dev 到 main → main 全量测试与打包 → 打版本标签 → 推送 dev、main 与标签 → 版本计划置为已发布 → 发布到上架目标），任何一步失败即停，重试从失败步骤继续。版本号由发布检查需求提前写入 dev，发布时不再写回。Agent 不替人点击发布，也不自行执行远端推送与 npm 上传。
- 发布候选是已合入（merged）的条目（REQ-20261215-003）：代码合回 dev 即自动置为已合入并进入候选，已合入条目没有人工入口置为完成，发布成功后自动完成。
- 版本每次从不稳定变为稳定（REQ-20261215-004），系统自动创建发布检查需求：AI 开发按说明把版本号写入 dev 并逐份核对优化发布文档（README、GUIDE、CHANGELOG、FEATURES、AGENTS、DESIGN 及语言变体；根目录只保留一份许可证正文），需要优化的文档在开发该需求时修改并完成各语言翻译，处理结论留痕在条目 test-report.md，由人工对照验收标准核对。

## 文档地图

- 产品与运行入口：[README.md](./README.md)；上手教程：[GUIDE.md](./GUIDE.md)；本版变化：[CHANGELOG.md](./CHANGELOG.md)；功能说明：[FEATURES.md](./FEATURES.md)；设计说明：[DESIGN.md](./DESIGN.md)
- 开发本产品：本文件 + README.md；运行应用数据里的 `runtime/workspaces/` 登记各条目的独立工作区，条目工作区本身位于仓库同级 `<仓库名>-worktrees/` 下（本地留存）
- 使用本产品管理任务（任意项目）：[agent-team-board/runtime/skills/atb-req/SKILL.md](./agent-team-board/runtime/skills/atb-req/SKILL.md)（唯一权威）；收尾：agent-team-board/runtime/skills/atb-req/closeout.md；批量路线：agent-team-board/runtime/skills/atb-req/batch.md
- 工程单据（用户数据，进 git）：agent-team-board/data/；运行应用数据（本地留存）：agent-team-board/runtime/

## 双入口边界

- 本文件只写「**开发本产品**」的硬约束与仓库专属约定；skills/atb-req 只写「**使用本产品管理任务**」的数据规范与流程铁律。两边各管一域，不互相复制内容。
- 两个场景同时适用（在本仓库用本产品开发本产品）时：先读本文件获知硬约束，具体命令、流程与收口规则查 [agent-team-board/runtime/skills/atb-req/SKILL.md](./agent-team-board/runtime/skills/atb-req/SKILL.md)。
