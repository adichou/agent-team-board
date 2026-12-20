# 测试用例 — REQ-20261215-005 代码检视报告摘要里面增加产品文档变更统计和详情

> TDD 流程：本文件登记的用例是本单新行为（产品文档归入「产品文档变更」分类：摘要统计 + 详情
> 弹层 + 落盘报告小节）的红灯用例，当前未实现、断言红灯是预期；开发按 README 规格实现后跑绿。
> 护栏行为（既有分类归属不变、看板数据排除等不回归的口径）并入对应规格的用例断言，不单独
> 登记护栏用例。

## 用例统计

- 总用例数：4（全部为真实行为用例——走真实看板「代码检视」生成管线与内存 Git 关联提交的黑盒用例；无占位、无未实现桩）。
- 当前结果：4 例通过（开发按 README 规格实现后跑绿；分析登记时为红灯，红灯是本单未实现行为的开发输入，失败点均为「产品文档清单为空 / 摘要区没有产品文档变更行」这一特性缺口）。

| 规格维度 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 产品文档范围与统计（摘要行 + 汇总清单） | SC-01、SC-02、SC-03 | 3 | `scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs` / `testProductDocsClassifiedAsProductDocs`、`testProductDocModifyAndDelete`、`testProductDocBoundaries` |
| SPEC-02 详情展示与落盘报告（弹层逐笔 + md 小节 + 概览计数） | SC-01、SC-02 | 2 | 同文件 / `testProductDocsClassifiedAsProductDocs`、`testProductDocModifyAndDelete` |
| SPEC-03 分类边界与既有归属不变 | SC-03 | 1 | 同文件 / `testProductDocBoundaries` |
| SPEC-04 空态与旧报告 | SC-04 | 1 | 同文件 / `testProductDocsEmptyRowShowsNoChange` |

- 用例影响与变更说明：本轮登记用例全部为新增（本单新行为）。开发复核发现两处既有用例受第五分类影响——它们断言的是**新报告摘要行总数**，与夹具是否含产品文档路径无关（分析阶段按内容触达口径核查时漏了这一形态）：`per-commit-req-20261201-002` SC-PER-COMMIT-01 的摘要行 `toHaveCount(4)`（「检视应提供四个分类」）、`item-report` SC-ITEM-REPORT-01 的行数断言 4，都需要修订为 5（沿 REQ-20261201-002 增加第四分类时同步修订 item-report 行数断言的同一先例）。**因已确认用例保护检查不允许开发直接改动认领时已有的用例，本单已按规程交回 AI 分析修订这两处断言**；分析（交回重析轮）已核对工作区修订稿并确认无误——4 → 5，两例标题与其余断言不动（SC-PER-COMMIT-01 的断言说明文字「四个分类→五个分类」随行数同步，属行数断言自身）。核对后验证：修订的两处既有用例与本单 4 例登记用例在工作区实跑通过（命令 `node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs scripts/tests/ui/requirements/item-report.test.mjs scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs`，8 例全绿），`npm run lint` 0 错误 0 警告；本轮无新增登记用例。核查范围（按被改动入口反查全部生成与展示链路上的既有用例）：`scripts/tests/ui/requirements/` 下全部检视报告用例（per-commit-req-20261201-002、config-classify-req-20261213-005、report-summary-ok-marks-req-20261211-008、report-summary-case-count-bug-20261203-009、report-summary-copy-bug-20261202-033、commit-filter-direction-bug-20261202-032、dev-changes-tips-bug-20261202-005、dev-changes-copy-icon-bug-20261203-002、tests-row-timeline-bug-20261201-005、test-change-details-req-20261125-002 等）——逐一核查其夹具提交内容，均不含仓库根第一层 `.md` 与 `skills/` 下的 `.md` 文件；除上述两处行数断言外，新分类不改变其余用例的输入与断言（修订稿就位后 `scripts/tests/ui/requirements/` 全族 503 例实跑全绿）。两处相邻确认：card-commit-hash-bug-20261129-010 提交过子目录文档 `docs/notes.md`，不在产品文档范围（非根第一层、非 skills/），本单把它维持在不进检视分类的现状，且该单断言的是卡片提交号展示、不依赖检视分类归属；`scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs` 写过根目录 `README.md`，但其提交主题不含单号、不触发生成检视报告，断言与分类无关。
- 本轮执行命令：`node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`（限定本单文件；开发验证另跑 `npm run lint` 与本单关联用例）。

## 场景登记

- SCEN-01 根目录文档与 SKILL 文档随关联提交新增 / 修改 / 删除：统计与详情各面可见（对应：SPEC-01、SPEC-02 SC-01、SC-02）。
- SCEN-02 同一笔提交混合产品文档与其它类别文件：各既有分类归属与计数不变（对应：SPEC-03 SC-03）。
- SCEN-03 本单没有任何产品文档变更：空态「无变更」、弹层空态，不用 OK 冒充（对应：SPEC-04 SC-04）。
- SCEN-04 旧格式报告（无逐笔检视数据）不显示本行（处置：UC-01）。
- SCEN-05 看板数据目录排除与未提交改动排除维持现状（处置：UC-02）。
- SCEN-06 大写后缀（如 `README.MD`）按大小写不敏感口径同样纳入（对应：SPEC-01 范围口径；单独形态未设用例，见 UC-03）。

