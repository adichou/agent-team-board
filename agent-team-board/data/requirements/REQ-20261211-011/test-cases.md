# 测试用例 — REQ-20261211-011 支持用户项目对 ATB 技能的扩展

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

**总数：11 例，全部是本单新登记的真实行为用例，当前均为红灯（2026-12-11 第一轮分析）。** 红灯都是 `ERR_ASSERTION` 有效断言失败（`-ext` 扩展文件缺失、fixture 打包把 `-ext` 目录漏进包、分发包内仍有 `atb-test-writing.md`、通用文档仍有对它的引用），没有加载错误、跳过、取消、超时或占位断言；另有 3 个既有用例不受本单影响的断言保持绿（测试-comments SC-01/SC-02/SC-05，见下方影响表）。

涉及三个测试文件（bin/commands 分区，入口统一是子进程执行的模拟 `npm pack --json`）：

| 文件 | 状态 | 本单用例 | 方法 |
| --- | --- | --- | --- |
| `scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs` | 新增 | SC-01、SC-02、SC-03 | `testFixtureExtDirsExcludedFromPackage` / `testShippedPackageHasNoAtbSpecificContent` / `testExtDocsCarryAtbSpecificAnchors` |
| `scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs` | 修订既有 | SC-04、SC-05、SC-10、SC-11 | `testSpecLinksResolveInPackage` / `testOldPathsKeepNoSpecBody` / `testNodeReferenceLinksToSpec` / `testMainSkillLinksToSpec` |
| `scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` | 修订既有 | SC-07、SC-08、SC-09 | `testAtbSpecKeepsOwnRequirements` / `testGenericDocHasBothLanguageExamples` / `testEntriesLinkSameGenericDoc` |

| 规格编号 | 对应用例（主） | 关联 | 数量 |
| --- | --- | --- | --- |
| SPEC-01 位置与命名 | SC-01 | SC-11（dev-ext 目录落地） | 1 |
| SPEC-02 进 Git、不进包 | SC-02、SC-03、SC-04 | — | 3 |
| SPEC-03 进发版核对 | 豁免专用用例（见下） | — | 0 |
| SPEC-04 首个使用者 ATB 的迁移 | SC-05、SC-06、SC-07 | SC-01（锚点）、SC-04（断链） | 3 |
| SPEC-05 扩展与通用的关系 | SC-08、SC-09、SC-10、SC-11 | — | 4 |

跨规格用例统计只计一次：SC-01 主归 SPEC-01、同时覆盖 SPEC-04 的内容锚点与 SPEC-02 的「不进包」；SC-04 主归 SPEC-02、同时覆盖 SPEC-04 的「旧文件断链清零」；SC-11 主归 SPEC-05、同时覆盖 SPEC-01 的 dev-ext 目录落地。

**SPEC-03 豁免专用用例**：现行检测规则（`scripts/lib/skills-check-store.mjs` 的 `i_detectSkillDocs`）只排除点开头目录，凡含 `SKILL.md` 的直接子目录连同递归 .md 一律纳入，`-ext` 目录天然在列——本规格是对现状的确认，没有新行为可红灯，登记用例即属护栏；护栏用例不登记，防回归由 REQ-20261201-007 的既有用例（`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` 的 SC-SKILL-01 检测清单用例）承担。

