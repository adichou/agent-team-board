# 测试用例 — REQ-20261201-007 文档与翻译增加 skills 文档检测：项目有 skills 目录时把各技能文档纳入 AI 总结查漏补缺

> 本单为需求：用例按规格编号分组，组内先正常后异常。每条规格原文与 README「规格」节逐字一致。

## 用例统计

共 7 个真实行为用例（无占位），全部在 `scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs`。

**当前红绿（第 3 轮分析，2026-12-01）**：工作区里已经留有开发实现（`scripts/lib/skills-check-store.mjs` 等），开发阶段把本单交回分析，指出用例文件自身有 6 处缺陷（见下方「用例影响」）。本轮逐条对照代码核实 6 处都成立，只修用例代码，不动业务实现；修订后 7 例全部通过（`node --test` 7 pass / 0 fail），lint 0 错误 0 警告。所以本单现在没有红灯用例——领取时已存在的引用块按「已有引用」处理，不是本轮新登记。第 2 轮首次分析时 7 例全红，红灯都落在 node:assert 的决定性断言上。

**尚未覆盖的范围**（见各用例的「未覆盖」）：SPEC-06-4 不在 dev 分支被拦（内存 Git 里构造不出场景）；原文片段出现多次的情形；缺 `--orig` / `--new` 的回执；点「重试 AI 技能核对」按钮；新一轮启动后旧决断不带入。

| 规格 | 用例 | 所在文件 / 方法 |
| --- | --- | --- |
| SPEC-01 | SC-SKILL-01 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_01_检测并列出技能及配套文档` |
| SPEC-01-1 | SC-SKILL-01、SC-SKILL-05 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_01_检测并列出技能及配套文档`；build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_05_文档合并前的技能核对门禁` |
| SPEC-01-2 | SC-SKILL-01 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_01_检测并列出技能及配套文档` |
| SPEC-02 | SC-SKILL-02 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_02_技能核对提示词与启动门禁` |
| SPEC-02-1 | SC-SKILL-02 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_02_技能核对提示词与启动门禁` |
| SPEC-02-2 | SC-SKILL-02、SC-SKILL-03 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_02_技能核对提示词与启动门禁`；build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_03_核对回执与清单展示` |
| SPEC-03 | SC-SKILL-03 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_03_核对回执与清单展示` |
| SPEC-03-1 | SC-SKILL-03 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_03_核对回执与清单展示` |
| SPEC-03-2 | SC-SKILL-03 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_03_核对回执与清单展示` |
| SPEC-04 | SC-SKILL-04 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_04_人工确认与决断持久化` |
| SPEC-04-1 | SC-SKILL-04 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_04_人工确认与决断持久化` |
| SPEC-05 | SC-SKILL-01、SC-SKILL-02 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_01_检测并列出技能及配套文档`；build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_02_技能核对提示词与启动门禁` |
| SPEC-06 | SC-SKILL-06 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_06_文档合并时应用已接受的技能文档修改` |
| SPEC-06-1 | SC-SKILL-07 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_07_原文已变化时暂停应用` |
| SPEC-06-2 | SC-SKILL-05（复用，不新增） | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_05_文档合并前的技能核对门禁` |
| SPEC-06-3 | SC-SKILL-06 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_06_文档合并时应用已接受的技能文档修改` |
| SPEC-06-4 | SC-SKILL-06（复用，不新增） | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_06_文档合并时应用已接受的技能文档修改` |
| SPEC-07 | SC-SKILL-05 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_05_文档合并前的技能核对门禁` |
| SPEC-07-1 | SC-SKILL-05 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_05_文档合并前的技能核对门禁` |
| SPEC-07-2 | SC-SKILL-05 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_05_文档合并前的技能核对门禁` |
| SPEC-07-3 | SC-SKILL-05 | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_05_文档合并前的技能核对门禁` |
| SPEC-08 | SC-SKILL-06（复用，不新增） | build-skills-doc-req-20261201-007.test.mjs / `test_SC_SKILL_06_文档合并时应用已接受的技能文档修改` |
### 用例影响

- **没有修改、删除任何既有用例**（包括其他条目名下的）。本单只有独立的新测试文件；既有 `build-docs*.test.mjs`、`hooks.test.mjs` 等一字未动。
- **第 3 轮（开发交回分析）修订本单自己的用例文件**——开发报告的 6 处用例缺陷，逐条对照代码核实都成立，修订都不放宽断言：