## 具体用例

### SPEC-01 产品文档范围与统计

规格原文：产品文档范围与统计：关联提交触达的文件中，仓库根目录第一层的 `.md` 文件与 `skills/` 目录下任意层级的 `.md` 文件（后缀大小写不敏感，与需求说明文档分类的 `.md` 判定同口径），新增、修改或删除都归入新分类「产品文档变更」——摘要行：摘要区在「需求说明文档变更」行之后新增「产品文档变更」行，计数为「新增 N · 修改 M · 删除 K」（逐笔口径：每笔提交里的每个文件各算一次，与配置 / 需求说明文档行的同源口径一致）；汇总清单：界面数据载荷（dev-changes-json 围栏）新增 `productDocs` 清单，条目带文件路径与净状态（新增 / 修改 / 删除），供页面与后续核对使用。

#### 正常流程

##### SC-01 根目录文档与 SKILL 文档新增进产品文档变更

- 对应规格：SPEC-01（新增形态）、SPEC-02（同例覆盖逐笔与落盘）。
- 前置数据：内存仓库种子 package.json；一笔含单号提交新增 `README.md`、`GUIDE_en.md`、`skills/atb-req/SKILL.md`、`skills/references/plain-language.md`（多行真实文档形状，非单行短语）。
- 真实入口操作：条目详情基本信息点「代码检视」生成报告，读界面数据载荷（dev-changes-json 围栏）、落盘 `dev-changes.md`「产品文档变更」小节、摘要区「产品文档变更」行与「详情」弹层。
- 明确预期：四条路径进入汇总 `productDocs` 清单（状态「新增文件」）与逐笔清单 `timeline[].productDocs`（该笔状态「新增文件」、`lines.added` 含该笔新增行）；落盘小节列出四条路径与新增内容；摘要行计数「新增 4 · 修改 0 · 删除 0」；详情弹层可见四条路径；概览「开发变更文件」计数为 4（产品文档迁移分类后总数不变）。
- 独立观测：载荷与落盘报告是独立于页面渲染的持久化事实；输入事实另以 `git.i_isCommitted` 核对提交树。
- 实际文件/方法：`scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs` / `testProductDocsClassifiedAsProductDocs`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs",
  "method": "testProductDocsClassifiedAsProductDocs"
}
```

#### 异常流程

##### SC-02 根目录文档修改与 SKILL 文档删除同进产品文档变更

- 对应规格：SPEC-01（修改与删除形态）、SPEC-02（逐笔差异与落盘小节）。
- 前置数据：仓库种子（基线提交）已有 `README.md`、`CHANGELOG.md` 与 `skills/atb-req/closeout.md`；一笔含单号提交修改 README.md（替换一行并新增一行）、删除 closeout.md（未触达 CHANGELOG.md）。
- 真实入口操作：同 SC-01 从基本信息「代码检视」生成报告。
- 明确预期：README.md 净状态「修改文件」且逐笔差异同时含被替换旧值与新增行；closeout.md 净状态「删除文件」且差异为被删内容、无新增行；落盘小节列出两个文件与被删内容；摘要行计数「新增 0 · 修改 1 · 删除 1」；未触达的 CHANGELOG.md 不进清单。
- 独立观测：载荷（汇总 + 逐笔）与落盘小节三面核对；输入事实以提交树核对（修改后文件在树、被删文件不在）。
- 实际文件/方法：同文件 / `testProductDocModifyAndDelete`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs",
  "method": "testProductDocModifyAndDelete"
}
```

### SPEC-02 详情展示与落盘报告

规格原文：详情展示与落盘报告：「产品文档变更」行带「详情」入口，弹层与其它分类同构——左栏按提交时间从旧到新组织（提交短号 + 主题 → 目录 → 文件，文件行显示完整路径与状态标记），右栏显示所选文件该笔相对父版本的行级差异（+ 绿 / − 红，超长给省略提示），弹层标题行带单项复制图标（复制标题带【产品文档变更】前缀）；逐笔数据进载荷 `timeline[].productDocs`；落盘 `dev-changes.md` 在「需求说明文档变更」小节后新增「## 产品文档变更」小节，逐笔列出提交短号、主题、文件路径（状态）与实际差异行；概览「开发变更文件」计数把产品文档计入——这些文件原落「其它代码变更」仅计数，迁移到新分类后总数不变。