**实际运行命令**（在条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs
npx eslint scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs
```

**当前红绿结果（第一轮分析，2026-12-11）**：三文件共 14 例，11 例 `ERR_ASSERTION` 红灯（本单登记的全部用例），3 例保持绿；`npx eslint` 对三个文件 0 错误 0 警告。红灯逐条原因：`skills/atb-req-ext`、`skills/atb-refine-ext/test-writing.md`、`skills/atb-dev-ext/SKILL.md` 尚不存在；真实 `package.json` 的 `files` 仍整目录收 `skills/`（fixture 的 `-ext` 目录漏进包）；包内仍有 `skills/agent-team-board/atb-test-writing.md`，且通用文档仍有指向它的链接。

**测试入口与装配**（按项目 `atb/no-undeclared-entry-in-test` 规则）：

- 文件分区 `bin/commands/`：与 REQ-20261126-001、REQ-20261130-003、REQ-20261204-003 的包产物用例同区；每例都经模拟 npm pack（真实分发入口）或读包快照驱动，不运行无关命令凑入口。
- 调用的 helper 链：`scripts/tests/lib/mock-agent.mjs`（`i_resetHookWorld`、`i_MOCK_PROJECT_ROOT`）、`scripts/tests/lib/npm-atb-snapshot.mjs`（`i_packAtbSnapshot`）。
- 环境边界：真实仓库文件只读经 lite-fs 透传（仓库根在 exclude 白名单内）；fixture 世界落在内存卷（真实 `package.json` + 真实 skills 子目录名 stub 化 + 三个 `-ext` 目录）；每例在 `t.after` 卸载全部门面，用例间不串场。
- 时间可控：全部为同步 spawnSync 与文件读取，无任何真实等待或睡眠。

**用例影响与核查**（规格影响既有用例的修订依据；方法标识符全部保持原名，REQ-20261130-003 与 REQ-20261204-003 条目文档里的 code-ref 引用仍按 path+method 解析到当前源码）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261130-003 SC-01 真源唯一 | test-spec-skill · `testSpecShippedOnceInMainSkill` | SPEC-02/SPEC-04：规范真源由主技能目录迁至 `skills/atb-refine-ext/test-writing.md`，且不进包 | 输入真源路径改 `-ext` 位置；预期由「包内恰有一份」改「仓库真源唯一 + 包内零份 + `-ext` 不进包」 | 修改。本体专属规范随扩展机制迁出插件，包内不应再有它 | 同上命令 |
| REQ-20261130-003 SC-02 主技能入口 | test-spec-skill · `testMainSkillLinksToSpec` | SPEC-05/SPEC-01：读取入口由主技能 SKILL.md 改为 `skills/atb-dev-ext/SKILL.md` 薄入口 | 入口文件与链接解析面（包内 → 仓库内）变化；新增「薄入口不复制夹具细节」「扩展文档不进包」断言 | 修改。薄入口是扩展约定的落地形态，主技能不再承载 ATB 专属入口 | 同上命令 |
| REQ-20261130-003 SC-03 node.md 链接 | test-spec-skill · `testNodeReferenceLinksToSpec` | SPEC-05：通用文档不得引用已迁出的 ATB 专属文件 | 预期由「正链接到 atb-test-writing 新位置」反转为「链接目标不含 atb-test-writing」；读取面改经包内 node.md（照常随包分发） | 修改。该文件下一步去向（010 的 references/test-writing.md）属 010 规格，本单只钉「去引用」 | 同上命令 |
| REQ-20261130-003 SC-04 链接包内有效 | test-spec-skill · `testSpecLinksResolveInPackage` | SPEC-02：迁出文件不得在包内留下断链；SPEC-04：扩展文档链接在仓库内有效 | 扫描面改「包内全部 .md 无指向 atb-test-writing 的链接目标」+ 仓库内四个 `-ext` 文档存在性与链接可解析 | 修改。规范本体不再进包，「包内链接有效」的对象随之变为「无断链」 | 同上命令 |
| REQ-20261130-003 SC-05 旧路径清除 | test-spec-skill · `testOldPathsKeepNoSpecBody` | SPEC-04：`skills/` 递归不再保留 atb-test-writing（含主技能目录旧位置） | 新增包内零份断言与 `skills/` 递归清点；.codex/.trae 旧入口检查保留 | 修改。旧位置清空是迁移的验收事实 | 同上命令 |
| REQ-20261204-003 SC-03 通用规范边界 | test-comments-skill · `testGenericDocHasBothLanguageExamples` | SPEC-05：通用文档不再引用 atb-test-writing | 预期 3 由「注明本体另遵循 atb-test-writing.md」反转为 doesNotMatch | 修改。通用规范引用已迁出文件即断链 | 同上命令 |
| REQ-20261204-003 SC-04 入口同落点 | test-comments-skill · `testEntriesLinkSameGenericDoc` | SPEC-05：入口清单去 atb-test-writing，新增「不再指向」负断言 | 入口集合改为两份通用入口；新增 stale 目标断言 | 修改。同上 | 同上命令 |
| REQ-20261204-003 SC-05 链接包内有效（保持绿） | test-comments-skill · `testGenericDocLinksResolveInPackage` | SPEC-04：入口清单随 atb-test-writing.md 迁出而收窄 | 文档清单由四份改三份（去 f_ATB_SPEC） | 修改。仅收窄扫描范围，断言语义不变，保持绿；按纪律不登记引用块、不计入红灯 | 同上命令 |
| REQ-20261204-003 SC-06 本体要求保留 | test-comments-skill · `testAtbSpecKeepsOwnRequirements` | SPEC-04：本体专属要求落 `skills/atb-refine-ext/test-writing.md`（仓库内），不再随包分发 | 读取面改仓库；锚点改为 lint 规则对应（no-missing-test-comment、no-invalid-test-assertions）、scripts/tests 分区与夹具用法；新增包内零份 + 不进包断言 | 修改。code-ref 语法与具名回调等通用要求已由 010 抽走，不在本单锚点内 | 同上命令 |

**开发轮用例修订登记（2026-12-12 分析收口轮）**：上表的用例修订写于 REQ-20261211-010 技能重组合并之前，认领基线留存的是当时含冲突标记的旧版内容；开发轮把三个用例文件对齐到 010 重组后的目录并清理冲突标记，这部分用例正文变化按上表修订之外的独立依据登记如下（本轮已对「认领基线快照 ↔ 工作区当前版本」逐字 diff 核对，未删除或放宽任何断言）：

| 文件 | 开发轮修订内容 | 断言影响 | 修订原因 |
| --- | --- | --- | --- |
| `test-spec-skill-req-20261130-003.test.mjs` | 清理合并冲突标记（保留本单分析轮的修订内容）；SC-03（`testNodeReferenceLinksToSpec`）的读取路径与注释由 `skills/litenvi-refine/references/node.md` 对齐到重组后的 `skills/atb-refine/tech/node.md` | 无，断言对象与语义不变 | 用例写于 010 重组合并前，引用的是旧技能路径；010 已把 node.md 迁至 `atb-refine/tech/`，不对齐则用例读不到文件 |
| `test-comments-skill-req-20261204-003.test.mjs` | 清理合并冲突标记；`f_DOC` / `f_MAIN_SKILL` / `f_REFINE_SKILL` 三个路径常量与 SC-04、SC-06 两处注释对齐到重组后目录（`skills/references/test-comments.md`、`skills/atb-req/SKILL.md`、`skills/atb-refine/SKILL.md`） | 无，用例体与断言一字未动 | 同上：路径常量写于重组前，010 已把通用规范与两个入口迁到新位置 |
| `skill-ext-req-20261211-011.test.mjs` | 夹具 helper `f_buildFixture` 收集「真实 skills 子目录名」时过滤 `-ext` 目录，helper 注释同步说明 | 无，属用例体之外的装配调整 | 实现落地后真实 skills/ 出现了 `-ext` 目录，不过滤会被误当通用目录收进夹具并断言进包，与该用例自身的排除断言矛盾 |

三处的实施依据见 design.md「实施记录（2026-12-12，开发轮）」。

**未覆盖范围**：

- 扩展文档的行文质量（是否通俗、可照抄执行）：由评审核对，不以字符串断言代替语义验证。
- 受管项目创建 `-ext` 扩展的实际操作流程：由使用项目自行完成，ATB 不介入，不设用例。
- 「项目根无对应 `-ext` 时通用技能流程不受影响」：载体是 REQ-20261211-010 将写入通用技能的扩展指引，010 落地后复核，本单无可执行入口。
- 「AI 技能核对列出 `-ext` 文档」：现状已满足（见 SPEC-03 豁免说明），登记即护栏，不登记。

## 具体用例

### SPEC-01 扩展技能的位置与命名

扩展技能的位置与命名固定为项目根 `skills/<通用技能名>-ext/SKILL.md`，即 `atb-req-ext`、`atb-refine-ext`、`atb-dev-ext`；目录内其他文档随该技能走；按需创建不必须齐全；不靠宿主自动触发，靠通用技能按固定路径读取（指引由 REQ-20261211-010 写入）。ATB 仓库自己按此约定落地三个扩展技能。

对应用例：SC-01（主，`atb-req-ext`/`atb-refine-ext` 落地与锚点）、SC-11（关联：`atb-dev-ext` 落地与薄入口）。

#### 正常流程

##### SC-01 扩展技能按命名约定落在仓库 skills/ 下且 ATB 专属锚点齐全

- 对应规格：SPEC-01（关联 SPEC-04 锚点、SPEC-02 不进包）。
- 前置数据：真实仓库 skills/ 与真实发布清单。
- 入口操作：模拟 npm pack 生成真实仓库包快照；读仓库 `skills/atb-req-ext/SKILL.md`、`skills/atb-refine-ext/test-writing.md` 与包文件清单。
- 预期：两个扩展文档在仓库内存在；前者含 `npm test`、`test:coverage`、`node --test` 锚点，后者含 `scripts/tests/`、`lite-board.mjs`、`mock-agent.mjs`、依赖登记锚点；两个文档都不在分发包内。
- 观测位置：仓库文件内容与包快照清单（只读）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs",
  "method": "testExtDocsCarryAtbSpecificAnchors"
}
```