| 用例 | 位置 | 问题（已核实的代码事实） | 修订 |
| --- | --- | --- | --- |
| SC-SKILL-01 | 预期 4 | 断言表头 `文件（11 ·`，但本工作区 `i_PUBLISH_DOC_KEYS` 只有 README / CHANGELOG / FEATURES / AGENTS 四类，4 类 × 2 语言 + LICENSE = 9；「11」依赖 REQ-20261201-008 的 GUIDE.md，而 008 尚未合入 | 改为 `文件（9 ·`；008 合入时由 008 同步成 11 |
| SC-SKILL-02 | Agent 世界审核 | 写成 `agentWorld.f`，但 `i_openDocuments` 直接返回夹具本身，`agentWorld.f` 是 undefined，用例代码自身抛 TypeError | 改为 `agentWorld` |
| SC-SKILL-04 / 06 | 刷新重进 | `f_reenter` 只等 `#bldDocLangs` 出现，而该输入框在加载态就已渲染，随后 `count()` 读到 0 | `f_reenter` 进 docs 步骤改为等输入框可用（与 `i_openDocuments` 同口径），并在数建议卡前加就绪信号 |
| SC-SKILL-04 | 两条决断后的行状态 | 原期望 `有 1 处待确认 / 无问题 / 有 1 处待确认 / 无问题`，与 SPEC-03「全部决断为『已处理 n 处』」矛盾：SKILL.md 两条都已决断应为「已处理 2 处」 | 改为 `已处理 2 处 / 无问题 / 有 1 处待确认 / 无问题`（按规格纠正，不是放宽） |
| SC-SKILL-04 | 全部采纳后的行状态 | 原期望 guide.md 仍「有 1 处待确认」，与同一步的「待处理 0 项」自相矛盾 | 改为 `已处理 2 处 / 无问题 / 已处理 1 处 / 无问题` |
| SC-SKILL-05 / 07 | 无技能世界、人工改文件 | 调用了测试适配层没有的方法：seed 的 fs 只有 `mkdirSync / writeFileSync / readTextFile`（没有 `rmSync`），`environment.fs` 是 memfs 风格（写入叫 `writeTextFile`） | 无技能世界改为不种 `skills/`；人工改文件改用 `writeTextFile` |

- **必须保持绿灯的既有用例（开发时的护栏，不要为了过而改）**：
  - SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约（`scripts/tests/ui/build/build-docs-prompt.test.mjs` / `test_SC_BUILD_DOC_PROMPT_10_总结提示词静态前缀契约`）：本单不改「① AI 总结」提示词（人工答 q4 单独一轮），旧计划的总结提示词应逐字不变。
  - SC-BUILD-DOC-01 文档语言分组与只读审查（`scripts/tests/ui/build/build-docs.test.mjs` / `test_SC_BUILD_DOC_01_文档语言分组与只读审查`）：技能文档块加在文件列表之外，文件行与计数不变。
  - SC-BUILD-DOC-09 / 10 / 14 校对建议系列（build-docs.test.mjs）：本单的建议卡是独立的另一组，不碰 `data-chk-*` 与校对账本。
  - S3 Agent 无锁 Write 插件源码被拦截且内容未变（`scripts/tests/bin/agent/hooks.test.mjs`）：守卫不改。

### 入口与装配（atb/no-undeclared-entry-in-test）

- 全部用例放在 `ui/` 分区：启动命令 `atb serve`（package.json `uiTest.startup`），浏览器进入首页 `http://127.0.0.1:{port}/?project=<项目根>`，再点「发布」进入版本计划。调用的 helper 链：`i_openDocuments` / `i_openBuild` / `i_selectVersion`（lite-build-util.mjs）→ `i_openBoard`（lite-board.mjs，真实启动服务并导航首页）；`i_createMockAgent`（mock-agent.mjs）经真实 `atb` 命令驱动 CLI 边界；`i_item` / `i_boardData`（lite-board.mjs）播种看板数据。
- 环境边界全部经 litenvi-node 门面：文件走 lite-fs 内存卷，Git 走 lite-child_process 的 `git` 命令（合并用例在 `setup` 里真实 `git init -b main` 并切到 dev：技能文档进 main 基线、发布文档保持未跟踪，这样 ⑤ 提交才有东西可提交）。没有 Mock 任何自研业务函数，也没有手写运行账本——AI 的核对结论一律经 `atb skillscheck` 真实命令回执产生。

### 执行命令与预期红灯

```bash
# 本单用例（工作区已有开发实现，第 3 轮修订后 7 例全绿）
node --test scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs --max-warnings 0
# 护栏（实现后必须继续绿）
node --test scripts/tests/ui/build/build-docs-prompt.test.mjs scripts/tests/ui/build/build-docs.test.mjs scripts/tests/bin/agent/hooks.test.mjs
```

## 具体用例

### SPEC-01 检测范围与清单。 

**规格原文（与 README 逐字一致）**：

