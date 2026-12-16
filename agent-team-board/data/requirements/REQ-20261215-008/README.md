# REQ-20261215-008 技能统一从 runtime/skills 读取并复制到项目，参考文档的要求进技能主干、检查文案和守护用例

- 状态：submitted（待人工接受）
- 创建：2026-12-15T12:34:14.596Z

## 描述

## 背景

atb 的技能正文（atb-req、atb-refine、atb-dev 和 5 份参考文档）写在 skills/ 下，但没有被稳定遵守。两方面的原因：

- 位置不固定。正文只在 atb 仓库根目录的 skills/（源码）和各宿主插件安装目录里，插件路径随宿主和安装方式变化。使用方项目里没有这些文件，lint 报错和提示词想引导 Agent 去读某份文档时，写不出一个所有项目都能读到的路径。
- 要求只在文档里，没有检查。参考文档只以链接出现在技能的「通用参考」一行里；由文档衍生的 lint 规则文案不引用文档；四要素注释的规则只查「有注释」。结果是 atb 仓库 1902 个用例里约 365 个注释缺「输入」或「预期」，atb-eslint-plugin 192 个用例四要素齐全 0 个，litenvi-node 355 个里只有 3 个齐全。

现状核查（分析领取时点，2026-12-16）：

- 技能引用路径集中在 scripts/lib/litenvi-policy.mjs 的 `f_skillFile`——按运行中的 atb 安装目录拼 `skills/<技能名>/<文件>`，主调度提示词（`loop prompt`）、分析领取回执（`refine next`）、开发领取提示词与各阶段提示词都指向安装目录；批量模块 scripts/lib/batch.mjs 的调度提示词里还有一行「见 skills/atb-req/SKILL.md」的安装目录相对路径。
- 本仓库根 AGENTS.md / AGENTS_en.md 的技能指针指向根目录 skills/；AGENTS.md 第 17 行还引用已迁出的 `skills/atb-req/atb-test-writing.md`（REQ-20261211-011 迁到 atb-refine-ext/test-writing.md 后没同步，链接已悬空）。commands/req、bug、dev、board 四份命令模板以 `../skills/…` 相对路径指向插件包内技能正文。
- 插件清单 .zcode-plugin/plugin.json 与 .codex-plugin/plugin.json 的 `skills` 字段指向包内 `./skills`（完整正文随宿主分发）；package.json 的 `files` 未含 plugin 目录。
- 5 份参考文档都已有稳定的 `##` 章节标题；技能主干与 lint 文案里没有任何「文档名 › 章节名」形式的引用（atb-eslint-plugin 1.2.0 各规则文案不提及 references 文档）。
- scripts/lib/skills-check-store.mjs（发版 AI 技能核对）只读项目根 skills/，本单不改它的读取范围。
- skills/atb-req/closeout.md（回执前收尾规则）没有自查清单，不覆盖无法用 lint 检查的行文与设计原则。

## 痛点

- 提示词与报错指向的技能路径随宿主安装方式漂移：同一个项目今天指向 ZCode 插件缓存、明天指向 npm 全局目录，Agent 按路径找不到文件就跳过阅读，技能约束形同虚设。
- 使用方项目里没有技能文件，项目自己的 lint 报错文案想引用某份参考文档，只能写一个读不到的相对路径，或者干脆不写。
- 参考文档的要求只在链接背后：Agent 不点链接就不知道要求是什么；lint 只查「注释存在」，缺「输入」「预期」也放行，四要素大面积缺失（见背景统计）。
- 没有守护机制盯住「文档写了、技能和检查文案接住了」这条链：参考文档新增章节没人引用、技能主干漏抄要求，都不会有任何失败信号。

## 规格

### 正常流程

**一、技能统一从 runtime/skills 读取（SPEC-01 至 SPEC-09）**

