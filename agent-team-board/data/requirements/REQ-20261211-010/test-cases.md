# 测试用例 — REQ-20261211-010 技能重组：atb-req / atb-refine / atb-dev，分析与开发按 1.0 / 2.0 和技术栈分文件，重写描述入口词，自研规则移出插件

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数**：登记红灯用例 12 个（全部为本单新行为，分析阶段真实执行且为有效断言红灯，实现后转绿）；修订既有用例 8 个文件（随本规格修订期望，未单独登记为红灯，实现后转绿）；另有 2 个约定守护文件需随实现同步改名（见下表，实现前按旧名保持现状）。
- **测试文件与方法**：新登记用例集中在 `scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`（每例先经 mock agent 驱动真实 atb 入口，再核对随插件分发的技能与命令交付物；方法名见各规格条目内的引用块）。
- **红灯性质说明**：全部为「交付物尚不存在 / 行为尚未实现」的断言红灯（`existsSync` + `assert`，失败类型 `ERR_ASSERTION`），无占位断言；测试时间全部可控（无真实睡眠；异步等待走 mock agent 命令完成的可观察信号）。
- **环境边界**：真实仓库文件只读（lite-fs 排除真实仓库根透传）；提示词与技能核对用例的数据全部落 lite-fs 内存卷，经 mock agent 的宿主命令通道驱动完整 atb 生产逻辑，不 Mock 自研业务函数。

### 规格维度与用例映射

| 规格 | 用例 | 数量 |
| ---- | ---- | ---- |
| SPEC-01 改名与引用同步 | SC-01 | 1 |
| SPEC-02 命令对接 atb-req | SC-01 | （共用，计 1） |
| SPEC-03 目录结构重组 | SC-02 | 1 |
| SPEC-04 判定唯一与提示词路径化 | SC-12 | 1 |
| SPEC-05 ATB 专属内容移出 | SC-03 | 1 |
| SPEC-06 扩展指引 | SC-06 | 1 |
| SPEC-07 atb-req 入口职责 | SC-03 | （共用，计 1） |
| SPEC-08 批量真源合并 | SC-03 | （共用，计 1） |
| SPEC-09 v1 文件 | SC-04 | （共用，计 1） |
| SPEC-10 v2 文件 | SC-04 | （共用，计 1） |
| SPEC-11 core 文件 | SC-04 | （共用，计 1） |
| SPEC-12 tech 分文件 | SC-02 | （共用，计 1） |
| SPEC-13 references 条件表述 | SC-05 | （共用，计 1） |
| SPEC-14 test-writing 抽取共用 | SC-05 | （共用，计 1） |
| SPEC-15 description 重写 | SC-07 | 1 |
| SPEC-16 提示词瘦身 | SC-12 | （共用，计 1） |
| SPEC-17 批量路线读到 atb-req | SC-03 | （共用，计 1） |
| SPEC-18 过时内容修正 | SC-08、SC-09 | 2 |
| SPEC-19 AGENTS.md 瘦身 | SC-08 | （共用，计 1） |
| SPEC-20 清理软链接与兼容句 | SC-10 | 1 |
| SPEC-21 检测范围扩大 | SC-13 | （共用，计 1） |
| SPEC-22 扩展缺失与冲突兜底 | SC-06 | （共用，计 1） |
| SPEC-23 检测兜底行为保留 | SC-13 | （共用，计 1） |

登记去重后实际执行 12 例：SC-01、SC-02、SC-03、SC-04、SC-05、SC-06、SC-07、SC-08、SC-09、SC-10、SC-12、SC-13（编号无 SC-11：原「batch.md 合并」并入 SC-03 断言，编号跳过避免与既有 SC-11 守护用例混淆）。