- **SPEC-01 检测范围与清单。** 前置环境：项目根目录下有 `skills/`。系统触发：打开「文档与翻译」步骤（以及页面的例行刷新）。预期结果：文档列表下方出现「技能及配套文档」块；`skills/` 的每个直接子目录里若有 `SKILL.md` 就算一个技能，该子目录下所有 `.md` 文件（递归，含子目录、未被 SKILL.md 链接的说明和示例）都算这个技能的配套文档；块标题显示「共 N 个技能 · M 份文档」，下面每份文档一行，列出相对路径（如 `skills/litenvi-refine/references/plain-language.md`）、所属技能名和状态，技能按名字母序、技能内文档按路径字母序；这份清单不进入发布文档文件列表，不计入文件总数和审核计数。

#### 正常流程

#### SC-SKILL-01 检测并列出技能及配套文档

- **前置数据 / 环境**：已合并版本 BLD-20261008-001、语言集 cn,en、五份默认语言文档在盘；项目根 `skills/` 下有 `demo-skill`（`SKILL.md`、`references/guide.md`、`examples/run.md`、`assets/logo.png`）、`other`（`SKILL.md`），以及不该算技能的 `skills/README.md`、`skills/notes/foo.md`、`skills/empty/a.md`（无 SKILL.md）。另一个世界不建 `skills/`。
- **真实入口操作**：进入「文档与翻译」看清单；点「① AI 总结」读提示词；在无技能世界看同一位置。
- **明确预期**：块标题「共 2 个技能 · 4 份文档」；四行路径依次为 `skills/demo-skill/SKILL.md`、`skills/demo-skill/examples/run.md`、`skills/demo-skill/references/guide.md`、`skills/other/SKILL.md`，技能名分别是 demo-skill ×3、other；初始状态都是「未核对」；中文发布文档清单仍是五份、表头仍是「文件（9 ·」（4 类 × 2 语言 + LICENSE；008 合入 GUIDE.md 后变 11）；总结提示词没有任何含 `skills/` 的行；无技能世界显示「未检测到技能文档」且没有「AI 技能核对」按钮。
- **观测位置与断言**：node:assert 对 `section.bld-docs-skills` 的 count、`.bld-skills-head` 文字正则、`.bld-skills-path` / `.bld-skills-skill` / `.bld-skills-status` 的文本序列 deepEqual、`#bldDocPanel_cn .bld-doc-row .bld-doc-fname` deepEqual、提示词正文按行过滤。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_01_检测并列出技能及配套文档`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_01_检测并列出技能及配套文档"}
```

### SPEC-01-1 没有技能时跳过。 

**规格原文（与 README 逐字一致）**：

- **SPEC-01-1 没有技能时跳过。** 前置环境：项目根没有 `skills/`，或 `skills/` 下没有任何含 `SKILL.md` 的直接子目录。预期结果：块仍然显示，内容是「未检测到技能文档」，不报错、不出现「AI 技能核对」按钮，也不设文档合并的技能核对门禁。
本项与 SC-SKILL-01、SC-SKILL-05 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-01 检测并列出技能及配套文档）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_01_检测并列出技能及配套文档"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_05_文档合并前的技能核对门禁"}
```

### SPEC-01-2 排除项。 

**规格原文（与 README 逐字一致）**：

- **SPEC-01-2 排除项。** 前置环境：`skills/` 下有散落在根的 `.md`（如 `skills/README.md`）、没有 `SKILL.md` 的目录、非 `.md` 文件。预期结果：这些都不进清单；`skills/` 以外（包括插件清单声明的其他路径）一律不扫描。
本项与 SC-SKILL-01 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-01 检测并列出技能及配套文档）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_01_检测并列出技能及配套文档"}
```

### SPEC-02 独立一轮核对与提示词。 

**规格原文（与 README 逐字一致）**：

- **SPEC-02 独立一轮核对与提示词。** 前置环境：检测到技能文档，默认语言发布文档全部「已审核」。操作：点「AI 技能核对」按钮；或 Agent 执行 `atb skillscheck start --id <计划号>`。预期结果：按钮把提示词复制到剪贴板并展开预览框；命令返回 `runId` 与同一份提示词。提示词包含：项目路径、发布计划号、执行编号、CLI 入口；「技能及配套文档清单」，每行形如 `- skills/demo-skill/SKILL.md（demo-skill）`；「已审核的发布文档清单」（默认语言已审核文档，作为核对的口径依据）；本版关联范围；回执命令原文 `atb skillscheck issue <执行编号> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"`、`atb skillscheck done <执行编号> --summary "<一两句要点>"`、`atb skillscheck fail <执行编号> --reason "<短句原因>"`；约束原文「只读核对：不修改、不保存、不提交任何技能文档」，并要求每条建议给出目标文件、位置、原文片段、替换文字和说明，过时（本版已改掉或删掉的写法）与缺失（本版新增但技能文档没写的行为）分开标注，拿不准的不报。核对与「① AI 总结」「③ AI 校对」「④ AI 翻译」互不占用，使用自己的独立锁。

