# 设计 — REQ-20261211-010 技能重组：atb-req / atb-refine / atb-dev，分析与开发按 1.0 / 2.0 和技术栈分文件，重写描述入口词，自研规则移出插件

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 实施记录

### 目录映射（旧 → 新）

| 旧位置 | 新位置 | 处理 |
| --- | --- | --- |
| skills/agent-team-board/SKILL.md | skills/atb-req/SKILL.md | 重写为需求管理入口：扩展指引、路由（atb-refine / atb-dev）、数据规范、状态机与铁律、用例登记与上报核对合同、CLI 速查、批量概览、/dev 骨架、调度规则、Status Board、常见错误 |
| skills/agent-team-board/dev-closeout.md | skills/atb-req/closeout.md | 更名迁移（收尾规则），口径不变 |
| skills/agent-team-board/worker-spec.md + batch-execution.md | skills/atb-req/batch.md | 合并为批量唯一真源；「上报后条目保持 in-progress 待人工确认」改为现行口径（待测试随版本发布自动完成）；TDD 步骤改为按 litenvi 分态表述；保留快照路径 runtime/dispatch/worker-spec.md |
| skills/agent-team-board/atb-test-writing.md | skills/atb-req/atb-test-writing.md | 只留 ATB 专属（流程铁律、本仓规则清单、依赖接入、骨架、设计铁律专属部分、用例骨架）；通用测试设计原则与断言规则迁出 |
| skills/litenvi-refine/SKILL.md | skills/atb-refine/{SKILL.md, core.md, v1.md, v2.md, tech/node.md, tech/swift.md} | SKILL.md 留适用范围、四道固定检查、路由与交接；core.md 收三段式、用例影响推导、用例文档结构与 code-ref 语法、断言链与断言维度；v1/v2 分模式；原 references/node.md、swift.md 归入 tech/ |
| skills/litenvi-dev/SKILL.md | skills/atb-dev/{SKILL.md, core.md, v1.md, v2.md, tech/node.md, tech/swift.md} | SKILL.md 留适用范围与路由；core.md 收不可改验证标准、UI 样式一致、发现问题处理、验证与交付；v1/v2 分模式；Node/Swift 技术栈内容进 tech/ |
| skills/litenvi-refine/references/{plain-language,test-comments,test-entry}.md | skills/references/ 同名文件 | 迁移；test-entry/access-levels 按条件表述改写（「项目启用对应规则时」），test-comments 链接随目录更新 |
| （atb-test-writing.md 内通用断言/设计原则 + litenvi-refine SKILL.md「编写并运行 Blackbox 用例」断言节） | skills/references/test-writing.md | 新建共用参考；atb-refine 与 atb-dev 均链接 |
| （litenvi-dev SKILL.md 访问级别节 + atb-test-writing.md 访问级别节） | skills/references/access-levels.md | 新建条件化共用参考 |
| .claude/skills/atb-test-writing（悬空软链接） | 删除 | SPEC-20 |

### 关键决策

- **提示词只给判定与路径**（scripts/lib/litenvi-policy.mjs 重写）：`i_litenviInstructions` 未引入给入口 + v1.md 路径（不给 v2/tech），已引入给入口 + v2.md + tech/{node,swift}.md 绝对路径；原内联策略段（依赖接入、三段式细则、验证范围）全部移入对应技能文件。受已确认用例保护的两处合同文字保留在提示词里（分析：红灯登记/护栏不登记/领取时已有引用块不再要求红灯 + code-ref-js；开发：新增用例登记 test-cases.md + code-ref-js + 上报检查与规格映射 + 补齐重新上报 + README 规格对应）——case-registration SC-09/SC-10 与 dev-report-spec-mapping SC-09 要求提示词与技能同时可读；被点名的内联段（「业务通过 lite 门面访问环境」「背景 → 痛点 → 规格」「litenvi 项目测试策略」）已从提示词移除。
- **`i_applyLitenviPrompt` 的分态改写行为不变**（refine 把「需求只补 README」改写为补 README 与测试用例、develop 替换全量口径），未引入分支保持原提示词 + 追加 v1 指引。
- **批量真源**：batch.mjs 的 WORKER_SPEC_SRC 改指 skills/atb-req/batch.md，快照目标 runtime/dispatch/worker-spec.md 与刷新逻辑不动；主调度提示词（f_generatePrompt）新增一行指向 skills/atb-req/SKILL.md 与 closeout.md（SPEC-17）。
- **发版技能核对检测**：skills-check-store.mjs `i_detectSkillDocs` 把 skills/references/ 计入检测清单（skill 名记为 references），其余排除行为不变；启动拒绝文案同步提及 references；atb.mjs skillscheck 帮助文案同步。
- **migrate-layout.mjs / server.mjs 的本仓特例**（旧布局 batch-execution.md 迁入技能目录）随改名更新为 skills/atb-req（SPEC-01「同步全部引用位置」），探测标记改 skills/atb-req/SKILL.md。
- **守护测试改名**：config 分区守护文件按「技能目录名 = 守护文件名」在 lint 时登记（atb/no-undeclared-entry-in-test），因此三个旧名守护文件全部随实现改名：agent-team-board.test.mjs → atb-req.test.mjs（断言不变）、litenvi-dev.test.mjs → atb-dev.test.mjs（入口断言路由、v2.md 断言登记合同）、litenvi-refine.test.mjs → atb-refine.test.mjs（四道固定检查仍留在 atb-refine/SKILL.md，故只改读取路径、断言不动）。第三个文件不在分析登记表内，但同名规则对它同样成立——不改名 lint 必报未声明入口、运行必因旧路径不存在而失败。
- **页面夹具补齐 readdirSync**：已修订的 litenvi-test-scope / litenvi-req 用例按技能目录整体读取交付物（`environment.fs.readdirSync(root, { recursive: true })`），而 lite-board.mjs 的用例面 fs 适配只暴露 listDir——在 f_envFs 补一条 readdirSync 透传（lite-fs 本就支持 recursive options），不新增断言、不改动任何用例。
- **AGENTS.md / AGENTS_en.md 瘦身**：只留硬约束、本仓专属约定（工作区、收口不手工提交、技术栈对照表、质量基线、速查表、数据与发布协作）与指向 skills/atb-req 的指针；删除与技能重复的 TDD 细则、`atb refine done` 核验明细与旧技能路径；两语言同步。
- **description**（SPEC-15 + REQ-20260902-001 修订口径）：atb-req 前半句覆盖 /req /bug /dev /board、登记、提 bug、认领、上报、已计划、待测试、AI 分析 / AI 开发等入口词，并保留 atb / agent-team-board / Status Board / REQ- / BUG- 强信号；三条描述互不相同、无状态英文词。

### 锚点核对方式

以条目登记的 12 个红灯用例（scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs）与 8 个已修订既有用例为可执行合同：逐条读取其断言的路径与正则锚点（如 atb-req 目录须含 /护栏…不…登记|红灯/、/新增…用例…登记/、/规格…逐项对应|规格映射/；batch.md 须含 runtime/dispatch/worker-spec.md、loop next、run receipt、closeout.md；v1/v2/core 的内容锚点与单行正则），写文档时先对表再落笔；打包链接有效性（test-spec-skill、test-comments-skill 的包内链接解析）通过模拟 npm pack 用例验证。全部用例在本仓工作区实跑核对（见 test-report）。

