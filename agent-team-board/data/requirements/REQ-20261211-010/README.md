# REQ-20261211-010 技能重组：atb-req / atb-refine / atb-dev，分析与开发按 1.0 / 2.0 和技术栈分文件，重写描述入口词，自研规则移出插件

- 状态：submitted（待人工接受）
- 创建：2026-12-11T09:35:24.444Z

## 描述

## 背景

插件包里的 skills/ 目录整体分发给所有用 ATB 管理的项目，ATB 自己也只是其中一个。两者的区别只在项目自带的 AGENTS.md：ATB 的 AGENTS.md 有技能指针兜底，其他项目没有，只能靠插件技能的描述自动触发，或靠看板生成的提示词给路径。所以两边的技能共用一份。

技能只覆盖需要 Agent 参与的三个阶段：需求管理（登记、认领、上报、收口）、需求分析、需求开发。需求测试是跑测试用例，需求检视是看关键变更点，暂时不需要 Agent 参与，不为它们写技能文档。

现在的问题：只对 ATB 这个项目成立的自研规则（atb-test-writing.md、访问级别口径、「开发 ATB 本体时先读…」）也随包分发；ATB 流程规则（用例登记、规格逐项对应核对）散在两个方法技能里；同一条规则在 SKILL.md、worker-spec.md、代码生成的调度提示词、commands/dev.md、AGENTS.md 里各有一份且互不一致；分析与开发没有区分「是否引入 litenvi」和技术栈，1.0 的做法只以碎片形式存在。

现状核查（分析领取时点）：插件源仓库 skills/ 下只有三个技能目录——agent-team-board/（SKILL.md、worker-spec.md、batch-execution.md、dev-closeout.md、atb-test-writing.md）、litenvi-refine/（SKILL.md、agents/openai.yaml、references/{node,swift,plain-language,test-comments,test-entry}.md）、litenvi-dev/（SKILL.md、agents/openai.yaml）；另有 .claude/skills/atb-test-writing 悬空软链接（指向已不存在的 .trae 目录）。四份命令文件（commands/req、bug、dev、board.md）的 frontmatter 都声明 `skills: agent-team-board`。提示词策略集中在 scripts/lib/litenvi-policy.mjs：引入 litenvi 的项目把整段策略文字（依赖接入、三段式、登记门槛等）内联进提示词并指向 `skills/litenvi-refine|litenvi-dev/SKILL.md`；未引入的项目只注入 JS 规则指引，不给任何技能路径。发版「AI 技能核对」的检测（scripts/lib/skills-check-store.mjs `i_detectSkillDocs`）只认 skills/ 下带 SKILL.md 的目录。当前没有任何扩展机制：插件技能不会去读用户项目里的任何补充文件（扩展机制由 REQ-20261211-011 引入，本单只预留指引）。

## 痛点

- 受管项目装了插件后会读到与己无关、甚至写着「不要混用」的 ATB 自研文档。
- 规则多处重复，改一处漏一处：worker-spec.md 仍写「补用例跑红」「上报后待人工确认」，与调度提示词和现行规则矛盾；/dev、/board 命令说明仍写「人工确认完成」「拖拽换列」等已下线的能力。
- 批量开发路线不保证加载需求管理技能：调度提示词和 worker-spec.md 都没有指向主技能与收尾规则。
- 插件技能的 description 是其他受管项目唯一的自动触发入口，但现有描述覆盖不到不带单号的常见说法（如「帮我提个 bug」「把用例补全」），三条描述也互相分不开。
- 未引入 litenvi 的项目仍要读完整份含 litenvi 内容的技能；代码把整段策略文字内联进提示词，技能里再写一遍。
- ATB 仓库的 AGENTS.md 每个会话必然加载，约 1.5 万字符，大量内容与技能文档重复。

## 规格

### 正常流程

目标目录结构（ATB 仓库内，本单完成后）。skills/ 既是插件源码目录，也整目录打包分发；带 -ext 后缀的扩展技能目录由 REQ-20261211-011 引入，不在本单范围。