#### 正常流程 + 异常流程

#### SC-SKILL-02 技能核对提示词与启动门禁

- **前置数据 / 环境**：同 SC-SKILL-01 的有技能世界（页面一个、Agent 命令行一个）和一个无技能世界；默认语言五份文档未审核。
- **真实入口操作**：看「AI 技能核对」按钮的禁用与提示；审查对话框逐文件通过五份审核；点按钮读提示词；点「④ AI 翻译」读提示词；Agent 在另一个有技能世界执行 `atb skillscheck start --id BLD-20261008-001 --json`；Agent 在无技能世界（五份已审核）执行同一命令。
- **明确预期**：未审核时按钮 `aria-disabled="true"` 且 title 含 `README.md`；审核后解锁；页面提示词含三行清单 `- skills/demo-skill/SKILL.md（demo-skill）` 等、「已审核的发布文档清单」与 `- README.md`、三条回执命令原文、「只读核对：不修改、不保存、不提交任何技能文档」；翻译提示词没有含 `skills/` 的行；Agent 提示词同样含清单行与只读约束；无技能时命令退出码非 0 且输出含「未检测到技能文档」。
- **观测位置与断言**：node:assert 对按钮属性、提示词正文 includes；解锁用 Playwright expect.poll 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_02_技能核对提示词与启动门禁`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_02_技能核对提示词与启动门禁"}
```

### SPEC-02-1 启动门禁。 

**规格原文（与 README 逐字一致）**：

- **SPEC-02-1 启动门禁。** 前置环境：检测到技能文档，默认语言还有文档未审核。预期结果：「AI 技能核对」按钮禁用，悬浮提示点名未审核的文件；命令 `atb skillscheck start` 失败并给出同样的缺口说明。
本项与 SC-SKILL-02 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-02 技能核对提示词与启动门禁）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_02_技能核对提示词与启动门禁"}
```

### SPEC-02-2 单例与无技能拒绝。 

**规格原文（与 README 逐字一致）**：

- **SPEC-02-2 单例与无技能拒绝。** 前置环境：已有一轮核对进行中；或没有检测到技能文档。预期结果：再次启动失败，原因分别是「已有进行中的 AI 技能核对」或「未检测到技能文档」。
本项与 SC-SKILL-02、SC-SKILL-03 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-02 技能核对提示词与启动门禁）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_02_技能核对提示词与启动门禁"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_03_核对回执与清单展示"}
```

### SPEC-03 回执与清单展示。 

**规格原文（与 README 逐字一致）**：