### 用例影响（既有用例修订与承接）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| ---- | ---- | ---- | ---- | ---- | ---- |
| SC-01 分发包内的 ATB 测试规范只有一份且位于主技能目录 | scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs `testSpecShippedOnceInMainSkill` | SPEC-01/03：真源随主技能改名迁至 `skills/atb-req/atb-test-writing.md` | 输入不变（真实仓库 + 模拟 npm pack）；预期包内真源路径改为 `skills/atb-req/atb-test-writing.md` | 已修订：`f_SPEC` 与注释更新；实现前为红灯 | `node --test scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs` |
| SC-02 主技能 SKILL.md 有指向测试规范的可用入口 | 同文件 `testMainSkillLinksToSpec` | SPEC-01/02：主技能改名为 atb-req，入口链接随目录迁移 | 预期读取 `skills/atb-req/SKILL.md` 并按新目录解析相对链接 | 已修订（路径常量与基准目录） | 同上 |
| SC-03 通用 Node 分析指引链接到测试规范的新位置 | 同文件 `testNodeReferenceLinksToSpec` | SPEC-03/12：`litenvi-refine/references/node.md` 内容归入 `atb-refine/tech/node.md` | 预期链接源路径改为 `skills/atb-refine/tech/node.md` | 已修订 | 同上 |
| SC-04 / SC-05 站内链接在包内全部有效 | 同文件 `testSpecLinksResolveInPackage` / `testOldPathsKeepNoSpecBody` | SPEC-01/03：两份受检文档路径随改名更新 | 受检源列表改为 atb-req 两份文档；仓库递归扫描口径不变 | 已修订（源列表与注释） | 同上 |
| SC-01～SC-06 通用注释规范收录与三入口链接 | scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs `testGenericDocShippedOnce` 等 | SPEC-03/14：`test-comments.md` 迁至 `skills/references/`；三个入口路径随改名更新 | `f_DOC`→`skills/references/test-comments.md`；`f_MAIN_SKILL`→`skills/atb-req/SKILL.md`；`f_REFINE_SKILL`→`skills/atb-refine/SKILL.md`；`f_ATB_SPEC`→`skills/atb-req/atb-test-writing.md` | 已修订（四个常量与注释）；实现前红灯 | `node --test scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` |
| SC-NPM-01 单包收录用户文件并排除开发文件 | scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs `testNpmPackageFiles` | SPEC-01：打包清单钉住的主技能入口改名 | 钉住列表 `skills/agent-team-board/SKILL.md` → `skills/atb-req/SKILL.md` | 已修订 | `node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` |
| S2 泛化触发词已移除 | 同文件 `test_S2_泛化触发词已移除` | SPEC-15：atb-req 描述放开「登记需求 / 提 bug / 认领 / 上报」入口词 | 禁词表移除 `/提需求/`、`/认领/` 与「需求」单独出现禁令；保留状态英文词与「待对齐」禁令 | 已修订（README SPEC-15 注明对 REQ-20260902-001 的放开范围） | 同上 |
| S4 正文与命令入口未受影响 | 同文件 `test_S4_正文与命令入口未受影响` | SPEC-01/02/07：主技能改名、TDD 细文移至 atb-dev、入口按数据规范 / 状态机 / 路由核对 | 读取路径改 atb-req；章节断言改为数据规范 / 状态机 / 路由；dev.md 声明 `skills: atb-req` | 已修订 | 同上 |
| SC-SKILL-04-01 / 04-02 分析与开发技能的 ESLint 指引 | 同文件 `testRefineSkillUsesOfficialEslintApi` / `testDevSkillUsesOfficialEslintApi` | SPEC-03/12：Node 技术栈指引归入 `atb-refine/tech/node.md` 与 `atb-dev/tech/node.md` | 读取目标路径更新；内容锚点放宽为 `/不能伪造/` 以容忍并文改写 | 已修订 | 同上 |
| SC-09 完善指引说明领取前已有登记不再要求红灯 | scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs `testRefineGuidanceDescribesExistingRegistrationRule` | SPEC-01/05：refine 侧登记合同改由 atb-refine 目录整体承载 | 读取方式从单文件改为目录拼接 `f_packSkillText('atb-refine')`；断言不变 | 已修订 | `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` |
| SC-10 开发指引要求新增用例登记到用例文档 | 同文件 `testDevGuidanceRequiresRegisteringNewCases` | SPEC-01/05/10：dev 侧登记合同改由 atb-dev 目录整体承载 | 同上（`f_packSkillText('atb-dev')`） | 已修订 | 同上 |
| SC-09 开发指引说明上报会核对规格映射 | scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs `testDevGuidanceDescribesReportMappingCheck` | SPEC-01/05：规格映射合同由 atb-dev 目录整体承载 | 同上（目录拼接），标签改名「atb-dev 技能」 | 已修订 | `node --test scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` |
| SC-24 分发技能同步核验合同 | scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs `testPackedSkillContract` | SPEC-01/05：核验合同由 atb-refine 目录整体承载 | 同上（目录拼接） | 已修订 | `node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` |
| SC-LITENVI-SCOPE-01 引入后明确无需运行全量用例 | scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs `testLitenviExplicitTestScope` | SPEC-10/16：范围约定移入 atb-dev/v2.md，提示词给路径 | enabled 分支：提示词断言改为含 `atb-dev/v2.md` 路径；范围文字改从 atb-dev 目录整体读取断言 | 已修订 | `node --test scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs` |
| SC-LITENVI-SCOPE-02 分析说明规格影响并直接修改用例 | 同文件 `testAnalysisRevisesAffectedCases` | SPEC-16：影响说明与直接修订要求移入 atb-refine 技能文件 | 提示词 / 领取指令断言改路径；文字断言改 atb-refine 目录整体 | 已修订 | 同上 |
| SC-LITENVI-SCOPE-03 开发不得删改用例或修改 lint 规则换取通过 | 同文件 `testDevelopmentPreservesCasesAndLint` | SPEC-16：禁止性约束移入 atb-dev 技能文件 | 提示词断言改路径；文字断言改技能目录整体（含否定断言防残留） | 已修订 | 同上 |
| SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口 | 同文件 `testLitenviPhaseSkillEntrypoints` | SPEC-01/04/09/16：技能改名；未引入项目提示词给 v1 路径（原「未引入不新增技能指令」废止） | enabled：入口路径断言改 atb-refine / atb-dev 并加 v2 路径；disabled：改为断言 v1 路径与无 litenvi 依赖要求 | 已修订 | 同上 |
| SC-LITENVI-SCOPE-05 分析三段式及规格到用例的顺序 | 同文件 `testStructuredAnalysisInstructions` | SPEC-16：三段式等策略文字移入 atb-refine 技能文件 | 提示词 / 领取指令断言改路径；六条文字断言改技能目录整体 | 已修订 | 同上 |
| SC-LITENVI-01 清单依赖推导引入状态 | scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs `testLitenviManifestDerivation` | SPEC-04/09/16：声明即给 v2 / tech 路径；未声明给 v1 路径、无依赖要求 | 预期从「注入整段策略」改为「给技能文件路径」；未引入分支从「不出现 litenvi」改为「不出现依赖要求」 | 已修订 | `node --test scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs` |
| SC-LITENVI-02 Node 分析与开发提示词贯通 | 同文件 `testNodeLitenviWorkflow` | SPEC-04/16：Blackbox / lint 目标文字移入技能文件，提示词给路径 | 提示词断言改 atb-refine / atb-dev 路径；技能文字按 atb-dev 目录整体断言 | 已修订 | 同上 |
| SC-LITENVI-03 Swift 清单声明与无清单项目 | 同文件 `testLitenviStackSelection` | SPEC-04/12/16：Swift 栈给 tech/swift.md 路径；无清单给 v1 路径 | 同上口径修订 | 已修订 | 同上 |
| SC-LITENVI-04 未引入时保持原提示词并指向项目配置 | 同文件 `testLitenviDisabledCompatibility` | SPEC-09：未引入项目也获得 v1 技能路径（新增行为） | 新增 v1 路径断言；「不出现 litenvi」改为「不出现依赖要求」；JS 项目规范指路行保留 | 已修订 | 同上 |
| SC-LITENVI-06 混合技术栈分别引入对应依赖 | 同文件 `testLitenviMixedStacks` | SPEC-04/16：混合栈给出 tech/node.md 与 tech/swift.md 路径 | 依赖指令文字断言改双 tech 路径断言 | 已修订 | 同上 |
| SC-HIDDEN-DOC-01 使用文档不再列已删除模块的运行时目录 | scripts/tests/config/agent-team-board.test.mjs `test_SC_HIDDEN_DOC_01_…` | SPEC-01：主技能目录改名 atb-req | 读取路径需改为 `skills/atb-req/SKILL.md`；断言不变 | **随实现改名**：config 分区守护文件按「技能目录名 = 守护文件名」在 lint 时登记（`atb/no-undeclared-entry-in-test`），新名守护文件在目录存在前必然 lint 报错，故本文件在实现 atb-req 目录的同时改名迁为 `scripts/tests/config/atb-req.test.mjs` 并更新读取路径 | 实现后随全量 / 本单关联运行 |
| SC-11 打包的开发技能要求新增用例登记 | scripts/tests/config/litenvi-dev.test.mjs `testPackedDevSkillRequiresRegistration` | SPEC-01/10：开发技能改名为 atb-dev，登记合同在入口与 v2 分文件 | 读取需改为 `skills/atb-dev/SKILL.md` + `skills/atb-dev/v2.md`（入口断言路由、v2 断言登记合同） | **随实现改名**：同上口径迁为 `scripts/tests/config/atb-dev.test.mjs` 并按双文件读取修订 | 同上 |

