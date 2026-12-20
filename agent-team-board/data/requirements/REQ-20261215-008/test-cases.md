# 测试用例 — REQ-20261215-008 技能统一从 runtime/skills 读取并复制到项目，参考文档的要求进技能主干、检查文案和守护用例

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数**：本单新登记红灯用例 12 个（SC-01～SC-12，全部为本单新行为，分析阶段真实执行且为有效断言红灯，实现后转绿）；修订既有用例 1 例（SC-LITENVI-SCOPE-04，期望随 SPEC-01 改指 runtime 路径，实现后转绿，见用例影响表）；其余既有用例经反查全部保留（核查依据见用例影响表）。一条用例可以同时验证多项规格，在各规格条目下按自身编号分别说明（共用不计重）。
- **测试文件与方法**：新登记用例集中在两份文件——`scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs`（SC-01～SC-05，复制行为）与 `scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`（SC-06～SC-12，提示词路径、壳、文档指针与章节引用守护）；每例先经 mock agent 的宿主命令通道驱动真实 atb 入口（loop next / loop prompt / init / refine next / help），再断言内存卷落盘结果或真实仓库文件。
- **红灯性质说明**：全部为「行为尚未实现 / 交付物尚不存在 / 指针仍指旧路径」的断言红灯（`ERR_ASSERTION`），无占位断言；无真实睡眠，异步等待走 mock agent 命令完成的可观察信号。
- **环境边界**：真实仓库文件只读（lite-fs 排除仓库根透传）；复制世界的数据全部落 lite-fs 内存卷；非 atb 项目世界的「atb 安装目录」由 lite 虚拟 `npm install -g` 链接真实仓库根得到，复制来源就是真实 skills/ 内容——测试数据用真实形状，不仿造技能文件。
- **触发入口覆盖**：SPEC-03 五个触发入口中，init（SC-03）、loop next（SC-01）、loop prompt（SC-02/04/05）、refine next（SC-06）四个由用例直接驱动；serve 与上述入口共用同一刷新实现，未单独驱动（登记用例不重复共享实现，接线由开发在 design.md 实施记录中留痕）。
- **runtime/skills 不进 git（SPEC-06）**：由根 `.gitignore` 的既有 `agent-team-board/runtime/` 忽略规则保证（init 已有行为），不新增断言。

### 规格维度与用例映射

| 规格 | 用例 | 数量 |
| ---- | ---- | ---- |
| SPEC-01 唯一运行时位置与引用面统一 | SC-06、SC-08、SC-09 | 3 |
| SPEC-02 根目录 skills/ 只作复制源 | SC-01、SC-06 | （共用，计 1） |
| SPEC-03 复制触发时机（先刷新后执行） | SC-01（loop next）、SC-02/04/05（loop prompt）、SC-03（init）、SC-06（refine next） | 5 |
| SPEC-04 atb 项目复制规则 | SC-03 | 1 |
| SPEC-05 非 atb 两步复制与同名不覆盖 | SC-01、SC-02 | 2 |
| SPEC-06 覆盖式刷新、不进 git | SC-04 | 1 |
| SPEC-07 atb 仓库改源码下一次命令即同步 | SC-04 | （共用，计 1） |
| SPEC-08 插件技能改壳与清单指向 | SC-07 | 1 |
| SPEC-09 扩展指引改查 runtime 同名目录 | SC-10 | 1 |
| SPEC-10 参考文档要求进技能主干 | SC-11 | 1 |
| SPEC-11 引用标记「文档名 › 章节名」格式 | SC-11 | （共用，计 1） |
| SPEC-12 章节稳定标题 | SC-11 | （共用，计 1） |
| SPEC-13 章节引用守护用例 | SC-11 | （共用，计 1） |
| SPEC-14 规则↔文档映射核对 | SC-11 | （共用，计 1；文案改法在 atb-eslint-plugin / atb-swift-lint 实现，不在本单） |
| SPEC-15 非 lint 要求进回执前自查清单 | SC-12 | 1 |
| SPEC-16 复制失败警告且命令继续 | SC-05 | 1 |
| SPEC-17 非 atb 无根 skills/ 跳过第二步 | SC-01 | （共用，计 1） |
| SPEC-18 壳对文件缺失提示 atb init | SC-07 | （共用，计 1） |
| SPEC-19 标记失配逐字匹配并列出 | SC-11 | （共用，计 1） |
| SPEC-20 守护覆盖清单（原文三） | SC-01～SC-07、SC-11 | （整组共用） |