- **SPEC-03 回执与清单展示。** 前置环境：一轮核对进行中。触发：Agent 逐条回执 `issue`，最后 `done`。预期结果：每条回执即时出现在「技能及配套文档」块下方的建议列表，按回执顺序排列；每张建议卡显示类型章（过时 / 缺失）、位置、目标文件、说明，以及可展开的「修改前（原文片段）/ 修改后（替换文字）」差异，和「接受」「拒绝」按钮；块内显示运行状态：进行中为「AI 技能核对进行中 · 已回执 N 条建议」，收尾后为「AI 技能核对已完成」；右侧计数「待处理 N 项」是还没接受或拒绝的建议数；清单每行的状态按该文件的建议数显示：没有任何建议且已收尾为「无问题」，有 n 条未决断为「有 n 处待确认」，全部决断为「已处理 n 处」，尚未收尾为「未核对」。收尾后不能再回执（原因含「已收尾」）。
本规格是两个子项（SPEC-03-1 非法回执、SPEC-03-2 中断与重试）的汇总，三者由同一个用例证明（正文见 SPEC-03-1）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_03_核对回执与清单展示"}
```

### SPEC-03-1 非法回执。 

**规格原文（与 README 逐字一致）**：

- **SPEC-03-1 非法回执。** 前置环境：一轮核对进行中。操作：回执不在清单里的文件、类型不是 过时 / 缺失、缺 `--orig` 或 `--new`。预期结果：命令失败、不写入任何建议，原因分别点名「非技能文档文件」「--type」「--orig / --new」。

#### SC-SKILL-08 缺失原文或替换文字的回执被拒（第 4 轮 QA 新增）

- **前置数据 / 环境**：有技能世界，默认语言五份已审核；Agent 已启动核对（不回执、不收尾）。
- **真实入口操作**：Agent 分别用四种非法参数回执：过时类 `--orig` 空串、省略 `--new`、缺失类省略 `--orig`、`--new` 只有空白；刷新看清单；运行未收尾时直接 POST `/api/build/docs-skills/decision`。
- **明确预期**：四种回执退出码均非 0，原因分别点名 `--orig` / `--new`；页面上没有任何建议卡、显示「已回执 0 条建议」；未收尾的决断接口返回 400 且原因含「未收尾」。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_08_缺失原文或替换文字的回执被拒`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_08_缺失原文或替换文字的回执被拒"}
```


#### 异常流程为主（含进行中的正常展示）

#### SC-SKILL-03 核对回执与清单展示

- **前置数据 / 环境**：有技能世界，默认语言五份已审核。
- **真实入口操作**：Agent `skillscheck start` 后立刻再 start 一次；回执三条建议（`SKILL.md` 过时 + 缺失、`guide.md` 过时）；回执 `skills/README.md`、回执 `--type 随便`；刷新看进行中；`done` 后再回执一条；新一轮 `fail --reason`。
- **明确预期**：重复 start 退出码非 0 且含「已有进行中的 AI 技能核对」；两条非法回执退出码非 0，分别含「非技能文档文件」「--type」；进行中显示「AI 技能核对进行中」与「已回执 3 条建议」，三张卡的类型依次是 过时 / 缺失 / 过时，首卡含位置「## 安装」、说明「安装命令已改名」、原文与替换文字，第三卡含目标文件路径；「待处理 3 项」；四行状态 `有 2 处待确认 / 未核对 / 有 1 处待确认 / 未核对`；收尾后再回执退出码非 0 且含「已收尾」；完成后显示「AI 技能核对已完成」且三卡保留；中断后显示「AI 技能核对中断：读取技能目录失败」并有 `[data-skc-retry]` 重试按钮。
- **观测位置与断言**：node:assert 对命令退出码与输出、块内文字正则、`.bld-skc-type` 序列 deepEqual、卡片 innerText、`.bld-docs-skc-count`、行状态序列。
- **未覆盖**：缺 `--orig` / `--new` 的回执、新一轮启动后旧决断不带入、点「重试 AI 技能核对」。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_03_核对回执与清单展示`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_03_核对回执与清单展示"}
```

### SPEC-03-2 中断与重试。 

**规格原文（与 README 逐字一致）**：

- **SPEC-03-2 中断与重试。** 前置环境：Agent 执行 `atb skillscheck fail --reason`。预期结果：状态显示「AI 技能核对中断：<原因>」，已回执的建议保留，块内出现「重试 AI 技能核对」按钮（重新复制提示词，新一轮覆盖旧结论）；新一轮启动后上一轮的接受 / 拒绝决断不带入。

#### SC-SKILL-09 中断门禁与重试新一轮不带入旧决断（第 4 轮 QA 新增）

- **前置数据 / 环境**：可合并世界（发布文档已提交）；Agent 第一轮回执一条并 done，人工拒绝该建议；第二轮回执被 Agent `fail --reason` 中断。
- **真实入口操作**：看「文档合并」按钮；回「文档与翻译」点「重试 AI 技能核对」；看清单与合并按钮；Agent 收尾重试出的空新一轮后再看合并按钮。
- **明确预期**：中断时合并按钮禁用且 title 含「AI 技能核对中断」；重试后出现提示词预览（含新一轮执行编号）、块显示进行中已回执 0 条、旧建议卡消失、每行状态回「未核对」、待处理 0 项；进行中合并按钮 title 含「AI 技能核对进行中」；新一轮收尾后合并按钮解锁（旧一轮决断与中断均不带入）。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_09_中断门禁与重试新一轮不带入旧决断`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_09_中断门禁与重试新一轮不带入旧决断"}
```

本项与 SC-SKILL-03 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-03 核对回执与清单展示）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_03_核对回执与清单展示"}
```

### SPEC-04 人工确认。 

**规格原文（与 README 逐字一致）**：

- **SPEC-04 人工确认。** 前置环境：核对已收尾。操作：对每条建议点「接受」或「拒绝」，或点「全部采纳建议」。预期结果：接受 / 拒绝只是记录决断，不改磁盘文件；决断保存在这轮运行里，刷新页面、换浏览器重进都不丢；已决断的建议显示状态章「已接受」/「已拒绝」且不再有接受 / 拒绝按钮；「全部采纳建议」把剩余未决断的建议全部记为接受；「待处理 N 项」同步变化。

#### 正常流程 + 异常流程

#### SC-SKILL-04 人工确认与决断持久化