本规格的逐笔、落盘与概览计数断言随 SC-01（新增形态主链）核验，引用同一用例：

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs",
  "method": "testProductDocsClassifiedAsProductDocs"
}
```

豁免专用用例：本规格的全部行为（逐笔弹层、落盘「产品文档变更」小节、载荷 `timeline[].productDocs`、概览「开发变更文件」计数迁移）已由 SPEC-01 的 SC-01 / SC-02 在同一次「代码检视」生成链路内逐项断言（两条用例的对应规格均标注 SPEC-02，统计表按主分组计一次）；单独再设用例只会重复同一条生成管线，故不设专用说明块。

### SPEC-03 分类边界与既有归属不变

规格原文：分类边界与既有归属不变：条目目录内的 markdown（条目 `README.md`、`design.md` 等）维持「需求说明文档变更」归属；条目用例文档（test-cases.md）不单列（现状口径）；`hooks/` 目录下的文件（含 .md）维持「配置变更」归属；配置类扩展名（`.json` / `.yaml` / `.yml` / `.toml`，REQ-20261213-005）照旧优先归「配置变更」——产品文档分类只对 `.md` 生效，与配置分类无重叠，实现上排在既有配置分支之后；`skills/` 目录之外的子目录 `.md`（如 `guides/notes.md`）不进产品文档分类，维持现状（不进任何检视分类，仅计入概览总数）；`skills/` 下非 `.md` 文件照旧按现有分类走；看板数据目录（`agent-team-board/` 下非条目说明文档）不进检视范围（现状排除）；未进入关联提交范围的文件（含未提交的工作区改动）不进报告（现状）。

##### SC-03 分类边界：既有归属不变且子目录文档不进产品文档

- 对应规格：SPEC-03；并交叉验证 SPEC-01（产品文档在混合提交中同样归入）。
- 前置数据：一笔含单号提交同时新增根目录 `AGENTS.md` 与 `skills/atb-dev/SKILL.md`（产品文档）、`guides/notes.md`（skills 之外的子目录文档）、`hooks/extra.md`（hooks 目录文件），并修改条目 `README.md`。
- 真实入口操作：同前从基本信息「代码检视」生成报告，读载荷与摘要行。
- 明确预期：产品文档清单只含 `AGENTS.md` 与 `skills/atb-dev/SKILL.md`（状态「新增文件」）；`guides/notes.md` 不进产品文档分类也不进需求说明文档分类；`hooks/extra.md` 维持「配置变更」归属；条目 README 维持「需求说明文档变更」归属（状态「修改文件」）；摘要行「产品文档变更」计数「新增 2 · 修改 0 · 删除 0」，「需求说明文档变更」行维持「修改 1」、「配置变更」行维持「新增 1」。
- 独立观测：payload 的 productDocs / docs / config 与三行摘要文字相互独立，不靠单一返回字段自证。
- 实际文件/方法：同文件 / `testProductDocBoundaries`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs",
  "method": "testProductDocBoundaries"
}
```

### SPEC-04 空态与旧报告

规格原文：空态与旧报告：本单没有产品文档变更时，「产品文档变更」行计数段显示「无变更」——对齐「需求说明文档变更」行口径（REQ-20261211-008 SPEC-06 明确该行不参与 OK 免检判定，本行同为文档类，保持一致），不显示 OK；点「详情」弹层左栏显示「本分类无变更」；旧格式报告（无逐笔检视数据）不显示本行，与需求说明文档变更行现状一致；某笔提交文件清单读取失败时仍如实标明该笔、其余提交继续检视（现状，本单不改）。

##### SC-04 无产品文档提交时摘要行显示无变更

- 对应规格：SPEC-04（空态与弹层空态；旧报告与读取失败为现状口径，不设用例）。
- 前置数据：唯一关联提交只新增一个项目配置文件 `config/app-settings.json`，不触碰任何产品文档。
- 真实入口操作：同前从基本信息「代码检视」生成报告，读摘要区「产品文档变更」行并点开「详情」。
- 明确预期：摘要区有「产品文档变更」行且计数段为「无变更」（不显示 OK）；详情弹层左栏显示「本分类无变更」。
- 独立观测：行文字与弹层文字独立读取；输入事实以提交树核对（配置文件在树）。
- 实际文件/方法：同文件 / `testProductDocsEmptyRowShowsNoChange`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs",
  "method": "testProductDocsEmptyRowShowsNoChange"
}
```

## 未覆盖范围

- UC-01 旧格式报告（无 dev-changes-json 逐笔数据的报告）不显示「产品文档变更」行：护栏口径——现状即如此（旧报告连需求说明文档变更行也不显示），实现后行为不变，README SPEC-04 已以规格表述该边界。（结论：不处理——护栏口径，现状行为不变且规格已表述，不另立用例）
- UC-02 看板数据目录排除与未提交改动排除：检视范围边界为现状行为，本单不改变（产品文档分支排在既有排除之后），SC-03 的条目 README 归属断言已部分覆盖该边界。（结论：不处理——现状行为不变，已有 SC-03 部分覆盖，不另立用例）
- UC-03 大写后缀形态（如 `README.MD`）：规格明确后缀大小写不敏感（与需求说明文档分类的 `.md` 判定同口径）。（结论：不处理——本仓库实际文档后缀均为小写，口径与既有 .md 判定一致，随实现评审核对，不设独立用例）
- 覆盖率块与用例统计：本单不改变用例登记、覆盖率生成与执行情况状态行（REQ-20261211-008 等既有行为），关联用例由其所属条目承担。