- SPEC-01 唯一的运行时位置：所有项目（包括 atb 仓库自己）都从 `agent-team-board/runtime/skills/` 读取技能；路径写法统一为项目根相对路径 `agent-team-board/runtime/skills/<技能名>/<文件名>`。以下引用面在引用技能文档时一律指向这个项目内路径：① atb 生成的各类提示词与领取回执（`loop prompt`、`refine next`、批量调度提示词等，含 scripts/lib/litenvi-policy.mjs 与 scripts/lib/batch.mjs 里的路径拼装）；② slash 命令模板（commands/req、bug、dev、board.md）里指向技能正文的链接；③ 本仓库根 AGENTS.md / AGENTS_en.md 的技能指针（含修复 AGENTS.md 里已悬空的 `skills/atb-req/atb-test-writing.md` 引用，改指 atb-refine-ext/test-writing.md 的运行时路径）；④ 由参考文档衍生的 lint 报错文案（格式与映射见 SPEC-11、SPEC-14，文案改法在 atb-eslint-plugin、atb-swift-lint 实现）。
- SPEC-02 根目录 skills/ 只是源码：运行时不再直接读取，只作为复制来源。
- SPEC-03 复制时机：`atb init`、`atb serve`、`atb refine next`、`atb loop next`、`atb loop prompt` 五个命令执行时先刷新 runtime/skills/，再执行命令主流程（loop prompt 生成的提示词引用 runtime 路径，路径必须先就位）。
- SPEC-04 atb 项目复制规则：项目根 package.json 的 name 为 agent-team-board 时，把项目根 skills/ 下的全部文件（含三个通用技能、references/ 与项目扩展技能目录）复制到 agent-team-board/runtime/skills/。
- SPEC-05 非 atb 项目复制规则：先把 atb 安装目录里的 skills/ 复制到 runtime/skills/，再把项目根目录的 skills/ 复制到 runtime/skills/（没有就跳过）。项目根里与 atb 安装目录同名的文件不允许覆盖，以 atb 安装目录的文件为准：第二步复制跳过同名文件、保留第一步复制的版本，并在命令输出里以项目根相对路径列出被跳过的文件（如 `skills/atb-req/SKILL.md`），提示项目根目录下的同名文件不会生效。
- SPEC-06 复制语义：覆盖式刷新——每次执行都重新复制，同路径文件以来源内容替换 runtime/skills/ 现有文件；runtime/skills/ 不进 git（根 .gitignore 已忽略 agent-team-board/runtime/，无需新增忽略规则）；刷新后所有项目的 runtime/skills/ 结构一致：通用技能和 references 在前，项目自己的扩展技能在后。
- SPEC-07 atb 仓库无特殊处理：开发期间改了根目录 skills/，下一次执行 SPEC-03 的命令后 runtime/skills/ 即同步，报错和提示词指向的路径不需要任何额外配置。
- SPEC-08 宿主插件里注册的技能改成壳：新建 plugin/skills/，三个通用技能各放一份壳 SKILL.md，插件清单（.zcode-plugin/plugin.json、.codex-plugin/plugin.json）的 skills 字段指向它（./plugin/skills）；package.json 的 files 相应加入 plugin 目录。壳保留 frontmatter 的 name 和 description（与包内技能一致），正文只写「读取 agent-team-board/runtime/skills/<技能名>/SKILL.md 并执行」，并写明文件不存在时先执行 atb init；npm 包内 skills/ 保留完整正文不动，作为非 atb 项目的复制来源。
- SPEC-09 扩展指引改查运行时目录：三个通用技能 SKILL.md 里「检查项目根下是否存在 skills/<技能名>-ext/SKILL.md」的扩展指引，改为检查 agent-team-board/runtime/skills/ 下的同名目录；扩展技能里指向通用技能和参考文档的相对链接不用改，复制后在 runtime/skills/ 里仍是同级关系。

**二、参考文档的要求不再被忽略（SPEC-10 至 SPEC-15）**

- SPEC-10 技能主干写明要求，不只留链接：5 份参考文档（test-comments.md、test-writing.md、test-entry.md、access-levels.md、plain-language.md）里的每条要求，在对应技能主干（atb-req、atb-refine、atb-dev 目录内的文档）里都有一句明确的规则，不点链接也知道要做什么；参考文档保留完整说明和示例。
- SPEC-11 引用标记格式：技能主干规则引用参考文档章节时统一写「`<文档名>.md › <章节标题>`」（如 `test-comments.md › 单号怎么填`）；由参考文档衍生的 lint 规则报错文案直接写明怎么改，注明同一标记，并给出 `agent-team-board/runtime/skills/references/` 下的文档路径。
- SPEC-12 章节标题稳定：参考文档每个章节（`##` 级标题）有稳定标题，供技能主干和检查文案引用；改章节标题必须同步更新全部引用标记（由 SPEC-13 的守护用例兜底发现）。
- SPEC-13 章节引用守护用例：解析 skills/references/ 下 5 份文档的全部章节，逐一检查至少被一条技能主干规则（skills/ 下 atb-req、atb-refine、atb-dev 目录文档里的 SPEC-11 标记）或一条检查文案引用；新增章节没人认领时守护用例失败，并列出未被引用的章节。
- SPEC-14 规则与文档的对应关系（本单约定，实现随插件仓库）：test-comments.md 对 no-missing-test-comment（atb-eslint-plugin）、no_undocumented_test（atb-swift-lint）；access-levels.md 对 no-wrong-access-level、no-out-of-level-access 等；test-entry.md 对 no-undeclared-entry-in-test、no-missing-bin-tests 等；test-writing.md 对 no-fixed-sleep-in-test、no-invalid-test-assertions 等。本单在 README 与用例文档登记这份映射并逐条核对规则真实存在；报错文案的具体改法在 atb-eslint-plugin、atb-swift-lint 实现。
- SPEC-15 无法用 lint 检查的要求进自查清单：plain-language.md 的行文要求、test-writing.md 里等待时机和基线断言这类设计原则，在 SPEC-10 的技能主干规则里写明，并列入回执前的自查清单（skills/atb-req/closeout.md 新增自查清单节，逐项列出）。

**三、守护用例覆盖（SPEC-20）**