### SPEC-02 进 Git、不进包

`-ext` 目录随 ATB 仓库进 Git；npm 包与三份插件清单的分发产物不含任何 `-ext` 路径；通用技能照常进包；排除规则不得误伤通用技能，迁出的 `atb-test-writing.md` 不得在包内留下断链。实现方式不限（逐目录枚举或否定模式均可，真实 npm 与模拟 npm 行为一致）。

对应用例：SC-02（fixture 排除行为，主）、SC-03（真实分发面干净，主）、SC-04（包内无断链，主）。

#### 正常流程

##### SC-02 发布清单须把扩展技能目录排除在包外

- 对应规格：SPEC-02。
- 前置数据：内存 fixture——真实 `package.json` + 真实 skills/ 子目录名（stub 化）+ 三个 `-ext` 目录（含 `atb-refine-ext/test-writing.md`）。
- 入口操作：对 fixture 执行模拟 npm pack --json。
- 预期：打包成功且夹具内 `-ext` 文件确已存在（夹具自检）；每个真实通用技能目录的 SKILL.md 照常进包；包内没有任何带 `-ext` 段的路径。
- 观测位置：包快照的文件清单。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs",
  "method": "testFixtureExtDirsExcludedFromPackage"
}
```

##### SC-03 分发包不含 ATB 专属测试规范与扩展目录

- 对应规格：SPEC-02（关联 SPEC-04）。
- 前置数据：真实仓库文件与发布清单。
- 入口操作：模拟 npm pack 生成真实仓库包快照。
- 预期：打包成功且包内有技能文档（基线）；包内没有任何含 `atb-test-writing` 的路径；没有任何带 `-ext` 段的路径。
- 观测位置：包快照的文件清单。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs",
  "method": "testShippedPackageHasNoAtbSpecificContent"
}
```