### 用例影响（既有用例修订与承接）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| ---- | ---- | ---- | ---- | ---- | ---- |
| SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口 | scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs `testLitenviPhaseSkillEntrypoints` | SPEC-01：提示词技能路径从插件安装目录改为项目 `agent-team-board/runtime/skills/` | enabled 分支 4 处路径断言原断言仓库根绝对路径；2 处可读性检查原读插件内文件 | 已修订：refinePath/devPath 改为 runtime 相对路径，可读性检查改读项目内落盘文件（同时验证刷新真实发生）；注释补修订依据；实现前红灯 | `node --test scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs` |
| SC-12 提示词按判定给技能文件路径（skill-reorg） | scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs `testPromptsPointToSplitSkillFiles` | SPEC-01：路径前缀变化 | `includes('skills/atb-dev/SKILL.md')` 等子串断言在 runtime 路径下仍成立；「不内联策略文字」否定断言不受影响 | 保留：子串匹配兼容新路径 | `node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` |
| SC-06 / SC-08 扩展指引与 AGENTS 断言（skill-reorg） | 同文件 `testExtensionPointerInSkillEntrypoints` / `testOutdatedWordingFixedInCommandsAndAgents` | SPEC-01/09：扩展指引与 AGENTS 指针改指 runtime | `skills/<名>-ext/SKILL.md` 与 `/skills\/atb-req\/SKILL\.md/` 子串在 runtime 路径下仍匹配；旧路径否定断言不受影响 | 保留：同上 | 同上 |
| SC-LITENVI-01～06 清单推导提示词（litenvi-req） | scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs 各方法 | SPEC-01 | `includes('skills/atb-refine/SKILL.md')` 等子串兼容 runtime 路径；技能目录文本按仓库路径读取，内容只增不删 | 保留 | `node --test scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs` |
| SC-NPM-01/02 打包清单与版本（plugin-publish） | scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs `testNpmPackageFiles` 等 | SPEC-08：package.json files 新增 plugin | 钉住包含清单不受影响；排除正则（agent-team-board/、scripts/tests/ 等）不匹配 plugin/，壳文件不触发排除 | 保留 | `node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` |
| SC-01/SC-02 测试规范真源唯一（test-spec-skill） | scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs 各方法 | SPEC-10：技能主干新增规则句 | 「skills 下唯一带 ATB 夹具锚点（scripts/tests/、lite-board.mjs、mock-agent.mjs）文件」的 deepEqual 要求新增主干规则不写这三个锚点字符串；既有文件断言不变 | 保留（实现注意：ATB 夹具锚点内容只写在 -ext 目录文档，不进通用技能主干） | `node --test scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs` |
| 通用注释/测试写作规范守护 | scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs、test-writing-skill-req-20261214-006.test.mjs | SPEC-10/11：主干新增规则、references 内容保留 | 全部读取仓库真实文件断言既有锚点；本单对 references 只加稳定标题约定不改既有标题，锚点仍在 | 保留 | 同上两文件 |
| 扩展技能打包与锚点（skill-ext） | scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs | SPEC-09：通用技能扩展指引措辞变化 | 该文件只断言 -ext 目录落地、内容锚点与打包排除，不断言通用技能内的扩展指引措辞 | 保留 | `node --test scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs` |
| 回执速查与登记合同（receipt-usage-hint、refine-verification、case-registration、dev-report-spec-mapping） | 各对应文件 | SPEC-01/10 | 均读取仓库真实技能文件断言既有锚点与 help 一致性；help 文本与 CLI 速查本单不改 | 保留 | 各文件单跑 |
| 配置守护（config/atb-req、atb-refine、atb-dev、package） | scripts/tests/config/ 四件 | SPEC-01/08/10 | 前三件读取仓库 skills/ 文件断言内容锚点（路径不变）；package 按 files 的 `!skills/` 前缀推导扫描目录，新增 plugin 条目不影响推导 | 保留 | `node --test scripts/tests/config/atb-req.test.mjs scripts/tests/config/atb-refine.test.mjs scripts/tests/config/atb-dev.test.mjs scripts/tests/config/package.test.mjs` |

