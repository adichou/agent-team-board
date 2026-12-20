# 设计 — REQ-20261215-008 技能统一从 runtime/skills 读取并复制到项目，参考文档的要求进技能主干、检查文案和守护用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

技能正文写在插件包内 `skills/`，运行时按安装目录拼路径，随宿主安装方式漂移；使用方项目里没有技能文件，报错文案想引用也写不出可达路径。参考文档的要求只以链接出现在技能主干里，lint 只查「注释存在」，四要素大面积缺失。详见 README「背景」。

## 方案

**开源选型（REQ-20260909-015）**：本单为仓库内文件复制、路径改指与文档编辑，未引入新的第三方库——复制语义用 Node 内置 `fs`（lite-fs 门面）十行内可表达，引用成熟复制库（如 fs-extra）反而新增依赖与 License 登记，引入成本高于自研。

### 一、运行时刷新（SPEC-01～07、16～17、20）

新增 `scripts/lib/skills-runtime.mjs`，导出 `i_refreshRuntimeSkills(projectRoot)`：

- 目标目录固定为项目根 `agent-team-board/runtime/skills/`；复制是覆盖式刷新（逐文件 `copyFileSync` 替换）。
- 项目清单 `package.json` 的 `name === 'agent-team-board'`（atb 仓库自己）→ 把项目根 `skills/` 全树复制进 runtime/skills（含三个通用技能、references/、项目扩展技能目录）。
- 其他项目 → 先复制 atb 安装目录（运行中 atb 脚本所在仓库根，按 `import.meta.url` 定位）的 `skills/`，再把项目根 `skills/` 的独有文件并入；与安装目录同名的文件跳过不覆盖（安装目录版本为准），跳过清单以项目根相对路径（`skills/...`）经 `console.warn` 输出并提示「不会生效」。
- 任何失败（来源目录缺失、目标被普通文件占用、写出失败）都不抛错：输出含「未能刷新」的警告并返回 `{ ok: false, ... }`，命令主流程照常执行（SPEC-16）。

**触发时机（SPEC-03）**——五个命令入口在 `scripts/atb.mjs` 接线，先刷新再执行主流程：

| 入口 | 接线位置与时序 |
| ---- | ---- |
| `atb init` | `i_initData` 建好板根后立即刷新——板根此前不存在，只能先建目录再复制；对用户可观察结果与「先刷新后执行」一致（init 完成时 runtime/skills 已就位） |
| `atb serve` | `f_serveCmd` 算出 dataDir/projectRoot 后、探活启动前刷新（板根已存在时） |
| `atb loop next` | `f_loopCmd` 的 `next` 分支领取前刷新 |
| `atb loop prompt` | `f_loopCmd` 的 `prompt` 分支生成提示词前刷新（提示词引用的路径先就位） |
| `atb refine next` | `f_refineCmd` 的 `next` 分支领取前刷新 |

serve 与其余入口共用同一 `i_refreshRuntimeSkills` 实现（test-cases.md「触发入口覆盖」记录的接线，本表即实施留痕）。

### 二、提示词与文档指针统一 runtime 路径（SPEC-01、09）

- `scripts/lib/litenvi-policy.mjs` 的 `f_skillFile` 改为返回项目根相对路径 `agent-team-board/runtime/skills/<技能名>/<文件>`（原来按插件安装目录拼绝对路径）；主调度、领取回执与各阶段提示词因此统一为 runtime 相对路径，配合提示词「项目：<项目根>」行拼出完整路径。
- `scripts/lib/batch.mjs` 调度提示词「流程与收尾」行改指 runtime 的 atb-req 入口与收尾规则。
- 根 `AGENTS.md` / `AGENTS_en.md` 的技能指针（SKILL.md、closeout.md、atb-refine、atb-dev、plain-language、batch.md）全部改 runtime 路径；修复 AGENTS.md 悬空的 `skills/atb-req/atb-test-writing.md` 引用，改指 `agent-team-board/runtime/skills/atb-refine-ext/test-writing.md`。
- `commands/req.md`、`bug.md`、`dev.md`、`board.md` 里指向技能正文的 `../skills/…` 插件包相对链接改为 runtime 路径（代码字体标注项目根相对路径，并注明文件缺失时先 init 刷新生成）。
- 三个通用技能 SKILL.md 的「扩展指引」改查 `agent-team-board/runtime/skills/<技能名>-ext/SKILL.md`；扩展技能里指向通用技能与参考文档的相对链接不改（复制后仍是同级关系）。