#### 异常流程

##### SC-04 分发包无指向迁出文件的断链且扩展文档链接在仓库内有效

- 对应规格：SPEC-02 异常流程（关联 SPEC-04）。
- 前置数据：真实仓库文件与发布清单。
- 入口操作：模拟 npm pack 生成包快照；逐个读取包内 .md 的站内链接与仓库内 `-ext` 文档。
- 预期：包内每个 .md 的站内链接目标都不含 `atb-test-writing`（包内已无该文件，指向即断链）；`atb-req-ext`、`atb-refine-ext` 的 SKILL.md 与 `atb-refine-ext/test-writing.md`、`atb-dev-ext/SKILL.md` 在仓库内存在且站内链接逐条可解析。
- 观测位置：包内文档链接目标与仓库文件存在性。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testSpecLinksResolveInPackage"
}
```

### SPEC-03 进发版核对

发版「AI 技能核对」清单包含 `-ext` 技能及其配套文档（与其他技能同口径），散落 .md 与无 SKILL.md 目录仍不算。

豁免专用用例：现行检测规则已天然纳入含 SKILL.md 的直接子目录（`-ext` 在列），本规格无新行为可红灯；护栏由 REQ-20261201-007 既有用例承担，护栏用例不登记（详见用例统计）。

### SPEC-04 首个使用者 ATB 的迁移

`atb-test-writing.md` 的 ATB 专属内容迁成三个扩展文档（流程约定 → `atb-req-ext/SKILL.md`；测试约定 → `atb-refine-ext/test-writing.md`；薄入口 → `atb-dev-ext/SKILL.md`）；迁移后 `skills/` 下不再保留该文件，包内无该文件且无指向它的链接。

对应用例：SC-05、SC-06、SC-07（主），SC-01（锚点）、SC-04（断链）。

#### 正常流程

##### SC-05 ATB 测试规范真源唯一且位于扩展技能目录

- 对应规格：SPEC-04。
- 前置数据：真实仓库 skills/ 与发布清单。
- 入口操作：模拟 npm pack；读仓库真源并递归清点 skills/ 下带夹具锚点的 .md。
- 预期：`skills/atb-refine-ext/test-writing.md` 存在且是 skills/ 下唯一带 `lite-board.mjs` 锚点的 .md；包内无任何含 `atb-test-writing` 的路径；真源不在包内。
- 观测位置：仓库文件、递归清点结果与包快照清单。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testSpecShippedOnceInMainSkill"
}
```