执行命令（本轮验证范围）：

```bash
node --test scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs
node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs
node --test scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
npx eslint --max-warnings 0 scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
```

分析时点真实结果（实现前基线，2026-12-16）：两份新用例文件 12 例全部红灯（`ERR_ASSERTION`，失败点分别为 runtime/skills 未复制、跳过清单缺失、刷新警告缺失、提示词仍指安装目录路径、壳/清单/指针未改、章节无人认领、自查清单缺失）；修订后的 SC-LITENVI-SCOPE-04 红灯（提示词仍是插件绝对路径），同文件其余 5 例保持绿灯（修订未波及）；三个测试文件与全仓 `npm run lint` 0 错 0 警。

## 具体用例

### SPEC-01 唯一的运行时位置与引用面统一

唯一的运行时位置：所有项目（包括 atb 仓库自己）都从 `agent-team-board/runtime/skills/` 读取技能；路径写法统一为项目根相对路径 `agent-team-board/runtime/skills/<技能名>/<文件名>`。以下引用面在引用技能文档时一律指向这个项目内路径：① atb 生成的各类提示词与领取回执（`loop prompt`、`refine next`、批量调度提示词等，含 scripts/lib/litenvi-policy.mjs 与 scripts/lib/batch.mjs 里的路径拼装）；② slash 命令模板（commands/req、bug、dev、board.md）里指向技能正文的链接；③ 本仓库根 AGENTS.md / AGENTS_en.md 的技能指针（含修复 AGENTS.md 里已悬空的 `skills/atb-req/atb-test-writing.md` 引用，改指 atb-refine-ext/test-writing.md 的运行时路径）；④ 由参考文档衍生的 lint 报错文案（格式与映射见 SPEC-11、SPEC-14，文案改法在 atb-eslint-plugin、atb-swift-lint 实现）。

##### SC-06 提示词与领取回执指向项目 runtime 技能路径（引用面①）：经 mock agent 驱动 loop prompt 与 refine next，断言 runtime 路径形式且无仓库根绝对路径、无安装目录前缀；两命令后 runtime/skills 已刷新。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testPromptsPointToRuntimeSkillsPaths"}
```

##### SC-08 根 AGENTS 技能指针指向 runtime 并修复悬空引用（引用面③）：AGENTS.md（中英）以 runtime 路径引用技能、悬空的 atb-test-writing 引用修复。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testRootAgentsPointToRuntimeSkillPaths"}
```

##### SC-09 命令模板技能链接改指 runtime 路径（引用面②）：四份命令模板以 runtime 路径引用技能且不再保留 ../skills/ 相对链接。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testCommandTemplatesPointToRuntimeSkillPaths"}
```

### SPEC-02 根目录 skills/ 只是源码

根目录 skills/ 只是源码：运行时不再直接读取，只作为复制来源。

##### SC-01 非 atb 项目领取时从安装目录刷新 runtime 技能（复制来源与运行位置分离）：运行时读取位置是 runtime/skills（SC-06 的路径断言），复制来源是仓库 skills/——本例断言复制内容与仓库一致、运行路径指向 runtime。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbLoopNextRefreshesRuntimeSkills"}
```

### SPEC-03 复制触发时机

复制时机：`atb init`、`atb serve`、`atb refine next`、`atb loop next`、`atb loop prompt` 五个命令执行时先刷新 runtime/skills/，再执行命令主流程（loop prompt 生成的提示词引用 runtime 路径，路径必须先就位）。

