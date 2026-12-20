# BUG-20261217-006 发布打包门禁红灯：skills/references/stack-support.md 含完整单号与 ut-swift 引用

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261216-002（新增技术栈接入指南时，把逐项核对来源、跟踪条目与经验来源写成完整单号，转述教训时保留了 ut-swift 字样；同条目的守护用例还断言这些单号必须出现，与打包门禁直接冲突）
- 创建：2026-12-16T22:41:29.817Z

## 现象

问题现象：两个打包门禁用例失败，命中同一个文件——随 npm 包分发的技术栈接入指南 `skills/references/stack-support.md`。

- SC-PACK-01「打包 skills 文档全文无单号且扫描覆盖发布清单」（`scripts/tests/config/package.test.mjs`）：打包 skills 文档不应出现完整单号，命中 1 个文件 12 行，首条即第 9 行的 REQ-20261216-002（「本文随技术栈接入条目复核更新」一句）；其余 11 行分布在 i18n 教训引用（第 67 行）、TS / Swift 跟踪条目（第 101、133、137、191 行）、三条接入教训（第 153–155 行）、发布差异与整改清单引用（第 166、190 行）、经验来源清单（第 192 行）。
- SC-03「发布包不含 ut-swift 引用」（`scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`）：发布包文件 `skills/references/stack-support.md` 不应包含 ut-swift 引用，实际包含——第 155 行转述「技能引用未分发」教训时保留了 `ut-swift` 这个名字，而它正是那条教训要求不要再出现在分发内容里的个人技能名。

为什么这是问题：这份指南随 `package.json` 的 `files` 清单进入每个使用者的安装目录。完整单号是看板内部的条目编号，发布内容里不该出现（既有门禁 BUG-20261212-009 的明确约束）；`ut-swift` 是作者机器上的个人技能，不随插件分发（既有门禁 BUG-20261215-016 的明确约束）——指南第 155 行一边转述这条教训、一边又把那个名字带了回来。

复现证据：`agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z.log`（第 994、4021 行两条 not ok）与同目录 `fulltest-2026-12-16T20-13-03-977Z-disposition.md`。

## 复现步骤

1. 准备环境与数据：检出本仓库（dev 分支或本单工作区均可），`node_modules` 已按清单安装，无需其他配置。
2. 从真实入口执行：在仓库根跑全量测试 `npm test`，或只跑两个门禁文件——`node --test --test-name-pattern 'SC-PACK-01' scripts/tests/config/package.test.mjs` 与 `node --test --test-name-pattern 'SC-03' scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`。
3. 记录出现问题的位置及结果：两例均 not ok（ERR_ASSERTION）。SC-PACK-01 报「打包 skills 文档不应出现完整单号，命中 1 个文件」，逐行列出 stack-support.md 的 12 处命中；SC-03 报「发布包文件 skills/references/stack-support.md 不应包含 ut-swift 引用」（true !== false）。两个用例都以模拟 npm pack 的真实打包产物为扫描面，清单与内容均为实际交付原文。
4. 用例级复现（开发与评审用）：本单新增的红灯用例直接断言上述期望：

   ```bash
   node --test scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs
   ```

   修复前 2 例红（断言红灯，见 test-cases.md），修复后应全部转绿。

## 期望行为

修复方向一句话：指南是面向所有使用者的分发文档，来源、跟踪与经验引用一律改成不带单号的说法，教训转述不带 ut-swift 名字；同时不是删内容了事——维护规则、三条教训的教训内容、跟踪指向都必须保留，守住这份指南的接入知识。

- EXPECT-01 指南全文不含完整条目单号，接入知识保留（详见下文同名小节；验收：SC-01 转绿、门禁 SC-PACK-01 转绿）。
- EXPECT-02 指南全文不含未随插件分发的 ut-swift 字样，教训内容保留（详见下文同名小节；验收：SC-02 转绿、门禁 SC-03 转绿）。

### EXPECT-01 指南全文不含完整条目单号，接入知识保留

**问题对应**：现象节列出的 12 行完整单号命中。

**修复后的行为**：正文中全部完整单号改为不带单号的说法——逐项核对来源写「随技术栈接入条目复核」，跟踪指向写「由后续条目跟踪」，经验教训不再以单号标注（来源单号保留在仓库侧条目文档，那里不入发布包）；「每接入一门语言，须同步更新第二、四、五节与整改清单」的维护规则与「发现文档与源码不一致时按源码现状写」的核对要求保留。

**验收条件**：红灯用例 SC-01 由红转绿；既有打包门禁 SC-PACK-01 由红转绿（`node --test --test-name-pattern 'SC-PACK-01' scripts/tests/config/package.test.mjs`）。

