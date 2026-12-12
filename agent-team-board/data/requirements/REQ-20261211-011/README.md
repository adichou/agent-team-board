# REQ-20261211-011 支持用户项目对 ATB 技能的扩展

- 状态：submitted（待人工接受）
- 创建：2026-12-11T09:50:22.613Z

## 描述

本条目只做技能定制：让用户项目可以在仓库里放自己的扩展技能，补充 ATB 通用技能没覆盖的项目知识，随项目进 Git，不影响 ATB 插件运行。

2026-12-11 范围调整：原说明里的「周期性提醒用户进行经验技能化」和「技能完成后接定制动作（例如分析完自动执行开发提示词）」两点已拆到 REQ-20261211-012，不在本条目范围。

## 背景

ATB 插件把 `skills/` 整目录随 npm 包分发给所有用 ATB 管理的项目，技能内容对所有项目一视同仁。但每个项目都有只对自己成立的约定与经验：验证范围怎么定、测试夹具怎么用、目录怎么分区、踩过什么坑。这些内容目前没有随项目进 Git 的安放位置。

用户已确认的方向：技能扩展仍以技能提示词为主，提示词应该可以随项目进入 Git 管理，但不影响 ATB 插件的运行。2026-12-11 讨论确定了扩展约定的全部要点（位置命名、加载方式、进 Git 不进包、进核对、与通用技能的关系、首个使用者）。

配套关系：REQ-20261211-010 负责通用技能重组，并把「只对 ATB 成立」的内容从通用技能清出，同时在每个通用技能开头预留一句扩展指引（检查项目根下是否存在对应的 `-ext` 技能，存在则读）；本条目提供扩展技能的机制与首个落地。`atb-test-writing.md` 里的通用内容由 010 抽走后，剩下的 ATB 专属内容由本单迁出插件。

## 痛点

- 只对一个项目成立的测试与流程知识，放进插件会分发给无关项目（受管项目会读到与己无关、甚至写着「不要混用」的 ATB 专属文档），不放进插件又只能在会话之间口口相传，丢失且无法评审。
- ATB 自己就是第一个有这类知识的项目：`atb-test-writing.md` 大半是 ATB 专属内容，却随插件与 npm 包分发给所有受管项目。
- 若扩展文档只存在仓库里、不进包，也不进发版核对，这些随 Git 管理的文档就会游离在质量核对之外。

## 规格

### 目标目录结构

扩展技能放在项目根的 `skills/` 下，每个通用技能对应一个，按需创建，不是必须齐全。没有对应扩展时通用技能照常执行。ATB 仓库内（本单完成后，在 REQ-20261211-010 的结构上新增）：

```text
skills/
├── atb-req/
├── atb-refine/
├── atb-dev/
├── references/
├── atb-req-ext/                   # 不进包，进核对，进 Git
│   └── SKILL.md                   # ATB 的流程约定：验证范围、覆盖率命令、单跑用例命令
├── atb-refine-ext/                # 不进包，进核对，进 Git
│   ├── SKILL.md
│   └── test-writing.md            # scripts/tests 分区、夹具用法、依赖登记、lint 规则对应
└── atb-dev-ext/                   # 不进包，进核对，进 Git
    └── SKILL.md                   # 薄入口：写或改测试时读 atb-refine-ext/test-writing.md
```

受管项目仓库内：通用技能不在项目里（位于插件安装位置），项目里只有自己的扩展技能，可为空。ATB 不修改受管项目的 AGENTS.md。

两边的 `skills/` 同名但含义不同：ATB 仓库里既有要发布的通用技能，又有不发布的扩展技能；受管项目里只有扩展技能。区分靠命名，带 `-ext` 后缀的不进包。

### SPEC-01 扩展技能的位置与命名

**正常流程**：扩展技能的位置与命名固定为项目根 `skills/<通用技能名>-ext/SKILL.md`，即 `atb-req-ext`、`atb-refine-ext`、`atb-dev-ext`，每个通用技能对应一个；扩展技能目录内的其他文档随该技能走。宿主的技能发现位置不含项目根的 `skills/`，所以扩展技能不靠自动触发，只靠通用技能按固定路径去读（这句指引由 REQ-20261211-010 写入通用技能，本条目定义命名与目录内组织），因此与具体宿主无关。ATB 仓库自己按此约定落地三个扩展技能（首个使用者，见 SPEC-04）。

**异常流程**：项目没有对应扩展技能时，通用技能照常执行，流程不受影响；扩展目录缺 `SKILL.md` 时不构成扩展技能（不进核对、也不应被通用技能读到）。

**验收要点**：仓库 `skills/` 下存在三个 `-ext` 目录及入口文档；目录名与通用技能名一一对应加 `-ext` 后缀。

### SPEC-02 进 Git、不进包

**正常流程**：`-ext` 目录作为普通文件随 ATB 仓库进 Git；npm 包（`npm pack` 产物，三份插件清单随之分发）不含任何 `-ext` 路径；通用技能与共享参考照常进包。打包排除的实现方式不限（files 逐目录枚举、否定模式或 npm 认可的其他方式均可；经实测，真实 npm 与 litenvi 模拟 npm 对 files 否定模式行为一致）。

**异常流程**：`-ext` 目录不存在时打包不受影响；排除规则不得误伤通用技能文档；迁出插件的 `atb-test-writing.md` 不得在包内留下指向它的断链。