### 三、插件技能改壳（SPEC-08、18）

- 新建 `plugin/skills/{atb-req,atb-refine,atb-dev}/SKILL.md`：frontmatter 的 name/description 与包内技能逐字一致，正文只写「读取 runtime 技能路径并执行」与「文件不存在时先执行 atb init」的兜底，不带任何 `##` 章节正文。
- `.zcode-plugin/plugin.json` 与 `.codex-plugin/plugin.json` 的 `skills` 字段改指 `./plugin/skills`（.claude-plugin/plugin.json 未注册 skills 字段，不动）；`package.json` 的 `files` 加入 `plugin`。npm 包内 `skills/` 保留完整正文，继续作为非 atb 项目的复制来源。

### 四、参考文档要求进技能主干（SPEC-10～15、19）

- 引用标记格式统一「`文档名.md › 章节标题`」，写在三个通用技能 SKILL.md 的新增主干规则节里（标记允许空白差异、标题逐字匹配）：
  - `atb-req/SKILL.md` 新增「文档行文与用例注释」节：plain-language 两节 + test-comments 单号规则；
  - `atb-refine/SKILL.md` 新增「用例与代码的主干规则」节：test-comments 全部五节、test-writing 全部四节、test-entry 全部四节、access-levels 全部五节（分析是用例与测试代码的主要作者，规则在此承载）；
  - `atb-dev/SKILL.md` 新增「开发侧的主干规则」节：按开发动作重复承载注释四要素、等待/断言设计、入口分区与访问级别（守护只要求每节至少一处，重复标记无碍）。
- 21 个章节的认领由守护用例 `testReferenceSectionsAreClaimedBySkillRules` 逐字核对；SPEC-14 的规则↔文档映射按 README 登记在 atb-eslint-plugin 侧核验规则文件真实存在（Swift 侧规则在 atb-swift-lint 仓库实现，不在本仓断言）。
- `skills/atb-req/closeout.md` 新增「上报前自查清单」节：plain-language 行文要求、test-writing 等待/基线原则与 litenvi v2 界面用例稳定性复核逐项列出，收口前自查。
- 实现约束（守护既有用例的连带要求）：打包进插件的 skills 文档不得出现完整条目编号；`lite-board.mjs` 等夹具锚点字符串只允许出现在 atb-refine-ext 文档，主干规则措辞避开这些锚点；不改 references 既有章节标题（改标题须同步全部标记）。

## 风险与边界

- 复制是覆盖式但不清理残留：runtime/skills/ 里来源已删除的旧文件保留（README「未覆盖范围」明确）。
- lint 报错文案的具体改法（SPEC-11/14 的实现面）在 atb-eslint-plugin、atb-swift-lint 仓库实现，本单只约定格式与映射。
- 提示词里的技能路径改为项目根相对路径后，Agent 需结合提示词「项目」行拼完整路径；壳 SKILL.md 与命令模板都写明了项目根相对语义与 init 兜底。

## 实施记录（开发阶段补充）

- 实现按上述方案落地；守护用例 12 例（SC-01～SC-12）全部转绿，修订用例 SC-LITENVI-SCOPE-04 转绿，同文件其余 5 例保持绿。
- 既有用例反查结论与 test-cases.md「用例影响」表一致：skill-reorg、test-spec-skill、test-comments-skill、test-writing-skill、litenvi-req、plugin-publish、skill-ext、config 四件、回执与登记合同用例全部通过；唯一例外 SC-NPM-02（插件清单版本 2.0.0 ≠ package.json 2.0.1）经在 dev 分支复跑确认与本单改动无关（dev 上同样报红），已按 /bug 口径登记 BUG-20261216-001 交人工排期，不在本单修复。
- 全仓 `npm run lint`（eslint . --max-warnings 0）0 错 0 警。