- **前置数据 / 环境**：有技能世界，五份已审核；Agent 回执三条并 `done`。
- **真实入口操作**：点第 1 条「接受」、第 2 条「拒绝」；刷新重进；点「全部采纳建议」；直接 `fetch('/api/build/docs-skills/decision')` 发越界 `idx=9`、非技能文件、`decision=maybe` 三种请求。
- **明确预期**：三条待处理时各有接受 / 拒绝按钮；接受后「待处理 2 项」、第 1 卡「已接受」；拒绝后「待处理 1 项」、第 2 卡「已拒绝」、只剩 1 个接受按钮，行状态 `已处理 2 处 / 无问题 / 有 1 处待确认 / 无问题`（SKILL.md 两条都已决断）；刷新后计数、状态章与行状态不变；全部采纳后「待处理 0 项」、第 3 卡「已接受」，行状态 `已处理 2 处 / 无问题 / 已处理 1 处 / 无问题`；三种非法决断都返回 400。
- **观测位置与断言**：node:assert 对按钮 count、卡片 innerText 正则、行状态 deepEqual、接口 status；计数变化用 Playwright expect.poll 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_04_人工确认与决断持久化`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_04_人工确认与决断持久化"}
```

### SPEC-04-1 决断接口兜底。 

**规格原文（与 README 逐字一致）**：

- **SPEC-04-1 决断接口兜底。** 前置环境：核对已收尾。操作：直接调用 `POST /api/build/docs-skills/decision`（`id`、`runId`、`file`、`idx`、`decision`）。预期结果：`idx` 越界、`file` 不在清单、`decision` 不是 accepted / rejected 时返回 400，不记决断。
本项与 SC-SKILL-04 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-04 人工确认与决断持久化）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_04_人工确认与决断持久化"}
```

### SPEC-05 不翻译、不并入总结。 

**规格原文（与 README 逐字一致）**：

- **SPEC-05 不翻译、不并入总结。** 前置环境：检测到技能文档。预期结果：技能文档不进「① AI 总结」和「④ AI 翻译」的提示词清单，不进发布文档文件列表，不进审核门禁；它们只走 SPEC-02 的核对。
本项与 SC-SKILL-01、SC-SKILL-02 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-01 检测并列出技能及配套文档）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_01_检测并列出技能及配套文档"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_02_技能核对提示词与启动门禁"}
```

### SPEC-06 文档合并时应用并入库。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06 文档合并时应用并入库。** 前置环境：发布文档已提交（⑤），当前分支是 dev，核对已收尾且至少一条建议为「已接受」。操作：在「文档合并」点「文档合并入 main」。预期结果：看板先逐条校验每条已接受建议的原文片段在当前磁盘文件里恰好出现一次，全部通过后才动手：把替换结果写入文件，在 dev 上单独提交一笔，主题 `docs: 技能文档 <计划号>`（风格与 `docs: 发布文档 <计划号>` 一致），然后把发布文档提交和这笔技能文档提交一起重放进本地 main；完成后 main 与 dev 都带有改好的技能文档，页面提示合并成功；被拒绝和未决断的建议不应用，不在已接受建议范围内的文件一个字节都不动；不需要另立条目、不需要认领，也不执行 push。

#### SC-SKILL-11 缺失类建议合并时按位置插入或追加（第 4 轮 QA 新增）

