# REQ-20261221-005 公共接口清单与一致性规则：新建 arch 目录，用 lint 保证清单、路由导出、栈对象三者一致

- 状态：accepted（已接受，AI 分析完善中）
- 创建：2026-12-21T08:09:35.112Z
- 关联：REQ-20261218-002（建立 `stack-support` 栈目录、语言路由与启动门禁）、REQ-20261221-011（把 `arch/` 目录纳入受保护路径，本单的后继）、REQ-20261220-004（受保护路径能力）

本单是一组条目的第 1 条。这一组要达到的目标是：技术栈相关的判断、命令和结果解析，业务代码只能经 `stack-support` 的公共接口完成；AI 不能私自添加公共接口。整组怎么拆、各条的先后，见 design.md「拆分总览」。

## 描述

### 背景

ATB 支持多种技术栈（JS、TS、Swift）。技术栈目录 `scripts/lib/stack-support/` 里的 `lang-router.mjs` 是公共接口的唯一门面，业务代码通过它问「项目是什么技术栈」、取某个语言的栈对象，再调用测试、lint、打包等方法。

公共接口本身现在没有一份明确的清单，也没有东西能发现它被悄悄改动：

- **接口有多少、叫什么，只能读源码才知道。** 门面有 8 个导出函数，栈对象有 4 个分组、每组若干方法，全部写在 `lang-router.mjs` 的装配代码里。
- **检查散落在两处，而且都查不到「多出来的」。** 启动门禁 `f_ensureStackSupport` 按 `scripts/atb.mjs` 里一张手写的必选方法表核对，缺方法才报错；多出一个方法、多导出一个函数，不会触发任何检查。「哪些方法必选」这张表和接口本身是两份各写各的记录。
- **启动门禁耦合在业务入口里。** 每次 ATB 命令一启动，`atb.mjs` 就先跑一遍目录核对。这是开发期才需要的架构检查，却让每个命令入口都背上这段逻辑，还多出两张要人工维护的表。
- **接口一直在被各条目按需追加。** `stack-support` 建立后被 11 个条目改过，Swift 的 5 个协作方法、TS 的 2 个函数都是这样加进来的。
- **「新增接口要在分析阶段提出、写进规格」只是口头约定。** 接入指南只写了新增接口的技术步骤，没有写什么时候可以加、由谁确认。

### 目标

1. 公共接口有一份清单，放在仓库的架构控制目录 `arch/` 下，是接口的唯一事实源。
2. 清单和实际代码必须一致，不一致时 lint 直接报错并指出差异项。
3. 原来启动门禁做的检查搬进 lint，启动门禁从业务入口里删掉。
4. 新增或修改公共接口的流程约定写进文档。

## 规格

- SPEC-01：新建 `arch/` 目录，作为架构控制配置的目录：目录下都是 JSON 纯数据文件，每个文件定义一类架构控制点，不含任何代码和依赖。公共接口清单是其中一份文件，文件名定为 `stack-public-api.json`（即 `arch/stack-public-api.json`），逐项列出：门面 `lang-router.mjs` 的全部导出函数名（顶层 `exports` 字符串数组）；每种语言下每个分组的分组名与全部方法名（顶层 `groups` 对象，键为分组名即栈文件类型名，每组 `methods` 按语言、再按「方法名 → 布尔」列出，方法名是栈对象上的裸名，`version` 常量不是方法、不入清单）；每个分组在哪些语言下必须提供（每组 `requiredIn` 字符串数组）、哪些方法必选（布尔值，true 为必选、false 为可选）。清单内容与 `lang-router.mjs` 现状完全一致。
- SPEC-02：新增一条本地 lint 规则（放在 `scripts/lint/atb-local-plugin.mjs`，规则名 `atb-local/stack-api-manifest-consistency`），经根配置 `eslint.config.mjs` 以 error 级接线到 `scripts/lib/stack-support/` 目录（`lang-router.mjs` 与各语言契约文件都在检查范围内——扩展名比对需要读到各语言 `code-parser` 的声明），核对三处完全一致：清单；`lang-router.mjs` 的实际导出；`i_stackOf(语言)` 对清单里每种语言实际返回的分组与方法。多一项、少一项、名字对不上都报错，并指出是哪一项、在哪一处多出来或缺失；清单与代码一致时零诊断。
- SPEC-03：删除启动门禁。`scripts/atb.mjs` 的 `f_ensureStackSupport` 及其调用点（`refine next`、`loop prompt`、`serve` 三处）、必选方法表 `f_REQUIRED_STACK_METHODS`、语言清单 `f_STACK_ROUTE_LANGUAGES` 一并删除。门禁原来做的三项检查搬进 SPEC-02 的 lint 规则：每个分组的版本号必须是 1（读代码里各分组的 `version` 常量，版本期望不来自清单）；清单里标为必选的分组和方法每种语言都要有；`code-parser` 声明的扩展名在不同语言之间不能重复。「必选」的信息从清单里读，不再另写一张表。`lang-router.mjs` 的 `f_ROUTE_LANGUAGES` 与 `i_stackLanguages`、`i_stackLanguagePattern` 有业务用途（code-ref 围栏正则与前端白名单的语言清单来源），本单保留不动。
- SPEC-04：技术栈接入指南 `skills/references/stack-support.md` 第一节同步修订：新增语言或分组的步骤里，与启动门禁有关的两步（追加门禁语言清单、登记必选方法表）删除，改为「在 `arch/` 清单里登记」；文中对启动门禁的描述改为「由 lint 在开发期检查」。指南随 npm 包分发，新增文字不得出现完整条目编号（打包 skills 文档全文无单号的既有门禁照常适用）。
- SPEC-05：对外方法的命名约定写进 `lang-router.mjs` 的头注释和技术栈接入指南：对外方法用裸名，同一能力在不同语言下同名。现有接口的改名不在本单（见 REQ-20261221-006）。
- SPEC-06：流程约定写进四份文档：技术栈接入指南第七节、`atb-refine` 技能、`atb-dev` 技能、根 `AGENTS.md` 及其英文版 `AGENTS_en.md`。约定内容：新增、修改、删除公共接口，必须在需求的分析阶段提出，并在条目规格里逐项列出要加、要改、要删的接口；开发阶段不得自行增加。两份技能随包分发，新增文字同样不得出现完整条目编号；`AGENTS.md` 与 `AGENTS_en.md` 内容对应一致。