```
agent-team-board/
├── AGENTS.md                      # 只留硬约束、ATB 专属内容、指向 atb-req 的指针
├── commands/                      # req / bug / dev / board，对接 atb-req
└── skills/                        # 插件源码，整目录打包分发
    ├── atb-req/
    │   ├── SKILL.md               # 入口：何时使用、数据规范、状态机、领取 / 上报 / 回执、路由、扩展指引
    │   ├── closeout.md            # 原 dev-closeout.md
    │   ├── batch.md               # worker-spec.md 与 batch-execution.md 合并
    │   └── atb-test-writing.md    # 暂留，只剩 ATB 专属内容，由 REQ-20261211-011 迁出
    ├── atb-refine/
    │   ├── SKILL.md               # 路由器与主干
    │   ├── core.md                # 含 code-ref 语法与用例文档结构
    │   ├── v1.md
    │   ├── v2.md
    │   └── tech/                  # 按技术栈分文件
    │       ├── node.md
    │       └── swift.md
    ├── atb-dev/
    │   ├── SKILL.md               # 路由器与主干
    │   ├── core.md
    │   ├── v1.md
    │   ├── v2.md
    │   └── tech/
    │       ├── node.md
    │       └── swift.md
    └── references/                # 两个以上技能共用的文档，进发版核对
        ├── plain-language.md
        ├── test-comments.md
        ├── test-entry.md
        ├── access-levels.md
        └── test-writing.md        # 本单新增
```

每个场景的读取顺序：登记与上报读 atb-req 的 SKILL.md 与 closeout.md；看板批量开发读 batch.md、atb-req 的 SKILL.md、atb-dev 的 SKILL.md，再按模式读 v1.md 或 v2.md 和对应技术栈文件；分析同理读 atb-refine。未引入 litenvi 的项目不会读到 litenvi 的内容，反之亦然。

- SPEC-01 三个插件技能改名为 atb-req、atb-refine、atb-dev，并同步全部引用位置。agent-team-board 改为 atb-req（需求管理），litenvi-refine 改为 atb-refine（需求分析），litenvi-dev 改为 atb-dev（需求开发）；各技能 frontmatter 的 name 与 description、目录名、技能内互链、agents/openai.yaml 里的 $技能名 引用、代码里按技能名拼路径的位置（scripts/lib/litenvi-policy.mjs）一并更新。
  - 旧目录 skills/agent-team-board、skills/litenvi-refine、skills/litenvi-dev 在本单完成后不再存在；三份插件清单（.zcode-plugin / .codex-plugin / .claude-plugin）声明的是整个 skills/ 目录，无需逐技能路径改动。