##### SC-03 atb 项目 init 全量复制根 skills 含扩展目录（触发入口：init）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testAtbProjectInitCopiesWholeSkillsTree"}
```

##### SC-01 非 atb 项目领取时从安装目录刷新 runtime 技能（触发入口：loop next）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbLoopNextRefreshesRuntimeSkills"}
```

##### SC-02 非 atb 项目同名文件不覆盖并列出跳过清单（触发入口：loop prompt，文本输出）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbSameNameFilesKeptInstallVersion"}
```

##### SC-06 提示词与领取回执指向项目 runtime 技能路径（触发入口：refine next；例内同时断言两命令后 runtime/skills 已刷新）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testPromptsPointToRuntimeSkillsPaths"}
```

豁免专用用例：serve 触发入口与已测四个入口共用同一刷新实现，本单用例不重复驱动守护进程装配，接线核对由开发在 design.md 实施记录留痕（见用例统计「触发入口覆盖」）。

### SPEC-04 atb 项目复制规则

atb 项目复制规则：项目根 package.json 的 name 为 agent-team-board 时，把项目根 skills/ 下的全部文件（含三个通用技能、references/ 与项目扩展技能目录）复制到 agent-team-board/runtime/skills/。

##### SC-03 atb 项目 init 全量复制根 skills 含扩展目录：runtime/skills 与根 skills 播种树逐文件一致（含 atb-req-ext）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testAtbProjectInitCopiesWholeSkillsTree"}
```

### SPEC-05 非 atb 项目复制规则

非 atb 项目复制规则：先把 atb 安装目录里的 skills/ 复制到 runtime/skills/，再把项目根目录的 skills/ 复制到 runtime/skills/（没有就跳过）。项目根里与 atb 安装目录同名的文件不允许覆盖，以 atb 安装目录的文件为准：第二步复制跳过同名文件、保留第一步复制的版本，并在命令输出里以项目根相对路径列出被跳过的文件（如 `skills/atb-req/SKILL.md`），提示项目根目录下的同名文件不会生效。

##### SC-02 非 atb 项目同名文件不覆盖并列出跳过清单：同名文件保持安装目录版本、独有扩展复制到位、输出列出被跳过文件与不会生效提示。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbSameNameFilesKeptInstallVersion"}
```

##### SC-01 非 atb 项目领取时从安装目录刷新 runtime 技能（第一步复制：安装目录内容齐全且一致）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbLoopNextRefreshesRuntimeSkills"}
```

### SPEC-06 复制语义

复制语义：覆盖式刷新——每次执行都重新复制，同路径文件以来源内容替换 runtime/skills/ 现有文件；runtime/skills/ 不进 git（根 .gitignore 已忽略 agent-team-board/runtime/，无需新增忽略规则）；刷新后所有项目的 runtime/skills/ 结构一致：通用技能和 references 在前，项目自己的扩展技能在后。

##### SC-04 atb 项目重复执行替换旧文件：init 复制一次后修改根 skills 源文件，再执行 loop prompt，runtime 副本随源码更新。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testAtbProjectRepeatRefreshReplacesOldContent"}
```

### SPEC-07 atb 仓库无特殊处理

atb 仓库无特殊处理：开发期间改了根目录 skills/，下一次执行 SPEC-03 的命令后 runtime/skills/ 即同步，报错和提示词指向的路径不需要任何额外配置。

##### SC-04 atb 项目重复执行替换旧文件（改源即同步：修改源内容后下一次命令副本更新，无需额外配置）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testAtbProjectRepeatRefreshReplacesOldContent"}
```

### SPEC-08 宿主插件里注册的技能改成壳

宿主插件里注册的技能改成壳：新建 plugin/skills/，三个通用技能各放一份壳 SKILL.md，插件清单（.zcode-plugin/plugin.json、.codex-plugin/plugin.json）的 skills 字段指向它（./plugin/skills）；package.json 的 files 相应加入 plugin 目录。壳保留 frontmatter 的 name 和 description（与包内技能一致），正文只写「读取 agent-team-board/runtime/skills/<技能名>/SKILL.md 并执行」，并写明文件不存在时先执行 atb init；npm 包内 skills/ 保留完整正文不动，作为非 atb 项目的复制来源。

##### SC-07 宿主插件技能改壳且清单指向壳目录：三个壳文件、frontmatter 一致、正文只含指引与 init 兜底（无章节正文）、清单指向 ./plugin/skills、files 收录 plugin、包内正文保留。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testPluginSkillsAreShellsPointedByManifests"}
```

