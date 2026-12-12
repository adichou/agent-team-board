# 设计 — REQ-20261211-011 支持用户项目对 ATB 技能的扩展

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

扩展技能机制的定义性决策（位置命名、加载方式、进 Git 不进包、进核对、与通用技能的关系）已在 2026-12-11 讨论确定，记录在条目 README 的规格节；本设计只补开发要用的现状事实、实现选项与测试装配。依赖 REQ-20261211-010 的技能改名与指引写入，落地顺序在 010 之后或合并实施。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单不引入任何新开源库——打包排除用 npm 自身能力，测试用已有依赖 `litenvi-node` 的 lite 门面；未使用开源库，不创建 licenses.md。

### 打包排除（SPEC-02）

现状事实（已在分析中核实）：

- `package.json` 的 `files` 现含整目录 `"skills"`，`-ext` 目录一旦落在 `skills/` 下就会进包。
- 真实 npm（本机 npm pack --dry-run 实测）与 litenvi-node 的模拟 npm pack（`i-npm-pack-files`）都支持 `files` 否定模式（如 `"skills"` + `"!skills/*-ext"`），且都保持「files 数组里的文件优先保留、子目录忽略规则仍生效」的语义；两者的排除行为一致，测试与发布不会出现两套结果。
- 三份插件清单的 `"skills"` 都是指向 `./skills` 的目录指针，不逐目录枚举；包内没有 `-ext` 目录时宿主不会发现它们，无需改清单。
- 发版「AI 技能核对」的检测（`scripts/lib/skills-check-store.mjs` 的 `i_detectSkillDocs`）只排除点开头目录，凡含 SKILL.md 的直接子目录连同递归 .md 一律纳入——`-ext` 目录天然在列，SPEC-03 无需改代码。

实现选项（任选其一，行为用例不锁写法）：`files` 逐目录枚举发布的技能目录（与 010 改名后的 `atb-req`/`atb-refine`/`atb-dev`/`references` 对齐）；或保留 `"skills"` 加否定模式 `"!skills/*-ext"`。注意否定模式必须写在 `"skills"` 之后（后匹配生效）。

### 迁移映射（SPEC-04 / SPEC-05）

`skills/agent-team-board/atb-test-writing.md` 现存内容在 010 抽走通用部分后的去向：

| 现内容 | 去向 |
| --- | --- |
| 流程铁律（验证范围、覆盖率口径、单跑用例命令） | `skills/atb-req-ext/SKILL.md` |
| 测试入口与分区、用例文件命名、夹具（lite-board / mock-agent / npm-atb-snapshot）用法、依赖写法登记 | `skills/atb-refine-ext/test-writing.md` |
| lint 规则对应的职责边界（no-missing-test-comment、no-invalid-test-assertions、访问级别等） | `skills/atb-refine-ext/test-writing.md`（lint 规则对应节） |
| 薄入口（何时读上面两份） | `skills/atb-dev-ext/SKILL.md`，只指引不复制 |

迁移后 `skills/` 下不再有 `atb-test-writing.md`；通用技能与 references 里指向它的链接一并摘除（摘除动作由 010 的链接重写覆盖，本单用例负向钉住「不得再引用」）。

### 测试装配

- 分区：bin/commands，入口是 `npm pack --json`（`atb/no-undeclared-entry-in-test` 认可，REQ-20261130-003），经 `scripts/tests/lib/npm-atb-snapshot.mjs` 与 `litenvi-node` 的 lite 门面执行；「排除行为」用真实 `package.json` + 内存 fixture（真实 skills 子目录名 stub 化 + 三个 `-ext` 目录）驱动模拟 pack，「分发面」直接对真实仓库的包快照断言。
- 曾经考虑把 `-ext` 技能文件的内容守护放 config 分区（`config/<技能名>.test.mjs` 约定守护），但 lint 的约定守护名绑定要求被守护文件已存在——分析阶段 `-ext` 文件尚未落地，lint 过不了；内容锚点改并入 bin 分区带打包入口的用例（用例先断存在再读锚点，红灯形态不受影响），开发落地后如需可再迁 config 守护。
- 红灯形态：全部失败为 `ERR_ASSERTION`（`-ext` 文件缺失、fixture 打包漏进 `-ext`、包内仍有 `atb-test-writing`、通用文档仍有引用），无加载错误、跳过或占位。