### EXPECT-02 指南全文不含 ut-swift 字样，教训内容保留

**问题对应**：现象节指出的第 155 行 ut-swift 引用。

**修复后的行为**：转述「技能引用未分发」教训时删去 ut-swift 名字，改用「未随插件分发的个人技能」等不带名字的说法；教训的实质内容——技能与文档只引用随插件分发的内容、软引用要写清失效时的行为——必须保留。

**验收条件**：红灯用例 SC-02 由红转绿；既有打包门禁 SC-03 由红转绿（`node --test --test-name-pattern 'SC-03' scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`）。

## 界面展示

不涉及界面改动。本单修的是随插件分发的技术栈接入指南文档措辞（`skills/references/stack-support.md`）与对应守护用例，不新增任何看板控件、文案与样式，无需演示文件。

## 规格

以下清单与 test-cases.md 逐项对应（分组标题逐字一致）；每项的详细边界见「期望行为」节同名小节。

- EXPECT-01 指南全文不含完整条目单号，接入知识保留：【对象】随 npm 包分发的 skills/references/stack-support.md 全文。【操作】把正文中全部完整单号（REQ-20261216-002、REQ-20261216-009、REQ-20261216-012、BUG-20261215-015、BUG-20261215-016、BUG-20261215-017、BUG-20260912-001）改为不带单号的说法——来源与跟踪指向用「随技术栈接入条目复核」「由后续条目跟踪」等表述，经验教训不再以单号标注。【预期结果】全文逐行检索不含完整条目单号（REQ-/BUG- + 8 位日期 + 3 位序号，与打包门禁同一口径）；「每接入一门语言须同步更新」的维护规则表述保留。【边界】不锁行号，以全文检索为准；测试文件、根 AGENTS.md 等不入包文档与 agent-team-board/data/ 条目文档不受此约束。
- EXPECT-02 指南全文不含未随插件分发的 ut-swift 技能字样，教训内容保留：【对象】随 npm 包分发的 skills/references/stack-support.md 全文。【操作】转述「技能引用未分发」教训时删去 ut-swift 名字，改用「未随插件分发的个人技能」等不带名字的说法。【预期结果】全文大小写不敏感检索不含 ut-swift；「技能与文档只引用随插件分发的内容」的教训句保留。【边界】教训的事实内容（先用真实工具链核对命令语义、清单解析别用宽正则、只引用随插件分发内容）必须保留；改写后的具体措辞由开发定。

护栏说明（不进清单、不登记用例）：指南其余内容（三层接入模型、第③层接入清单、覆盖率现状与接入步骤、TS/Java/Swift 差距、Swift 场景表、流程约束、发布差异表）必须保持不变——由既有守护 `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` 承担；其中 SC-06/SC-07/SC-08 原本断言指南必须出现完整单号，与打包门禁冲突，已随本单分析轮修订为断言教训与跟踪指向的内容本身（修订明细见 test-cases.md 用例影响表），护栏用例按分析流程不登记进条目用例。

## 验收条件

- [ ] 本单两条红灯用例由红转绿：`node --test scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs`（EXPECT-01/02）。
- [ ] 两道既有打包门禁由红转绿：`node --test --test-name-pattern 'SC-PACK-01' scripts/tests/config/package.test.mjs`；`node --test --test-name-pattern 'SC-03' scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`。
- [ ] 受影响守护用例修订后保持绿：`stack-support-doc-req-20261216-002.test.mjs` 的 SC-06/SC-07/SC-08（SC-10 在本单工作区的红灯是根文档 AGENTS.md 未随收口合入工作区的既有现象，与本单无关，见 test-cases.md 用例影响表）。
- [ ] lint 0 错误 0 警告；不为转绿修改 lint 规则、配置或忽略项。
- [ ] 指南其余内容原样保留：除上述措辞改写外，三层模型、接入清单、覆盖率、差距、场景表、流程约束与发布差异表不改（既有守护用例保持绿）。

## 关联

- 引入来源：REQ-20261216-002（新增技术栈接入指南及其守护用例；冲突成因与取舍见 design.md）。
- BUG-20261212-009：打包 skills 文档无单号门禁（SC-PACK-01，本单检测者之一）。
- BUG-20261215-016：ut-swift 引用门禁（SC-03，本单检测者之一；第 155 行正是转述它的教训时把名字带了回来）。
- REQ-20261216-009 / REQ-20261216-012：指南原文跟踪的 TypeScript 执行链路与 Swift 全链路条目——单号从指南正文移到仓库侧条目文档，跟踪关系本身不变。
- 受影响既有用例反查、场景登记与登记用例清单见 [test-cases.md](./test-cases.md)。