执行命令（本轮验证范围）：

```bash
node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
npx eslint --max-warnings 0 scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
```

预期：登记的 12 例全部红灯（`not ok` + `code: 'ERR_ASSERTION'`，退出码 1）；被改文件 eslint 0 错 0 警。修订过的既有用例在本单实现前同样处于红灯（期望已指向重组后状态），实现后转绿。

### 基线刷新收口轮执行事实（2026-12-12）

本轮是开发上报被用例保护拦下后的基线刷新收口：上一轮开发（run-20261212-958）已在条目工作区完成全部实现并上报，因三个守护测试文件随实现改名，用例保护按认领基线判「已确认用例删除」而退回。本轮分析不改任何测试代码与业务源码，按当前工作区版本重新核实、留存用例基线，之后开发复上报即可放行。

**三个守护文件随实现改名的修订依据**：config 分区守护文件按「技能目录名 = 守护文件名」在 lint 时登记（`atb/no-undeclared-entry-in-test` 规则，见 skills/references/test-entry.md 与 design.md 实施记录「守护测试改名」）。技能目录改名为 atb-req / atb-refine / atb-dev 后，旧名守护文件必然 lint 报「未声明入口」，运行也必因旧技能路径不存在而失败，因此随实现改名属于本单改名规格（SPEC-01）的必要迁移：