## 风险与边界

- **010 顺序依赖**：用例按最终形态（010 改名 + 011 迁移）断言。010 未落地期间，包内通用技能仍是旧名（agent-team-board 等），修订过的既有用例对旧路径的钉住（如 `skills/agent-team-board/SKILL.md`、`skills/litenvi-refine/references/node.md`）保持现名，由 010 的分析修订接手；011 自身的断言全部使用 `-ext` 固定名，不受改名影响。
- **锚点不锁全文**：扩展文档的内容断言只锁规格给定的锚点（命令名、分区、夹具文件名、依赖登记字样），措辞留给开发。
- **受管项目侧**：扩展技能由使用项目自行创建，ATB 不写 `skills/`、不改 AGENTS.md；本单不验证受管项目的操作过程，只验证 ATB 仓库与分发产物。

## 实施记录（2026-12-12，开发轮）

> 现场说明：本单工作区此前停放着一个 12-11 的陈旧混合现场（含未解决合并冲突），与本单无关的内容经逐文件核实均已被 dev 上其他条目的收口覆盖（抽样 11 项全部在 dev），现场整体保留在停放书签 `atb/parked/REQ-20261211-011`；开发在工作区重置到 dev 尖端后进行，分析产出的条目文档与三个用例文件从对应提交恢复。

### 落地内容

- 新增四个扩展技能文档：`skills/atb-req-ext/SKILL.md`（验证范围、`npm test` / `npm run test:coverage` / `node --test` 命令口径）、`skills/atb-refine-ext/SKILL.md`（入口）、`skills/atb-refine-ext/test-writing.md`（原 atb-test-writing.md 的 ATB 专属内容整体迁入：分区命名、夹具用法、依赖登记、lint 规则对应、设计铁律专属部分、用例骨架）、`skills/atb-dev-ext/SKILL.md`（薄入口，只指引不复制）。
- 删除 `skills/atb-req/atb-test-writing.md`（内容已迁出）；摘除三处通用文档对它的引用（atb-req/SKILL.md、references/test-comments.md、atb-refine/tech/node.md），node.md 与两份入口仍保有其他站内链接。
- `package.json` 的 `files` 在 `"skills"` 后追加 `!skills/atb-req-ext`、`!skills/atb-refine-ext`、`!skills/atb-dev-ext` 三个否定模式——litenvi 的模拟 npm 与真实 npm 都按后匹配覆盖先匹配的口径排除，通用技能目录照常进包。
- `skills/` 下含 `lite-board.mjs` 锚点的 .md 现在只有 `atb-refine-ext/test-writing.md`（唯一真源），已核。

### 用例文件的开发轮调整（均在「用例之外」的装配/路径层，断言未放宽）

- `test-spec-skill`：SC-03 的读取路径从 `skills/litenvi-refine/references/node.md` 对齐到 REQ-010 重组后的 `skills/atb-refine/tech/node.md`（用例写于 010 合并前）。
- `test-comments-skill`：`f_DOC` / `f_MAIN_SKILL` / `f_REFINE_SKILL` 三个常量与两处注释同样对齐到重组后路径。
- `skill-ext` 新用例文件：夹具 helper `f_buildFixture` 收集「真实 skills 子目录名」时过滤 `-ext` 目录——实现落地后真实 skills/ 里出现了 -ext 目录，原口径会把它们误当通用目录收进夹具并断言进包，与该用例「-ext 显式单独添加、断言不进包」的语义直接矛盾；过滤放在 helper（用例体之外），断言一字未动。
- 已知残余（如实记录）：`.zcode-plugin` / `.codex-plugin` / `.claude-plugin` 三份清单的 `skills` 字段按现行 schema 只支持单目录声明（`"./skills"`），无法表达子目录排除；npm 包已按否定模式排除 `-ext`，插件宿主按清单整目录复制时 `-ext` 会随插件缓存分发但不会被读取（扩展指引只查项目根 `skills/`，SPEC-06 口径）。如需彻底排除须清单 schema 支持数组或发布流程过滤，属上游能力，本单如实标注。

### 验证

- 本单三文件 14/14 全绿（含 11 条登记用例全部转绿）；关联回归 plugin-publish 12/12、build-skills-doc 检测 12/12 全绿；`npm run lint` 0 错 0 警。
