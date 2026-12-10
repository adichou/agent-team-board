# 设计 — REQ-20261201-007 文档与翻译增加 skills 文档检测：项目有 skills 目录时把各技能文档纳入 AI 总结查漏补缺

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布一个版本时，README / CHANGELOG 等发布文档会按本版变化重写并审核，但项目根 `skills/` 下的技能文档（每个技能一个子目录，含 `SKILL.md` 和若干参考文档）没人检查，经常还写着旧做法。本单在「文档与翻译」页增加一块「技能及配套文档」，并提供独立一轮「AI 技能核对」：AI 只读核对、逐条回执建议，人工逐条接受或拒绝，最后由看板在「文档合并」时校验原文、写盘并单独提交。

## 方案

（技术选型、接口设计、影响面）

### 1. 检测：哪些文件算技能文档

新文件 `scripts/lib/skills-check-store.mjs` 里的 `i_detectSkillDocs(root)`：只认项目根 `skills/`；其**直接子目录**里有 `SKILL.md` 才算一个技能，该目录下所有 `.md`（递归）都算它的配套文档。`skills/` 根下散落的 `.md`、没有 `SKILL.md` 的目录、非 `.md` 文件都不算；隐藏目录和 `node_modules` 不扫。排序按字符码位（大写在小写前，与路径书写顺序一致），所以 `SKILL.md` 排在 `examples/…` 之前。每次页面求值都重新读盘，文件增减即时反映。

### 2. 核对执行账本（独立锁）

同一文件里维护 `runtime/skills-check/runs/<runId>/run.json`（runId 形如 `skc-YYYYMMDD-HHMMSS-xxxx`），独立锁 `.locks/skillscheck.lock`，与 AI 总结 / 翻译 / 校对 / 分析 / 开发互不占用。形态照搬现成的「AI 校对」账本（`docs-check-store.mjs`）：

- `i_startSkillsCheck`：门禁 = 版本不在合并中、检测到技能文档、默认语言非单文件文档全部「已审核」、没有进行中的核对。看板按钮与 `atb skillscheck start` 共用这一入口，拿到的是同一份提示词。
- `i_addSkillsCheckIssue`：逐条回执。校验 `--file` 在本轮清单里（否则提示「非技能文档文件」）、`--type` 只能是 过时 / 缺失（否则指向 `--type`）、`--orig` / `--new` 不可省略（缺失类允许 `--orig` 为空串，表示插入）、运行已收尾则拒绝（原因含「已收尾」）。
- `i_finishSkillsCheckRun`：`done`（必带 summary）/ `failed`（必带 reason），收尾释放锁。
- `i_recordSkillsDecision`：人工接受 / 拒绝（`all=true` 为「全部采纳」）。只记决断、不改文件；非法输入抛 `AtbError`，接口层映射为 400。
- `i_markSkillsStale`：合并时发现原文已变化，把对应建议标为「过期」。
- `i_skillsMergeGate`：合并门禁——没有技能文档不设；未核对 / 进行中 / 中断 / 还有待确认建议时给出禁用原因；全部决断后放行。

### 3. 提示词

`publish-flow.mjs` 新增 `i_buildSkillsCheckPrompt`，沿用「静态段在前 + 尾部运行参数区」的形态。运行参数区给出：项目路径、发布计划号、执行编号、CLI 入口、技能及配套文档清单（每行 `- skills/x/SKILL.md（x）`）、已审核的发布文档清单、本版关联范围（复用总结提示词的 `f_docScopeLines`）。静态段写明三条回执命令原文、只读约束「只读核对：不修改、不保存、不提交任何技能文档」、每条建议必须给出的五项信息，以及过时 / 缺失的区分。「① AI 总结」「③ AI 校对」「④ AI 翻译」的提示词一字未改。

### 4. 命令行与接口

- CLI：`atb skillscheck start | issue | done | fail | show`（`atb.mjs`），在 `cli-registry.mjs` 登记为 agentOnly 命令组。
- 接口（`server.mjs`）：`POST /api/build/docs-skills/start`、`POST /api/build/docs-skills/decision`；`GET /api/build/publish-plan` 与轮询接口 `GET /api/build/docs-summary/current` 附带 `skillsDocs`（检测清单）与 `skillsCheck`（核对视图：建议 / 决断 / 每行状态 / 待处理数）。

### 5. 文档合并时应用并入库

`POST /api/build/docs/merge` 在原有前置之后增加两步：