**验收要点**：fixture 打包（真实发布清单 + 造出的 `-ext` 目录）产物无 `-ext` 路径且通用技能照常在包内；真实仓库打包产物无 `atb-test-writing`、无 `-ext`。

### SPEC-03 进发版核对

**正常流程**：发版「AI 技能核对」的检测清单包含 `-ext` 技能及其配套文档，与其他技能同口径（含 SKILL.md 的直接子目录 + 递归 .md，按字母序列出）。

**异常流程**：`skills/` 根下散落的 .md、没有 SKILL.md 的目录仍不算技能（既有排除行为保持）。

**现状确认**：现行检测规则（`scripts/lib/skills-check-store.mjs`）只排除点开头目录，凡含 SKILL.md 的直接子目录一律纳入，`-ext` 目录天然在列。本规格是对现状的确认，无新行为，不设专用用例（见 test-cases.md 豁免说明）；防回归由 REQ-20261201-007 的既有用例护栏。

### SPEC-04 首个使用者 ATB 的迁移

**正常流程**：机制落地时把 `atb-test-writing.md` 剩下的 ATB 专属内容迁成扩展文档——流程约定（验证范围、覆盖率命令 `npm run test:coverage`、单跑用例命令 `node --test scripts/tests/…`）进 `skills/atb-req-ext/SKILL.md`；测试约定（`scripts/tests/` 分区、`lite-board.mjs` 与 `mock-agent.mjs` 夹具用法、依赖登记约定、lint 规则对应）进 `skills/atb-refine-ext/test-writing.md`；`skills/atb-dev-ext/SKILL.md` 是薄入口（见 SPEC-05）。迁移后 `skills/` 下不再保留 `atb-test-writing.md`（旧位置 `skills/agent-team-board/` 清空），ATB 专属内容不丢失、由扩展文档承接。

**异常流程**：迁出后插件内不得残留该文件（包内与仓库 `skills/` 均无）；通用文档与入口文档不得再引用它——引用即断链。

**验收要点**：三个扩展文档存在且锚点齐全；`skills/` 递归无 `atb-test-writing` 路径；包内无 `atb-test-writing` 且无指向它的链接。

### SPEC-05 扩展与通用的关系

**正常流程**：扩展技能是通用技能的补充，不是替代。通用技能规定所有项目共同的做法；扩展技能只补充本项目特有的内容（项目约定、夹具用法、目录结构、积累的经验）。ATB 落地的体现：`skills/atb-dev-ext/SKILL.md` 是薄入口，只指引「写或改测试时读 atb-refine-ext/test-writing.md」，不复制夹具等具体约定内容。

**异常流程**：两者冲突时以通用技能为准，扩展不覆盖、放宽或取消通用技能的规则；扩展里出现与通用技能重复或矛盾的内容时，按通用技能执行（该裁决指引由 REQ-20261211-010 写入通用技能；本单的扩展文档自身不含放宽性条款）。

**验收要点**：薄入口含指向 `atb-refine-ext/test-writing.md` 的指引且不复制夹具细节；通用文档（主技能、分析技能及其 references、node.md、test-comments.md）不再引用 `atb-test-writing`。

## 验收标准

- [ ] 仓库 `skills/` 下存在 `atb-req-ext/SKILL.md`、`atb-refine-ext/SKILL.md`、`atb-refine-ext/test-writing.md`、`atb-dev-ext/SKILL.md`，且 `skills/` 递归清点无任何 `atb-test-writing` 路径。
- [ ] 用真实发布清单构造的 fixture（含 `-ext` 目录）经模拟 npm pack 后，包内无 `-ext` 路径、通用技能照常在包内。
- [ ] 真实仓库的模拟 npm pack 产物无 `atb-test-writing`、无 `-ext` 路径，且包内 .md 无指向 `atb-test-writing` 的断链。
- [ ] `atb-req-ext/SKILL.md` 含 `npm test`、`test:coverage`、`node --test` 流程约定锚点；`atb-refine-ext/test-writing.md` 含 `scripts/tests/` 分区、`lite-board.mjs`、`mock-agent.mjs`、依赖登记锚点；`atb-dev-ext/SKILL.md` 指向 `atb-refine-ext/test-writing.md` 且不复制夹具细节。
- [ ] 通用文档（主技能 SKILL.md、litenvi-refine SKILL.md 与 references、node.md、test-comments.md）不再引用 `atb-test-writing`。
- [ ] 发版「AI 技能核对」清单能列出 `-ext` 文档（现状已满足，验收复核即可）。
- [ ] 项目根不存在对应 `-ext` 时，通用技能流程不受影响（REQ-20261211-010 的指引落地后复核）。

## 不在范围

- 周期性提醒用户把经验整理成技能：由 REQ-20261211-012 负责。
- 阶段完成后的定制动作（例如分析完自动执行开发提示词）：由 REQ-20261211-012 负责。
- 通用技能自身的重组、改名和扩展指引的写入：由 REQ-20261211-010 负责。本条目依赖 010 在通用技能里写入扩展指引，落地顺序上排在 010 之后，或与 010 合并实施。
- ATB 不修改受管项目的 AGENTS.md，也不向受管项目写入或初始化任何 `skills/` 内容——扩展技能由使用项目自己创建。
- 技能改名、技能核对检测规则的调整（含 references/ 的检测扩面）：由 REQ-20261211-010 负责；本条目的 `-ext` 目录无需改动检测规则。