- `scripts/tests/config/agent-team-board.test.mjs` → `atb-req.test.mjs`（影响表 SC-HIDDEN-DOC-01 行已登记）
- `scripts/tests/config/litenvi-dev.test.mjs` → `atb-dev.test.mjs`（影响表 SC-11 行已登记，按双文件读取修订）
- `scripts/tests/config/litenvi-refine.test.mjs` → `atb-refine.test.mjs`（不在分析登记表内，同一 lint 规则连带改名——四道固定检查守护仍读 skills/atb-refine/SKILL.md，只改读取路径、断言不动，见 design.md 实施记录）

**逐例核对结论**（对照改名前起点提交 51b43879 的旧文件逐字比对，test() 标题与正文逐例核对）：

- **atb-req.test.mjs**（原 agent-team-board.test.mjs，1 例 SC-HIDDEN-DOC-01）：用例标题与回调名不变，差异仅为读取路径 `skills/agent-team-board/SKILL.md` → `skills/atb-req/SKILL.md` 与注释更新；断言（doesNotMatch discussions/oncall）逐字不变。正文差异只来自迁移，断言语义未放宽。
- **atb-refine.test.mjs**（原 litenvi-refine.test.mjs，9 例 SC-01～SC-09）：九例标题与回调名全部不变，差异仅为 `SKILL_URL` 常量路径与输入注释更新；全部断言逐字不变。正文差异只来自迁移，断言语义未放宽。
- **atb-dev.test.mjs**（原 litenvi-dev.test.mjs，1 例 SC-11）：按影响表登记的修订执行——入口 SKILL.md 新增两条路由断言（含 v2.md、含 tech/node.md 或 tech/swift.md）；原三条登记合同断言（新增用例登记到 test-cases.md、code-ref-js 引用块、上报时检查）正则逐字保留，读取对象从单文件原文改为 v2.md 原文。断言语义未放宽，且净增入口路由断言。