### 界面展示

本单不涉及界面改动：全部产物是仓库内的架构控制目录（`arch/`）、ESLint 规则与文档文字，没有看板页面或交互控件的调整，不提供 ui-demo.html 演示。

## 验收标准

- [ ] SPEC-01：`arch/stack-public-api.json` 存在且为合法 JSON；`exports` 与 `lang-router.mjs` 的实际导出完全一致（8 个函数）；`groups` 覆盖 js、ts、swift 三个语言的全部分组与方法（与 `i_stackOf` 实际装配一致，swift 没有 release-info），`requiredIn` 与各分组实际提供的语言一致。
- [ ] SPEC-01：必选标记与现行启动门禁必选方法表一致：lintest-info 六个（testOne / testFile / testAll / lintestAll / lintestAllWithCoverage / parseResults）、package-info 七个（getName / getVersion / getDependencies / setVersion / getLitenviDependency / getLintDependency / getLintConfigFile）、release-info 两个（pack / target）、code-parser 三个（locate / listMethods / extensions）标 true，其余方法标 false。
- [ ] SPEC-02：人为在 `lang-router.mjs` 多导出一个函数、少导出一个函数、多装配一个方法、少装配一个方法，四种情况 `npm run lint` 都报错并指出差异项；恢复后通过。
- [ ] SPEC-02：人为在清单里多写一个方法、漏写一个已有方法，lint 都报错并指出差异项（清单侧改动与代码侧探针走同一套差集比对，两侧互为镜像）。
- [ ] SPEC-02：栈目录完好的仓库上，`npm run lint` 对 `scripts/lib/stack-support/` 零本规则诊断。
- [ ] SPEC-03：人为把某个分组的版本号改成 2、去掉清单里标为必选的一个方法、让两个语言的 `code-parser` 声明同一个扩展名，三种情况 lint 都报错并指出问题。
- [ ] SPEC-03：`scripts/atb.mjs` 里不再有 `f_ensureStackSupport`、`f_REQUIRED_STACK_METHODS`、`f_STACK_ROUTE_LANGUAGES`；三个命令入口（`refine next`、`loop prompt`、`serve`）的目录核对调用点随符号一并删除。
- [ ] SPEC-03：合入前后，一个栈目录完好的仓库行为不变，所有命令照常可用。
- [ ] SPEC-04：接入指南里不再有追加门禁语言清单、登记必选方法表的步骤，不再出现 `f_STACK_ROUTE_LANGUAGES`、`f_REQUIRED_STACK_METHODS`、`f_ensureStackSupport`；「在 `arch/` 清单里登记」与「由 lint 在开发期检查」两句话可检索。
- [ ] SPEC-05：`lang-router.mjs` 的头注释和接入指南写明了命名约定（对外方法用裸名，同一能力在不同语言下同名）。
- [ ] SPEC-06：四份文档都能找到「新增、修改、删除公共接口须在分析阶段提出并在规格里逐项列出；开发阶段不得自行增加」的约定；打包的分发文档（指南与两份技能）不出现完整条目编号。

## 明确不做

- 不把 `arch/` 登记进受保护路径（REQ-20261221-011 负责，它依赖 REQ-20261220-004 先合入）。
- 不改任何现有接口的名字和行为。
- 不做「接口变更必须带条目编号」的检查，也不做「收口时核对接口变更是否在规格里声明过」的检查。
- 不删除 `lang-router.mjs` 的 `f_ROUTE_LANGUAGES`（code-ref 围栏正则与前端白名单还在用它，详见 design.md「风险与边界」）。
- `arch/` 是否随 npm 包分发不在本单规格内：一致性规则只在开发本仓库时经 `npm run lint` 运行，`eslint.config.mjs` 与 `scripts/lint/` 本身不随包分发；打包清单要不要加 `arch` 由开发在设计阶段定，不影响本单验收。