- SPEC-02 /req /bug /dev /board 四个命令对接 atb-req。四份命令文件的 frontmatter skills 声明改为 atb-req，正文里引用的技能文档路径同步改为 atb-req 目录（含 closeout.md 收尾规则）。
- SPEC-03 插件 skills/ 目录按上方目标结构重组。atb-req/ 含 SKILL.md、closeout.md（原 dev-closeout.md）、batch.md（worker-spec.md 与 batch-execution.md 合并）、atb-test-writing.md（暂留）；atb-refine/ 与 atb-dev/ 各含 SKILL.md、core.md、v1.md、v2.md 和 tech/node.md、tech/swift.md；两个以上技能共用的文档放 skills/references/（plain-language.md、test-comments.md、test-entry.md、access-levels.md、test-writing.md）；只有一个技能使用的文档留在该技能目录内。原 litenvi-refine/references/ 的 node.md、swift.md 按内容归入各技能 tech/，references/ 不再收单技能文档。
- SPEC-04 模式与技术栈判定只有一处，提示词给出判定结果与应读文件路径。判定标准与 scripts/lib/litenvi-policy.mjs 一致：项目清单声明 litenvi-node 或 litenvi-swift 为 v2，否则为 v1；package.json 为 Node，Package.swift 或 Xcode 工程为 Swift。看板生成的 AI 分析、AI 开发提示词直接给出判定结果、技术栈和技能文件路径——未引入 litenvi 给 v1.md 路径；已引入给入口 SKILL.md、v2.md 和对应 tech 文件路径；技能内不再要求 Agent 另行核对配置；用户自己发起时由 SKILL.md 按同一标准路由。模式开关只有一个：是否引入 litenvi；atb lint 规则不是独立开关，作为模式内的条件段（项目启用对应规则时才读）。
- SPEC-05 通用技能里只保留换了受管项目仍成立的内容，只对 ATB 成立的内容移出插件技能。现在散在两个方法技能里的 ATB 流程规则（完善回执的测试登记门槛、开发新增用例登记、规格逐项对应核对）归到 atb-req；「开发 ATB 本体时先读…」类 ATB 专属表述不再出现在通用技能文档。
- SPEC-06 每个通用技能的 SKILL.md 开头写一句扩展指引：动手前检查项目根下是否存在 skills/<本技能名>-ext/SKILL.md（即 atb-req-ext、atb-refine-ext、atb-dev-ext），存在则读它，作为本技能在本项目的补充。扩展技能的命名细则和目录内其他文件的组织由 REQ-20261211-011 定义；本单只保证通用技能会去读它。
- SPEC-07 atb-req 的 SKILL.md 是需求管理入口：何时使用、数据规范、状态机、领取 / 上报 / 回执，以及「要分析读 atb-refine、要开发读 atb-dev」的路由。
- SPEC-08 worker-spec.md 与 batch-execution.md 合并为 atb-req/batch.md，作为批量路线的唯一真源。dev-closeout.md 并入或更名为收尾规则 atb-req/closeout.md；系统快照到 runtime/dispatch/worker-spec.md 的内容取自 batch.md，快照路径与刷新行为不变。
- SPEC-09 atb-refine 与 atb-dev 各有 v1.md，写清未引入 litenvi 的做法：分析只补条目文档；开发阶段补用例；验证范围按项目原有要求，要求全量则全量。
- SPEC-10 atb-refine 与 atb-dev 各有 v2.md，写清已引入 litenvi 的做法：分析产出红灯用例并登记；开发只改实现、跑 lint 和本单关联用例；新增用例登记与规格逐项对应；litenvi 能力缺口流程。门面装配等按技术栈的内容放 tech/。
- SPEC-11 atb-refine 与 atb-dev 各有 core.md，收与模式无关的方法。分析侧：需求按背景、痛点、规格，Bug 按问题现象、复现步骤、预期行为，用例影响推导，用例文档结构，断言链与断言维度；开发侧：不改验证标准、UI 样式一致、文档通俗、发现问题的处理、验证与交付的原则。atb-test-writing.md 里的 code-ref 引用语法与用例文档结构并入 atb-refine/core.md，atb-req 的用例登记规则链接过去。
- SPEC-12 两技能的 tech/ 下按技术栈分文件（node.md、swift.md），收门面装配、依赖接入、ESLint 执行指引等技术栈内容；目录名取 technology 的前半，表达「按技术栈区分」。
- SPEC-13 references/access-levels.md 与 references/test-entry.md 按条件表述写成通用内容：写「项目启用对应规则时」该怎么做，不写「ATB 的口径」；随 atb-eslint-plugin 对外的 lint 规则内容保持一致。
- SPEC-14 atb-test-writing.md 的通用内容抽出来成 skills/references/test-writing.md，atb-refine 与 atb-dev 共用：测试设计原则（等可观察条件再断言、否定断言防假通过、过渡态先稳住再等、不用固定睡眠、读两次等）和断言规则（具名回调、四要素注释、带诊断消息、断言写在用例内、helper 不断言、先断言基线）与 atb-refine 现有「编写并运行 Blackbox 用例」一节合并。atb-test-writing.md 不再重复这些通用内容，只留 ATB 专属要求，文件随技能改名暂留插件包内，由 REQ-20261211-011 的扩展机制落地时迁出。
- SPEC-15 三条技能 description 重写：入口词放在前半句，按用户动作区分（登记与流程 / 分析与写用例 / 开发与修复）。atb-req 覆盖不带单号的说法（登记需求、提 bug、认领、上报、已计划、待测试、AI 开发 / AI 分析）；只写「什么时候用」，不写技能内部结构。REQ-20260902-001 对主技能描述的「需求 / 认领 / 提需求」类泛化词禁令在本条范围内对 atb-req 放开，其余泛化词（如 submitted / accepted / done / 待对齐等状态英文词）禁令保留。
- SPEC-16 看板生成的 AI 分析、AI 开发提示词瘦身：只保留判定结果、技术栈和技能文件路径，现在内联的策略文字移入对应的 v2.md 与 tech/ 文件，提示词与技能文档不重复同一段策略。
- SPEC-17 批量路线必须确定读到 atb-req 的流程与收尾规则：主调度提示词与 batch.md 都指向 atb-req 的 SKILL.md 与 closeout.md，执行者按提示词和批量执行规范能走通登记、认领、上报、收口。
- SPEC-18 过时内容按现状修正：batch.md（原 worker-spec.md）里「补用例跑红」「上报后条目保持 in-progress 待人工确认」等与现行规则矛盾的表述，commands/dev.md 与 commands/board.md 里「人工确认完成」「驳回完成」「拖拽换列」等已下线能力的说明，删除或改写为现行口径（待测试随版本发布自动完成、人工操作只有接受 / 置计划 / 取消合入 / 取消发布等）。
- SPEC-19 ATB 根 AGENTS.md 只去掉与通用技能重复的流程说明，保留硬约束、只对 ATB 成立的内容和对 skills/atb-req/SKILL.md 的指针；AGENTS_en.md 同步。
- SPEC-20 清理遗留：删除悬空软链接 .claude/skills/atb-test-writing（指向已不存在的 .trae 目录）；三个技能正文里「本技能保留原名称以兼容现有调用」一句删除。
- SPEC-21 发版「AI 技能核对」的检测范围扩大到 skills/references/ 下的文档：现行检测只认带 SKILL.md 的技能目录，references/ 没有 SKILL.md 不会被列出；调整检测规则（scripts/lib/skills-check-store.mjs 的 i_detectSkillDocs），让 references/ 下的文档进入检测清单并按现行流程核对、回执、合并；「skills/ 根下散落的文档和无关目录不算」的既有行为保留。