**本轮真实执行结果**（工作区 agent-team-board-worktrees/REQ-20261211-010，全部通过）：

```bash
node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
# → tests 12 / pass 12 / fail 0
node --test scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
# → tests 90 / pass 90 / fail 0
node --test scripts/tests/config/atb-req.test.mjs scripts/tests/config/atb-dev.test.mjs scripts/tests/config/atb-refine.test.mjs
# → tests 11 / pass 11 / fail 0
npm run lint
# → 0 错 0 警
```

结论：登记的 12 例与全部受影响既有用例（含三个改名守护文件）实现后全绿，lint 通过；用例基线按当前工作区版本刷新，三个守护文件的改名属已登记修订依据内的迁移，无断言删除或放宽。


## 具体用例

### SPEC-01 改名与引用同步

三个插件技能改名为 atb-req、atb-refine、atb-dev，并同步全部引用位置。agent-team-board 改为 atb-req（需求管理），litenvi-refine 改为 atb-refine（需求分析），litenvi-dev 改为 atb-dev（需求开发）；各技能 frontmatter 的 name 与 description、目录名、技能内互链、agents/openai.yaml 里的 $技能名 引用、代码里按技能名拼路径的位置（scripts/lib/litenvi-policy.mjs）一并更新。

#### 正常流程

##### SC-01 三技能目录与引用同步改名（测试用例名「SC-01 三技能改名并同步引用」）：经真实 atb help 入口后读取交付物，断言新目录、frontmatter、旧目录删除与 openai.yaml 引用；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testThreeSkillsRenamedWithCommandBinding"}
```


### SPEC-02 命令对接 atb-req

/req /bug /dev /board 四个命令对接 atb-req。四份命令文件的 frontmatter skills 声明改为 atb-req，正文里引用的技能文档路径同步改为 atb-req 目录（含 closeout.md 收尾规则）。

#### 正常流程

##### SC-01 四份命令声明对接新主技能：逐份断言 commands/{req,bug,dev,board}.md frontmatter `skills: atb-req`；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testThreeSkillsRenamedWithCommandBinding"}
```


### SPEC-03 目录结构重组

插件 skills/ 目录按上方目标结构重组。atb-req/ 含 SKILL.md、closeout.md（原 dev-closeout.md）、batch.md（worker-spec.md 与 batch-execution.md 合并）、atb-test-writing.md（暂留）；atb-refine/ 与 atb-dev/ 各含 SKILL.md、core.md、v1.md、v2.md 和 tech/node.md、tech/swift.md；两个以上技能共用的文档放 skills/references/（plain-language.md、test-comments.md、test-entry.md、access-levels.md、test-writing.md）；只有一个技能使用的文档留在该技能目录内。原 litenvi-refine/references/ 的 node.md、swift.md 按内容归入各技能 tech/，references/ 不再收单技能文档。

#### 正常流程

##### SC-02 目标结构文件清单逐一存在：按 README「目标目录结构」逐文件断言，references/ 五份共用文档齐全且不收单技能技术栈文档；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testSkillDirectoryStructureWithTechFiles"}
```


### SPEC-04 判定唯一与提示词路径化

模式与技术栈判定只有一处，提示词给出判定结果与应读文件路径。判定标准与 scripts/lib/litenvi-policy.mjs 一致：项目清单声明 litenvi-node 或 litenvi-swift 为 v2，否则为 v1；package.json 为 Node，Package.swift 或 Xcode 工程为 Swift。看板生成的 AI 分析、AI 开发提示词直接给出判定结果、技术栈和技能文件路径——未引入 litenvi 给 v1.md 路径；已引入给入口 SKILL.md、v2.md 和对应 tech 文件路径；技能内不再要求 Agent 另行核对配置；用户自己发起时由 SKILL.md 按同一标准路由。模式开关只有一个：是否引入 litenvi；atb lint 规则不是独立开关，作为模式内的条件段（项目启用对应规则时才读）。

#### 正常流程

##### SC-12 提示词按项目清单判定给出技能文件路径：引入世界经 atb loop prompt / atb refine next 断言入口、v2 与 tech 路径且无内联策略；未引入世界断言 v1 路径与无依赖要求；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testPromptsPointToSplitSkillFiles"}
```