- SPEC-20 守护用例覆盖：atb 项目和其他项目两种复制路径；复制后 runtime/skills/ 结构正确；重复执行后旧文件被替换；非 atb 项目的同名文件不覆盖、输出里列出被跳过的文件；壳文件只含指引；SPEC-13 的章节引用检查。

### 异常流程

- SPEC-16 复制失败不阻断命令：来源目录缺失或复制写出失败时，命令主流程照常执行，输出警告说明 runtime/skills/ 未能刷新（提示词引用的路径可能不是最新）；不因刷新失败让 init / serve / 领取整体报错。
- SPEC-17 非 atb 项目没有根目录 skills/：跳过第二步复制，不报错、不产生空目录之外的副作用。
- SPEC-18 壳技能对文件缺失的兜底：runtime/skills/ 下目标技能文件不存在时，壳正文按 SPEC-08 提示先执行 atb init，不报插件安装损坏之类的误导性错误。
- SPEC-19 标记失配可见：章节标题改名或引用标记写错导致 SPEC-13 扫描不中时，守护用例失败并列出失配章节（标题与标记逐字匹配，不做模糊匹配静默通过）。

### 界面展示

本单不涉及界面改动：复制、提示词路径、文档内容与守护用例均为命令行与文档行为，Status Board 无新增页面、控件或状态，不提供 ui-demo.html 演示。

### 验收条件

1. 在非 atb 项目执行 `atb loop next`（或 `atb init`）后，`agent-team-board/runtime/skills/` 下有 atb-req、atb-refine、atb-dev 与 references/ 五份文档，内容与 atb 安装目录一致；项目根 skills/ 的独有文件也复制到位。
2. 非 atb 项目根 skills/ 里与安装目录同名文件的 runtime 副本保持安装目录内容，命令输出列出被跳过的文件路径与「不会生效」提示。
3. 在 atb 仓库（name=agent-team-board）执行后，runtime/skills/ 与根 skills/ 全量一致；修改根 skills/ 任一文件内容，下一次执行命令后 runtime 副本内容随之更新。
4. plugin/skills/ 下三份壳文件只含指引正文与原有 frontmatter；两份插件清单的 skills 字段指向 ./plugin/skills；包内 skills/ 正文完整。
5. `loop prompt` 与 `refine next` 的输出里，技能入口、v1/v2、tech 文件路径均为 `agent-team-board/runtime/skills/…` 形式，不再出现按安装目录拼出的技能路径。
6. 参考文档每个 `##` 章节在技能主干文档里至少有一处「`文档名.md › 章节标题`」标记；守护用例对故意加进 references 的无人认领新章节报红并列出章节名。

## 验收标准

- [ ] runtime/skills 复制机制成立：init / serve / refine next / loop next / loop prompt 先刷新后执行，atb 与非 atb 两种项目复制路径、同名不覆盖与跳过清单、重复执行替换旧文件、失败警告继续均有用例覆盖（SPEC-01 至 SPEC-07、SPEC-16 至 SPEC-17、SPEC-20）。
- [ ] 插件壳与清单指向：plugin/skills/ 三份壳只含指引，插件清单指向 ./plugin/skills，包内 skills/ 正文保留（SPEC-08、SPEC-18）。
- [ ] 提示词与文档指针统一 runtime 路径：提示词 / 回执 / 命令模板 / AGENTS.md（中英）指向 agent-team-board/runtime/skills/…，悬空的 atb-test-writing 引用修复（SPEC-01、SPEC-09）。
- [ ] 参考文档要求进技能主干并以「文档名 › 章节名」标记引用，规则↔文档映射登记核对（SPEC-10 至 SPEC-12、SPEC-14）。
- [ ] 章节引用守护用例与回执前自查清单就位：未认领章节报红列出，closeout.md 自查清单覆盖 plain-language 与 test-writing 的非 lint 要求（SPEC-13、SPEC-15、SPEC-19）。

## 未覆盖范围

- 各 lint 规则报错文案的具体改法在 atb-eslint-plugin、atb-swift-lint 实现，本单只约定格式（SPEC-11）和对应关系（SPEC-14）。
- 方法体内的「// 输入：」「// 预期 N：」标注不在本单范围。
- 发版「AI 技能核对」（skillscheck）仍核对项目根 skills/ 源码目录——那是发布前的源码内容核对，不是运行时读取，不改范围。
- 覆盖式刷新不清理 runtime/skills/ 里来源已删除的旧文件（如技能重组后的残留）；清理策略留待后续需求。
- 根目录发布文档（README、GUIDE、CHANGELOG 等）里若提及技能路径，随发布文档流程另行处理，不在本单。

## 关联需求

- atb-eslint-plugin REQ-20261215-005、atb-swift-lint REQ-20261215-005（四要素逐项检查、报错文案引用文档路径）。
- 本仓库 REQ-20261215-007（存量用例注释整改）。
- 本单由原 REQ-20261215-006（参考文档防忽略）与原 REQ-20261215-008（技能复制到 runtime）合并而成。