### 异常流程

- SPEC-22 项目根下不存在 skills/<技能名>-ext/SKILL.md 时流程不受影响：执行者读完通用技能照常进行，不报错、不额外读取；项目里写了扩展内容且与通用技能冲突时，执行者按通用技能执行，扩展不覆盖通用规则。
- SPEC-23 检测兜底行为保留：skills/ 根下散落的 .md、没有 SKILL.md 的无关目录、非 .md 文件仍不算技能文档；项目根 skills/ 下没有任何可检测文档时，「AI 技能核对」启动仍被拒绝并提示「未检测到技能文档」。

### 界面展示

本单不涉及界面改动：SPEC-21 只把 skills/references/ 下的文档加入「AI 技能核对」的检测清单来源，「文档与翻译」页沿用现有的技能及配套文档清单渲染、核对按钮与人工确认交互，无布局、控件、文案状态的新增或调整，因此不提供 ui-demo.html 演示。正文提到的「拖拽换列」等仅是待删除的过时命令说明文字，不是界面变更。

### 验收条件

- npm 包与三份插件清单的打包产物中，技能为 atb-req、atb-refine、atb-dev 三个，另有 skills/references/；不含 ATB 自研技能目录。
- 未引入 litenvi 的受管项目：看板 AI 分析、AI 开发提示词给出 v1 文件路径，执行者按路径能读到完整流程与做法，全程不要求读 litenvi 内容。
- 已引入 litenvi 的受管项目：提示词给出 v2 文件路径和对应技术栈文件路径，策略文字与技能文档不重复。
- 批量开发路线上，执行者按提示词和批量执行规范能确定读到 atb-req 的流程与收尾规则。
- 项目根下存在 skills/<技能名>-ext/SKILL.md 时，执行者读完通用技能 SKILL.md 后会去读它；扩展内容与通用技能冲突时按通用技能执行；不存在时流程不受影响。
- ATB 仓库内：/dev 与批量路线读到的流程规则一致，无互相矛盾的表述。
- skills/references/test-writing.md 存在，atb-refine 与 atb-dev 都链接到它；atb-test-writing.md 中不再重复这些通用内容。
- 发版「AI 技能核对」能列出 skills/references/ 下的文档并接受回执；skills/ 根下散落的文档仍不被列出。
- 三条 description 覆盖上述入口说法；lint 与本单关联用例通过，全量测试通过。

### 不在范围

- 不修改其他受管项目的 AGENTS.md，atb init 不向其写入任何内容。
- 不改变钩子行为与状态机。
- 不为需求测试、需求检视编写技能文档。
- AI 测试将下线：本单不整理它的提示词，也不维护它对分析与开发技能的借用关系；下线由 REQ-20261210-011 处理。
- 不新增对 Node、Swift 以外技术栈的支持。
- 项目技能的存放位置、命名细则、Git 管理和经验技能化的提醒，由 REQ-20261211-011 提供；本单只在通用技能里预留扩展指引。

## 验收标准

- [ ] skills/ 重组为 atb-req / atb-refine / atb-dev / references 四个目录，旧目录与悬空软链接清除，打包产物与三份清单核对通过（SPEC-01/02/03/20）。
- [ ] 提示词只给判定结果与技术栈、技能文件路径（v1 / v2 + tech），与技能文档无重复策略（SPEC-04/09/10/16）。
- [ ] ATB 流程规则与批量真源归一到 atb-req（SKILL.md、closeout.md、batch.md），过时表述修正（SPEC-05/07/08/17/18）。
- [ ] 通用技能预留 -ext 扩展指引且写明冲突以通用为准（SPEC-06/22）。
- [ ] references/ 共用文档成立：test-writing.md 抽取共用、access-levels / test-entry 条件化（SPEC-11/13/14）。
- [ ] 三条 description 覆盖不带单号的入口说法（SPEC-15）。
- [ ] AGENTS.md / AGENTS_en.md 瘦身并指向 atb-req（SPEC-19）。
- [ ] 发版技能核对能列出 references/ 文档、保留既有排除行为（SPEC-21/23）。