### SPEC-05 ATB 专属内容移出

通用技能里只保留换了受管项目仍成立的内容，只对 ATB 成立的内容移出插件技能。现在散在两个方法技能里的 ATB 流程规则（完善回执的测试登记门槛、开发新增用例登记、规格逐项对应核对）归到 atb-req；「开发 ATB 本体时先读…」类 ATB 专属表述不再出现在通用技能文档。

#### 正常流程

##### SC-03 atb-req 目录承载三条 ATB 流程规则：红灯登记门槛、开发新增用例登记、规格逐项对应核对均可在 atb-req 文档中读到；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testAtbReqCarriesFlowRulesAndRouting"}
```


### SPEC-06 扩展指引

每个通用技能的 SKILL.md 开头写一句扩展指引：动手前检查项目根下是否存在 skills/<本技能名>-ext/SKILL.md（即 atb-req-ext、atb-refine-ext、atb-dev-ext），存在则读它，作为本技能在本项目的补充。扩展技能的命名细则和目录内其他文件的组织由 REQ-20261211-011 定义；本单只保证通用技能会去读它。

#### 正常流程

##### SC-06 三个入口各写本技能的 -ext 指引：断言 skills/<名>-ext/SKILL.md 指引、冲突以通用为准与不存在兜底；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testExtensionPointerInSkillEntrypoints"}
```


### SPEC-07 atb-req 入口职责

atb-req 的 SKILL.md 是需求管理入口：何时使用、数据规范、状态机、领取 / 上报 / 回执，以及「要分析读 atb-refine、要开发读 atb-dev」的路由。

#### 正常流程

##### SC-03 入口职责与路由齐全：数据规范、状态机、领取、上报 / 收尾与到 atb-refine、atb-dev 的路由；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testAtbReqCarriesFlowRulesAndRouting"}
```


### SPEC-08 批量真源合并

worker-spec.md 与 batch-execution.md 合并为 atb-req/batch.md，作为批量路线的唯一真源。dev-closeout.md 并入或更名为收尾规则 atb-req/closeout.md；系统快照到 runtime/dispatch/worker-spec.md 的内容取自 batch.md，快照路径与刷新行为不变。

#### 正常流程

##### SC-03 batch.md 保留快照路径与流程合同：runtime/dispatch/worker-spec.md、loop next、run receipt、closeout.md 指引，旧 worker-spec.md 与 batch-execution.md 删除；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testAtbReqCarriesFlowRulesAndRouting"}
```


### SPEC-09 v1 文件

atb-refine 与 atb-dev 各有 v1.md，写清未引入 litenvi 的做法：分析只补条目文档；开发阶段补用例；验证范围按项目原有要求，要求全量则全量。

#### 正常流程

##### SC-04 v1 写未引入做法：验证按项目原有（含全量）、refine 只补条目文档、dev 补用例，且不把 litenvi 依赖接入写成要求；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testV1V2CoreSplitByMode"}
```


### SPEC-10 v2 文件

atb-refine 与 atb-dev 各有 v2.md，写清已引入 litenvi 的做法：分析产出红灯用例并登记；开发只改实现、跑 lint 和本单关联用例；新增用例登记与规格逐项对应；litenvi 能力缺口流程。门面装配等按技术栈的内容放 tech/。

#### 正常流程

##### SC-04 v2 写 litenvi 做法与登记合同：refine 侧红灯登记与能力缺口、dev 侧 lint 目标 / 新增用例登记 / 规格逐项对应；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testV1V2CoreSplitByMode"}
```


### SPEC-11 core 文件

atb-refine 与 atb-dev 各有 core.md，收与模式无关的方法。分析侧：需求按背景、痛点、规格，Bug 按问题现象、复现步骤、预期行为，用例影响推导，用例文档结构，断言链与断言维度；开发侧：不改验证标准、UI 样式一致、文档通俗、发现问题的处理、验证与交付的原则。atb-test-writing.md 里的 code-ref 引用语法与用例文档结构并入 atb-refine/core.md，atb-req 的用例登记规则链接过去。

#### 正常流程