- **前置数据 / 环境**：可合并世界；Agent 回执两条缺失类建议（一条 `--at`「## 上报」恰好命中一行、一条 `--at` 为空）并收尾。
- **真实入口操作**：点「全部采纳建议」；进「文档合并」点「文档合并入 main」。
- **明确预期**：合并成功 toast；dev 工作区与 main 里的 SKILL.md 在「## 上报」行后插入第一条替换文字、文末追加第二条、原有过时写法不动；dev 头提交主题 `docs: 技能文档 BLD-20261008-001`；main 头两笔依次为技能文档提交与发布文档提交。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_11_缺失类建议合并时按位置插入或追加`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_11_缺失类建议合并时按位置插入或追加"}
```


#### 正常流程

#### SC-SKILL-06 文档合并时应用已接受的技能文档修改

- **前置数据 / 环境**：同 SC-SKILL-05 的有技能世界；`skills/demo-skill/SKILL.md` 含 `npm install demo` 一处；Agent 回执两条（`SKILL.md`、`skills/other/SKILL.md`）并 `done`。
- **真实入口操作**：接受第 1 条、拒绝第 2 条；进「文档合并」点「文档合并入 main」；刷新后重点一次「重新执行文档合并（幂等）」。
- **明确预期**：接受 / 拒绝后磁盘上的 `SKILL.md` 仍是原文（决断不写盘）；合并成功 toast 含「文档已合并入 main」；dev 头提交主题 `docs: 技能文档 BLD-20261008-001`；main 头两笔依次是该提交与 `docs: 发布文档 BLD-20261008-001`；`main:skills/demo-skill/SKILL.md` 含 `npm i demo` 且不含原文；`main:skills/other/SKILL.md` 与合并前一致；`main:skills/README.md` 未变；dev 工作区文件已更新；重试后 main 上「docs: 技能文档」提交仍只有 1 笔。
- **观测位置与断言**：node:assert 对内存 Git 的 `log` / `show` 输出、lite-fs 读到的文件内容。
- **未覆盖**：SPEC-06-4（不在 dev 分支被拦）。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_06_文档合并时应用已接受的技能文档修改`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_06_文档合并时应用已接受的技能文档修改"}
```

### SPEC-06-1 原文已变化时暂停。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06-1 原文已变化时暂停。** 前置环境：已接受的建议，其原文片段在当前文件里已找不到，或出现不止一次（例如核对后有人改过这个文件）。操作：点「文档合并入 main」。预期结果：合并在写任何文件之前停下：没有文件被改写、dev 和 main 都不产生技能文档提交；页面红色提示含「原文已变化」、点名的目标文件和「请重新核对」；对应建议卡状态变为「过期」。人工重新核对（新一轮）后再合并。

#### SC-SKILL-10 原文片段出现多次时暂停应用（第 4 轮 QA 新增）

- **前置数据 / 环境**：可合并世界；人工先把 SKILL.md 改成原文片段出现两次，再提交发布文档；Agent 回执一条以该原文为片段的过时建议并收尾，人工接受。
- **真实入口操作**：进「文档合并」点「文档合并入 main」；回「文档与翻译」看建议卡。
- **明确预期**：toast 含「原文已变化」、目标文件路径与「重新核对」；两处原文都保持原样（整文件未被改写）；dev / main 都没有「docs: 技能文档」提交；建议卡显示「过期」。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_10_原文片段出现多次时暂停应用`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_10_原文片段出现多次时暂停应用"}
```


#### 异常流程

#### SC-SKILL-07 原文已变化时暂停应用

- **前置数据 / 环境**：同 SC-SKILL-05 的有技能世界；Agent 回执一条（原文 `npm install demo`）并 `done`；随后人工把 `SKILL.md` 改成不含这段原文的内容。
- **真实入口操作**：接受该建议；进「文档合并」点「文档合并入 main」；回「文档与翻译」看建议卡。
- **明确预期**：toast 含「原文已变化」、目标文件路径和「重新核对」；磁盘文件保持人工修改后的内容；dev 与 main 都没有「docs: 技能文档」提交；建议卡显示「过期」。
- **观测位置与断言**：node:assert 对 toast 文字正则、lite-fs 文件内容、内存 Git `log`。
- **未覆盖**：原文片段出现多次的情形。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_07_原文已变化时暂停应用`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_07_原文已变化时暂停应用"}
```

### SPEC-06-2 没有需要应用的改动。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06-2 没有需要应用的改动。** 前置环境：检测到技能文档，核对已收尾，所有建议都已拒绝，或 AI 回执无问题。预期结果：文档合并与现在完全一样，不产生技能文档提交。
本项没有专用用例：SC-SKILL-05 的「拒绝后按钮不再禁用」「无技能世界不禁用」证明了门禁这一面；「合并不产生技能文档提交」按现有合并逻辑本就成立（现在没有任何写 `skills/` 的代码），实现后由 SC-SKILL-06 的 Git 断言从反面守护（它只在接受一条建议时才出现技能文档提交）。此处复用 SC-SKILL-05 的红灯引用，不新增用例。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_05_文档合并前的技能核对门禁"}
```

### SPEC-06-3 重试幂等。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06-3 重试幂等。** 前置环境：SPEC-06 已成功执行一次。操作：再点一次「重新执行文档合并（幂等）」。预期结果：返回「已合入、不重复执行」，main 上技能文档提交仍只有一笔。
本项与 SC-SKILL-06 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-06 文档合并时应用已接受的技能文档修改）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_06_文档合并时应用已接受的技能文档修改"}
```

### SPEC-06-4 不在 dev 分支。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06-4 不在 dev 分支。** 前置环境：有已接受的建议，当前分支不是 dev。预期结果：合并在写文件前被拦下，提示先切到 dev（沿用「不自动切分支」口径），与 ⑤ 提交一致。

#### SC-SKILL-12 不在 dev 分支时合并被拦（第 4 轮 QA 新增）

- **前置数据 / 环境**：可合并世界；发布文档已在 dev 提交；Agent 回执一条并收尾、人工接受；随后用 `git switch -c feature-x` 把当前分支切离 dev（发布文档已入库，文件内容不变，可构造出此前认为构造不出的黑盒场景）。
- **真实入口操作**：进「文档合并」点「文档合并入 main」。
- **明确预期**：toast 含「不在 dev」并点名 `feature-x`；当前分支仍是 feature-x（看板不自动切分支）；SKILL.md 保持原文、dev / main 都没有「docs: 技能文档」提交（无部分落盘，可切回 dev 重试）。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_12_不在dev分支时合并被拦`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_12_不在dev分支时合并被拦"}
```

本项没有专用用例（复用 SC-SKILL-06 的红灯引用）。原因：在 litenvi 内存 Git 里把当前分支切离 dev 后，⑤ 提交本身就会被既有的「必须在 dev」拦下，构造不出「文档已提交、合并时不在 dev」的黑盒场景；开发实现时按 SPEC-06-4 处理，这条留待开发阶段在真实仓库手工验证。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_06_文档合并时应用已接受的技能文档修改"}
```