### SPEC-09 扩展指引改查运行时目录

扩展指引改查运行时目录：三个通用技能 SKILL.md 里「检查项目根下是否存在 skills/<技能名>-ext/SKILL.md」的扩展指引，改为检查 agent-team-board/runtime/skills/ 下的同名目录；扩展技能里指向通用技能和参考文档的相对链接不用改，复制后在 runtime/skills/ 里仍是同级关系。

##### SC-10 扩展指引改查 runtime 同名目录：三个通用技能的扩展指引检查 runtime 路径、不再指向项目根 skills/。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testExtensionPointersCheckRuntimeSkillsDir"}
```

### SPEC-10 技能主干写明要求

技能主干写明要求，不只留链接：5 份参考文档（test-comments.md、test-writing.md、test-entry.md、access-levels.md、plain-language.md）里的每条要求，在对应技能主干（atb-req、atb-refine、atb-dev 目录内的文档）里都有一句明确的规则，不点链接也知道要做什么；参考文档保留完整说明和示例。

##### SC-11 章节引用守护覆盖参考文档每个章节：每个章节在技能主干里有带「文档名 › 章节名」标记的规则句（守护按标记核对主干承载，实现后每章节至少一条）；references 完整正文保留由既有规范守护用例承接（见用例影响表）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```

### SPEC-11 引用标记格式

引用标记格式：技能主干规则引用参考文档章节时统一写「`<文档名>.md › <章节标题>`」（如 `test-comments.md › 单号怎么填`）；由参考文档衍生的 lint 规则报错文案直接写明怎么改，注明同一标记，并给出 `agent-team-board/runtime/skills/references/` 下的文档路径。

##### SC-11 章节引用守护覆盖参考文档每个章节（守护按「文档名 › 章节标题」标记扫描主干文档，允许空白差异）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```

### SPEC-12 章节标题稳定

章节标题稳定：参考文档每个章节（`##` 级标题）有稳定标题，供技能主干和检查文案引用；改章节标题必须同步更新全部引用标记（由 SPEC-13 的守护用例兜底发现）。

##### SC-11 章节引用守护覆盖参考文档每个章节（守护解析 ## 标题并要求逐字匹配，标题改名而标记未同步即失败）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```

### SPEC-13 章节引用守护用例

章节引用守护用例：解析 skills/references/ 下 5 份文档的全部章节，逐一检查至少被一条技能主干规则（skills/ 下 atb-req、atb-refine、atb-dev 目录文档里的 SPEC-11 标记）或一条检查文案引用；新增章节没人认领时守护用例失败，并列出未被引用的章节。

##### SC-11 章节引用守护覆盖参考文档每个章节：无人认领章节逐条列出并失败（实现前 21 个章节全部无人认领，即本例红灯）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```

### SPEC-14 规则与文档的对应关系

规则与文档的对应关系（本单约定，实现随插件仓库）：test-comments.md 对 no-missing-test-comment（atb-eslint-plugin）、no_undocumented_test（atb-swift-lint）；access-levels.md 对 no-wrong-access-level、no-out-of-level-access 等；test-entry.md 对 no-undeclared-entry-in-test、no-missing-bin-tests 等；test-writing.md 对 no-fixed-sleep-in-test、no-invalid-test-assertions 等。本单在 README 与用例文档登记这份映射并逐条核对规则真实存在；报错文案的具体改法在 atb-eslint-plugin、atb-swift-lint 实现。

##### SC-11 章节引用守护覆盖参考文档每个章节（例内核对映射登记的 Node 侧规则文件在已安装 atb-eslint-plugin 中真实存在；Swift 侧规则在 atb-swift-lint 仓库实现，无法在本仓断言）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```