##### SC-04 core 收模式无关方法：需求 / Bug 三段式与 code-ref 在 atb-refine/core.md，不改验证标准与 UI 样式一致在 atb-dev/core.md；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testV1V2CoreSplitByMode"}
```


### SPEC-12 tech 分文件

两技能的 tech/ 下按技术栈分文件（node.md、swift.md），收门面装配、依赖接入、ESLint 执行指引等技术栈内容；目录名取 technology 的前半，表达「按技术栈区分」。

#### 正常流程

##### SC-02 tech 分文件就位：两技能 tech/node.md 与 tech/swift.md 逐一存在；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testSkillDirectoryStructureWithTechFiles"}
```


### SPEC-13 references 条件表述

references/access-levels.md 与 references/test-entry.md 按条件表述写成通用内容：写「项目启用对应规则时」该怎么做，不写「ATB 的口径」；随 atb-eslint-plugin 对外的 lint 规则内容保持一致。

#### 正常流程

##### SC-05 条件化表述且无 ATB 专属口径：access-levels / test-entry 含「项目启用」表述、不含「ATB 的口径」；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testReferencesConditionalWordingAndTestWriting"}
```


### SPEC-14 test-writing 抽取共用

atb-test-writing.md 的通用内容抽出来成 skills/references/test-writing.md，atb-refine 与 atb-dev 共用：测试设计原则（等可观察条件再断言、否定断言防假通过、过渡态先稳住再等、不用固定睡眠、读两次等）和断言规则（具名回调、四要素注释、带诊断消息、断言写在用例内、helper 不断言、先断言基线）与 atb-refine 现有「编写并运行 Blackbox 用例」一节合并。atb-test-writing.md 不再重复这些通用内容，只留 ATB 专属要求，文件随技能改名暂留插件包内，由 REQ-20261211-011 的扩展机制落地时迁出。

#### 正常流程

##### SC-05 通用原则入 references、本体规范只留专属：test-writing.md 含固定睡眠禁令、具名回调与诊断消息要求且被两方法技能链接；atb-test-writing.md 保留 no-missing-test-comment 且不再重复通用原则；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testReferencesConditionalWordingAndTestWriting"}
```


### SPEC-15 description 重写

三条技能 description 重写：入口词放在前半句，按用户动作区分（登记与流程 / 分析与写用例 / 开发与修复）。atb-req 覆盖不带单号的说法（登记需求、提 bug、认领、上报、已计划、待测试、AI 开发 / AI 分析）；只写「什么时候用」，不写技能内部结构。REQ-20260902-001 对主技能描述的「需求 / 认领 / 提需求」类泛化词禁令在本条范围内对 atb-req 放开，其余泛化词（如 submitted / accepted / done / 待对齐等状态英文词）禁令保留。

#### 正常流程

##### SC-07 三条描述覆盖各自入口词：atb-req 含登记 / bug / 认领 / 上报，atb-refine 含分析与用例，atb-dev 含开发 / 修复；三条互不相同且长度受控；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testDescriptionsCoverEntryPhrases"}
```


### SPEC-16 提示词瘦身

看板生成的 AI 分析、AI 开发提示词瘦身：只保留判定结果、技术栈和技能文件路径，现在内联的策略文字移入对应的 v2.md 与 tech/ 文件，提示词与技能文档不重复同一段策略。

#### 正常流程

##### SC-12 提示词不再内联策略文字：断言无「业务通过 lite 门面访问环境」「背景 → 痛点 → 规格」等内联段；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testPromptsPointToSplitSkillFiles"}
```


### SPEC-17 批量路线读到 atb-req

批量路线必须确定读到 atb-req 的流程与收尾规则：主调度提示词与 batch.md 都指向 atb-req 的 SKILL.md 与 closeout.md，执行者按提示词和批量执行规范能走通登记、认领、上报、收口。

#### 正常流程

##### SC-03 batch.md 指向 atb-req 流程与收尾规则：SKILL.md 与 closeout.md（收尾规则）指引；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testAtbReqCarriesFlowRulesAndRouting"}
```


### SPEC-18 过时内容修正

过时内容按现状修正：batch.md（原 worker-spec.md）里「补用例跑红」「上报后条目保持 in-progress 待人工确认」等与现行规则矛盾的表述，commands/dev.md 与 commands/board.md 里「人工确认完成」「驳回完成」「拖拽换列」等已下线能力的说明，删除或改写为现行口径（待测试随版本发布自动完成、人工操作只有接受 / 置计划 / 取消合入 / 取消发布等）。

#### 正常流程

##### SC-08 命令不再保留已下线动作：commands/dev.md 无「确认完成」，commands/board.md 无「确认完成 / 驳回完成 / 拖拽换列」；实现前红灯（现行文件仍含这些表述）。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testOutdatedWordingFixedInCommandsAndAgents"}
```