##### SC-06 仓库旧路径不再保留测试规范正文

- 对应规格：SPEC-04。
- 前置数据：真实仓库 skills/、.codex、.trae 目录与发布清单。
- 入口操作：模拟 npm pack；递归清点仓库 skills/ 与宿主私有旧目录。
- 预期：包内无含 `atb-test-writing` 的路径；`skills/` 递归清点不含任何 `atb-test-writing` 路径（旧位置 skills/agent-team-board/ 清空）；.codex 与 .trae 旧入口已删除。
- 观测位置：包快照清单与仓库目录清点。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testOldPathsKeepNoSpecBody"
}
```

##### SC-07 本体专属测试要求迁至扩展技能且不再随包分发

- 对应规格：SPEC-04。
- 前置数据：真实仓库扩展技能目录与发布清单。
- 入口操作：模拟 npm pack；读仓库 `skills/atb-refine-ext/test-writing.md` 正文。
- 预期：该文件存在（迁移目标）；正文保留 `no-missing-test-comment`、`no-invalid-test-assertions`、`scripts/tests/`、`lite-board.mjs`、`mock-agent.mjs` 锚点；通用注释规范仍在包内；包内无 `atb-test-writing` 且扩展文档不进包。
- 观测位置：仓库文件内容与包快照清单。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testAtbSpecKeepsOwnRequirements"
}
```

### SPEC-05 扩展与通用的关系

扩展是通用技能的补充不是替代；冲突以通用技能为准；ATB 落地的 `atb-dev-ext/SKILL.md` 是薄入口，只指引不复制；通用文档与入口不再引用已迁出的 `atb-test-writing`。

对应用例：SC-08、SC-09、SC-10、SC-11（主）。

#### 正常流程

##### SC-08 通用规范提供双语言示例且不再引用 ATB 专属文件