### SPEC-07 合并前的核对。 

**规格原文（与 README 逐字一致）**：

- **SPEC-07 合并前的核对。** 前置环境：检测到技能文档，发布文档已提交。预期结果：「文档合并入 main」按钮在下面任一情况下禁用（灰色、悬浮提示原因），直接调接口 `POST /api/build/docs/merge` 返回 400 和同样的原因：(a) 这个版本还没有做过技能核对；(b) 核对进行中；(c) 还有未决断的建议。全部决断后解除。
本规格是三个子项（07-1 / 07-2 / 07-3）的汇总，全部由 SC-SKILL-05 一个用例证明（正文见 SPEC-07-1）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_05_文档合并前的技能核对门禁"}
```

### SPEC-07-1 尚未核对。 

**规格原文（与 README 逐字一致）**：

- **SPEC-07-1 尚未核对。** 预期结果：提示「尚未进行 AI 技能核对」。

#### 异常流程（门禁）+ 正常放行

#### SC-SKILL-05 文档合并前的技能核对门禁

- **前置数据 / 环境**：已合并版本、关联一个条目、语言集仅 cn、五份默认文档未入 Git、`skills/` 已在 main 基线；当前分支 dev（另一个世界没有 `skills/`）。
- **真实入口操作**：审查五份并 ⑤ 提交；进「文档合并」看按钮；直接调 `POST /api/build/docs/merge`；Agent 启动核对（不收尾）后刷新；回执一条并 `done` 后刷新、再调接口；回「文档与翻译」拒绝这条建议再看按钮；无技能世界同样提交后看按钮。
- **明确预期**：未核对时按钮 `aria-disabled="true"`、title 含「尚未进行 AI 技能核对」，接口 400 且 error 含同样文字；进行中 title 含「AI 技能核对进行中」；有一条待确认时 title 含「还有 1 条建议待确认」、接口 400；拒绝后按钮不再禁用；无技能世界按钮不因技能核对被禁用。
- **观测位置与断言**：node:assert 对按钮属性、接口 status 与 error 文案；toast 与文档审核用 Playwright expect 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_05_文档合并前的技能核对门禁`

```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_05_文档合并前的技能核对门禁"}
```

### SPEC-07-2 核对进行中。 

**规格原文（与 README 逐字一致）**：

- **SPEC-07-2 核对进行中。** 预期结果：提示「AI 技能核对进行中」。
本项与 SC-SKILL-05 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-05 文档合并前的技能核对门禁）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_05_文档合并前的技能核对门禁"}
```

### SPEC-07-3 还有待确认的建议。 

**规格原文（与 README 逐字一致）**：

- **SPEC-07-3 还有待确认的建议。** 预期结果：提示「技能文档核对还有 N 条建议待确认」；全部接受或拒绝后按钮恢复可用。
本项与 SC-SKILL-05 共用同一用例，不新增；正文见该用例首次出现处（SC-SKILL-05 文档合并前的技能核对门禁）。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_05_文档合并前的技能核对门禁"}
```

### SPEC-08 守卫规则不变。 

**规格原文（与 README 逐字一致）**：

- **SPEC-08 守卫规则不变。** 前置环境：任何情况。预期结果：`scripts/state-guard.mjs` 一行不改——在本仓库（插件根及其条目工作区）内，Agent 无认领锁直接 Write/Edit `skills/` 下的文件照旧被拦截，其他项目不受这道守卫约束；技能文档的写入只由看板在 SPEC-06 的文档合并时完成，不经过 Agent 的工具调用。
本项是「守卫不改」的不变量，没有专用红灯用例（守卫现在就是这个行为，按它写出的用例必绿，refine done 拒绝登记绿灯）。间接证据来自既有绿灯用例 S3「Agent 无锁 Write 插件源码被拦截且内容未变」（`scripts/tests/bin/agent/hooks.test.mjs` / `test_S3_Agent_无锁_Write_插件源码被拦截且内容未变`），以及 `scripts/state-guard.mjs` 的 `PROTECTED_DIRS` 含 `skills`；本单开发不应改这个文件，改了由人工在代码审查时发现。此处复用 SC-SKILL-06 的红灯引用，它证明技能文档的入库由看板在合并时完成、不依赖 Agent 的工具调用。
```code-ref-js
{"path":"scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs","method":"test_SC_SKILL_06_文档合并时应用已接受的技能文档修改"}
```