##### SC-09 批量文档去除旧口径并分态：atb-req 目录文档不含「上报后条目保持 in-progress 待人工确认」，并写明按是否引入 litenvi 分态（v1 / v2）；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testBatchDocModeAwareWithoutStaleWording"}
```


### SPEC-19 AGENTS.md 瘦身

ATB 根 AGENTS.md 只去掉与通用技能重复的流程说明，保留硬约束、只对 ATB 成立的内容和对 skills/atb-req/SKILL.md 的指针；AGENTS_en.md 同步。

#### 正常流程

##### SC-08 AGENTS 瘦身并指向 atb-req：含 skills/atb-req/SKILL.md 指针、不含 refine done 核验明细与旧技能路径，AGENTS_en.md 同步；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testOutdatedWordingFixedInCommandsAndAgents"}
```


### SPEC-20 清理软链接与兼容句

清理遗留：删除悬空软链接 .claude/skills/atb-test-writing（指向已不存在的 .trae 目录）；三个技能正文里「本技能保留原名称以兼容现有调用」一句删除。

#### 正常流程

##### SC-10 软链接删除且兼容句清除：.claude/skills/atb-test-writing 不存在（现行仓库存在，登记红灯），三个技能目录文档不含「保留原名称以兼容现有调用」。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testDanglingSymlinkAndLegacySentenceRemoved"}
```


### SPEC-21 检测范围扩大

发版「AI 技能核对」的检测范围扩大到 skills/references/ 下的文档：现行检测只认带 SKILL.md 的技能目录，references/ 没有 SKILL.md 不会被列出；调整检测规则（scripts/lib/skills-check-store.mjs 的 i_detectSkillDocs），让 references/ 下的文档进入检测清单并按现行流程核对、回执、合并；「skills/ 根下散落的文档和无关目录不算」的既有行为保留。

#### 正常流程

##### SC-13 references 文档计入检测：内存世界播种版本计划与 skills/references/test-writing.md，经真实 atb skillscheck start 越过「未检测到」拒绝、落到审核门禁；现行实现仍提示「未检测到技能文档」，登记红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testSkillsCheckDetectsReferencesDocs"}
```


### SPEC-22 扩展缺失与冲突兜底

项目根下不存在 skills/<技能名>-ext/SKILL.md 时流程不受影响：执行者读完通用技能照常进行，不报错、不额外读取；项目里写了扩展内容且与通用技能冲突时，执行者按通用技能执行，扩展不覆盖通用规则。

#### 异常流程

##### SC-06 指引写明不存在与冲突兜底：每个入口除 -ext 指引外，还写明冲突时以通用技能为准、扩展不存在时流程不受影响；实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testExtensionPointerInSkillEntrypoints"}
```


### SPEC-23 检测兜底行为保留

检测兜底行为保留：skills/ 根下散落的 .md、没有 SKILL.md 的无关目录、非 .md 文件仍不算技能文档；项目根 skills/ 下没有任何可检测文档时，「AI 技能核对」启动仍被拒绝并提示「未检测到技能文档」。

#### 异常流程

##### SC-13 散落文档与无关目录仍被排除：只有散落 README 与 notes 目录的世界启动仍被拒并提示「未检测到技能文档」（既有行为护栏）。

```code-ref-js
{"path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs", "method": "testSkillsCheckDetectsReferencesDocs"}
```


### 规格影响说明（对应原清单第 22 条）

README 原清单第 22 条「受影响的既有用例在分析阶段列明并按本规格修订」属本轮分析动作而非可独立验收的产品行为：修订清单见上文「用例影响」表（8 个文件已修订 + 2 个约定守护文件随实现改名），不另设 SPEC 编号与专用用例，故在规格清单中以本节说明承接。