1. 技能核对门禁（上面的 `i_skillsMergeGate`），不通过返回 400，文案与页面按钮提示一致。
2. `i_applyAcceptedSkills`：取最新一轮已完成核对里「已接受」的建议。当前分支必须是 dev（与 ⑤ 提交同一口径）；**先逐条校验**每条过时类建议的原文片段在当前磁盘文件里恰好出现一次（缺失类建议则要求 `--at` 指定的行恰好出现一次），任何一条对不上就把这些建议标为「过期」并整批停下——不写文件、不产生提交，错误文案含「原文已变化」、目标文件和「请重新核对」。全部通过才写盘，并由 `i_commitSkillDocs`（`build-git.mjs`）在 dev 上单独提交一笔 `docs: 技能文档 <计划号>`（pathspec 只含这些技能文档）。

提交号记入版本计划 `v.docsSkills`（`build-store.mjs` 的 `i_recordDocsSkillsCommit`）。重试合并时同一轮核对不再重复应用（原文已被替换，第二次按原文校验必然失败），只把既有提交交给合并重放。`i_mergeDocsCommitIntoMain` 新增可选参数 `extraCommits`：在同一个临时工作树里、文档提交重放之后再重放技能文档提交（冲突时按完整路径从提交树检出内容重建），所以 main 头两笔依次是技能文档提交与发布文档提交，dev 与 main 不分叉。被拒绝 / 未决断的建议不应用；不在已接受建议范围内的文件一个字节不动；不 push。

### 6. 界面（`web/build.js`、`web/actions/build.mjs`、`style.css`、`i18n.js`）

「文档与翻译」页在文件列表区下方、提交门禁条上方新增通栏区块 `section.bld-docs-skills`：标题行（`技能及配套文档 · 共 N 个技能 · M 份文档` + 「AI 技能核对」按钮）、清单（每行路径 / 所属技能 / 状态）、核对状态行（进行中「已回执 N 条建议」/ 已完成 / 中断 + 重试）、提示词预览框（与 AI 总结同型）、建议卡列表（类型章、位置、目标文件、状态章、说明、默认展开可折叠的修改前后差异、接受 / 拒绝）和「全部采纳建议」。没有技能文档时只显示「未检测到技能文档」、没有按钮。清单不进发布文档文件列表与审核计数。

按钮禁用口径：核对进行中，或默认语言还有文件未审核（悬浮提示点名缺口文件）。文档合并步的按钮在技能核对门禁未通过时 `aria-disabled` 并以 title 说明原因。所有新增文案在 `i18n.js` 同步登记中英文（路径、技能名不翻译）。样式沿用校对建议栏的边框、圆角、类型章与差异块，过时章橙色、缺失章蓝色并以文字区分。

**开源选型（REQ-20260909-015）**：未引入新依赖——全部用 Node 内置模块（`path`、`crypto`）与项目已有的 `litenvi-node` 门面（文件、子进程、Git）。需求只是目录扫描、JSON 账本和字符串替换，没有合适的成熟库需要引入（无合适库的原因），故不创建 licenses.md。

## 验证结果与用例问题

实现完成后 `npm run lint` 通过（退出码 0）。本单 7 个用例中 SC-SKILL-03 直接通过；其余用例在**用例文件自身**存在 6 处缺陷（与本单实现无关），导致无法原样跑绿，已按「交回分析」处理。把用例文件的缺陷在临时副本中修正后 7 例中 6 例通过，剩余 1 例（SC-SKILL-04）是用例里两处行状态期望整体错位一步。详细清单见 `test-report.md`。相邻护栏套件（`scripts/tests/ui/build`、`ui/commands`、`ui/i18n`、`bin/commands`、`bin/agent/hooks`、`config`）共 262 例，除本单 6 例外只有 ASC 测试说明 / 更新日志相关 9 例失败，这 9 例在主仓 dev 基线上同样失败，属于既有红灯。

## 风险与边界

- **缺失类建议的落盘规则**是本单默认：在 `--at` 指定的行（恰好出现一次）之后插入 `--new`；`--at` 为空或找不到时追加到文末；`--at` 出现多次按「过期」暂停。规格只说了「把替换结果写入文件」，这条规则需人工确认。
- **核对中断（fail）后的合并**：按门禁处理（提示中断原因并要求重新核对），规格 SPEC-07 只列了未核对 / 进行中 / 待确认三种，中断是本单补充的第四种。
- **全局任务面板**没有纳入 AI 技能核对进行中的简报（规格未要求），任务面板看不到这轮核对。
- **SPEC-06-4（不在 dev 分支）**按规格实现了拦截，但用例文档说明无法在内存 Git 里构造场景，尚未在真实仓库手工验证。
- `scripts/state-guard.mjs` 一行未改（SPEC-08）。