豁免专用用例：报错文案的具体改法（SPEC-14 的实现面）在 atb-eslint-plugin、atb-swift-lint 仓库实现，本仓用例只能核对映射登记与 Node 侧规则真实存在，已并入 SC-11 断言。

### SPEC-15 无法用 lint 检查的要求进自查清单

无法用 lint 检查的要求进自查清单：plain-language.md 的行文要求、test-writing.md 里等待时机和基线断言这类设计原则，在 SPEC-10 的技能主干规则里写明，并列入回执前的自查清单（skills/atb-req/closeout.md 新增自查清单节，逐项列出）。

##### SC-12 收尾规则含非 lint 要求的回执前自查清单：closeout.md 含自查清单并覆盖 plain-language 行文要求与 test-writing 等待/基线设计原则。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testCloseoutCarriesPreReceiptSelfCheck"}
```

### SPEC-16 复制失败不阻断命令

复制失败不阻断命令：来源目录缺失或复制写出失败时，命令主流程照常执行，输出警告说明 runtime/skills/ 未能刷新（提示词引用的路径可能不是最新）；不因刷新失败让 init / serve / 领取整体报错。

##### SC-05 复制失败输出警告且命令继续：runtime/skills 被占位成普通文件时 loop prompt 仍成功并输出「未能刷新 / 刷新失败」警告、提示词照常生成。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testRefreshFailureWarnsButCommandProceeds"}
```

### SPEC-17 非 atb 项目没有根目录 skills/

非 atb 项目没有根目录 skills/：跳过第二步复制，不报错、不产生空目录之外的副作用。

##### SC-01 非 atb 项目领取时从安装目录刷新 runtime 技能（世界无根 skills/，命令成功、只落安装目录内容）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbLoopNextRefreshesRuntimeSkills"}
```

### SPEC-18 壳技能对文件缺失的兜底

壳技能对文件缺失的兜底：runtime/skills/ 下目标技能文件不存在时，壳正文按 SPEC-08 提示先执行 atb init，不报插件安装损坏之类的误导性错误。

##### SC-07 宿主插件技能改壳且清单指向壳目录（壳正文含「文件不存在时先执行 atb init」提示的断言）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testPluginSkillsAreShellsPointedByManifests"}
```

### SPEC-19 标记失配可见

标记失配可见：章节标题改名或引用标记写错导致 SPEC-13 扫描不中时，守护用例失败并列出失配章节（标题与标记逐字匹配，不做模糊匹配静默通过）。

##### SC-11 章节引用守护覆盖参考文档每个章节（标题与标记逐字匹配，未认领章节逐条列出——失配即出现在失败清单里）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```

### SPEC-20 守护用例覆盖

守护用例覆盖：atb 项目和其他项目两种复制路径；复制后 runtime/skills/ 结构正确；重复执行后旧文件被替换；非 atb 项目的同名文件不覆盖、输出里列出被跳过的文件；壳文件只含指引；SPEC-13 的章节引用检查。

##### SC-01 非 atb 项目领取时从安装目录刷新 runtime 技能（其他项目复制路径）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbLoopNextRefreshesRuntimeSkills"}
```

##### SC-03 atb 项目 init 全量复制根 skills 含扩展目录（atb 项目复制路径与结构正确）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testAtbProjectInitCopiesWholeSkillsTree"}
```

##### SC-04 atb 项目重复执行替换旧文件（重复执行替换）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testAtbProjectRepeatRefreshReplacesOldContent"}
```

##### SC-02 非 atb 项目同名文件不覆盖并列出跳过清单（同名不覆盖与跳过清单）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs", "method": "testNonAtbSameNameFilesKeptInstallVersion"}
```

##### SC-07 宿主插件技能改壳且清单指向壳目录（壳文件只含指引）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testPluginSkillsAreShellsPointedByManifests"}
```

##### SC-11 章节引用守护覆盖参考文档每个章节（SPEC-13 的章节引用检查）。实现前红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs", "method": "testReferenceSectionsAreClaimedBySkillRules"}
```