- 对应规格：SPEC-05。
- 前置数据：包内 test-comments.md（先断言存在再读正文）。
- 入口操作：模拟 npm pack 后读取包内通用规范正文。
- 预期：正文含 node:test 与 Swift @Test 双语言示例（既有预期保持）；正文不再出现 `atb-test-writing`。
- 观测位置：包内 test-comments.md 正文。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testGenericDocHasBothLanguageExamples"
}
```

##### SC-09 通用入口链接到同一份通用规范且不再指向 ATB 专属文件

- 对应规格：SPEC-05。
- 前置数据：包内两份通用入口文档与 test-comments.md。
- 入口操作：模拟 npm pack 后读取入口文档并解析站内链接。
- 预期：主技能与 litenvi-refine SKILL.md 都有链接落到 test-comments.md（既有预期保持）；链接目标里没有任何含 `atb-test-writing` 的路径。
- 观测位置：包内入口文档的链接目标。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testEntriesLinkSameGenericDoc"
}
```

##### SC-10 通用分析指引不再指向 ATB 专属测试规范

- 对应规格：SPEC-05。
- 前置数据：包内 node.md（照常随包分发）。
- 入口操作：模拟 npm pack 后读取包内 node.md 并解析站内链接。
- 预期：node.md 存在且含有站内链接（基线）；链接目标里没有任何含 `atb-test-writing` 的路径。
- 观测位置：包内 node.md 的链接目标。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testNodeReferenceLinksToSpec"
}
```

##### SC-11 开发薄入口技能有指向测试规范的可用入口

- 对应规格：SPEC-05（关联 SPEC-01 dev-ext 目录落地）。
- 前置数据：真实仓库扩展技能目录与发布清单。
- 入口操作：模拟 npm pack；读仓库 `skills/atb-dev-ext/SKILL.md` 并解析站内链接。
- 预期：薄入口在仓库内存在；站内链接落到 `skills/atb-refine-ext/test-writing.md`；薄入口不复制夹具细节（不含 `lite-board.mjs`）；沿链接读得到带夹具锚点的规范正文；扩展文档不进包。
- 观测位置：仓库文件内容、链接目标与包快照清单。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testMainSkillLinksToSpec"
}
```

## 开发轮执行记录（2026-12-12）

- 实现后本单三文件 14 例全绿（11 条登记用例全部转绿，3 条既有绿保持）：`node --test scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` → pass 14 / fail 0。
- 关联回归：plugin-publish-req-20261126-001 12/12、build-skills-doc-req-20261201-007 12/12；`npx eslint` 三文件 0 错 0 警；`npm run lint` 0 错 0 警。
- 开发轮用例之外的三处调整（断言未放宽，依据见 design.md 实施记录）：test-spec SC-03 与 test-comments 三个常量的读取路径对齐 REQ-010 重组后的目录（用例写于重组合并前）；skill-ext 夹具 helper 收集通用技能目录时过滤 `-ext`（实现落地后真实 skills/ 出现 -ext 目录，原口径会与该用例自身的排除断言矛盾；过滤在用例体之外的 helper 内）。

## 分析收口轮执行记录（2026-12-12，用例修订登记轮）

本轮目的：把开发轮对上表既有用例的路径对齐与冲突标记清理按上方「开发轮用例修订登记」正式登记，让系统按工作区当前版本重新留存认领基线；本轮不新登记用例、不改任何测试代码。开发轮调整后的现场由本轮真实复核：

- `node --test scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs`（在条目工作区根目录）→ pass 14 / fail 0，无跳过或取消。
- 关联回归：`node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` → pass 24 / fail 0（两文件各 12 例）。
- `npm run lint` → 0 错 0 警。
- 逐字 diff（认领基线快照 ↔ 工作区当前版本）确认三个用例文件的改动与「开发轮用例修订登记」表一致：冲突标记全部清除、仅路径常量/读取路径/注释与夹具 helper 变化，断言未删除或放宽。
