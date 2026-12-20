# 测试用例 — REQ-20261216-019 代码检视报告里面，摘要体现代码增加多少行，修改多少行，删除多少行

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本条目为检视报告摘要的新增展示行为，红灯 = 断言尚不存在的「变更行数」汇总段 / 概览行 / 空态文案。

## 用例统计

- **总数**：登记用例 5 例（全部为本单新行为的红灯用例，集中在 1 个文件）；无额外护栏用例——旧报告兼容（SPEC-04）以「兼容态 + 重新生成」两阶段断言设专例（SC-05），现状天然不显示汇总段的部分为绿灯基线，重新生成后的新预期为红灯。
- **登记用例分布**（文件均为 `scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs`，下称「本单用例文件」）：

| 规格 | 用例（SC 编号 · 方法） | 数量 | 当前结果 |
| --- | --- | --- | --- |
| SPEC-01 摘要新增变更行数汇总段 | SC-01 `testLineStatsShownAfterGenerate` | 1 | 绿（实现后） |
| SPEC-02 行数统计口径（配对与聚合） | SC-02 `testLineStatsAggregatesPairingAcrossFiles` | 1 | 绿（实现后） |
| SPEC-03 落盘报告概览同步呈现 | SC-03 `testLineStatsWrittenToReportOverview` | 1 | 绿（实现后） |
| SPEC-04 旧报告兼容 | SC-05 `testLegacyReportHidesLineStatsUntilRegenerate` | 1 | 绿（实现后；开发阶段红灯在重新生成后的新预期） |
| SPEC-05 空态（无可统计变更） | SC-04 `testLineStatsEmptyShowsNoChange` | 1 | 绿（实现后） |

- **2026-12-17 口径修订（BUG-20261217-002 分析轮）**：用户把「变更行数」的统计范围收窄为源代码（依赖清单、配置文件、测试代码、需求说明文档、产品文档行数不再计入），本单 SC-02 的夹具（源码改写 + 新增测试文件）正好跨在该口径上——断言由「新增 2 行 · 修改 1 行 · 删除 1 行」修订为「新增 0 行 · 修改 1 行 · 删除 1 行」，方法名与夹具不变，上方 SPEC-02 规格原文的「与开发变更文件同一清单」统计范围定义自该修订起以 BUG-20261217-002 README 的预期行为为准（其余四例夹具只涉源码 / 留痕文件，断言不变）。同轮并修 SC-05 一处既有等待缺陷：兼容态面板异步装载未等就绪就读正文，偶发读到「正在加载关键代码变更…」占位（原始版本两次运行一红一绿实测复现）——补「不包含『正在加载』」就绪等待后再断言，断言口径不变。修订后实测：SC-02 按新断言红灯（实际「新增 2 行」，属 BUG-20261217-002 未实现行为的有效红灯，随其修复转绿），SC-01 / SC-03 / SC-04 / SC-05 仍绿；文件 ESLint 0 错 0 警；影响反查与修订理由的完整留档见 BUG-20261217-002 条目 test-cases.md「既有用例影响与修订留档」。

- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `ui/` 分区——经 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`，内部以 `atb serve` 启动并经真实浏览器进入首页）装配；helper 链为 `i_openReqBoard → i_boardData / i_item / i_itemDirectory`（装配）与 `i_lane / i_openItem`（`scripts/tests/lib/req-selectors.mjs`，页面操作）；夹具无登记用例，覆盖率生成按既有规则拒绝，不涉及 Node 测试命令边界替身，不 Mock 自研业务、不预置报告内容。
- **用例影响（既有用例核查清单）**：本单规格只在「关键代码变更」块内新增一个独立段落（分类清单 `.report-list` 之外、不带「详情」、不进 `.report-row`），不改变既有分类行的文字与数量。按被改动渲染入口（`f_loadDevChangesPane` / `f_renderReportBlocks`）反查全部断言摘要区的既有测试文件，逐个核查：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261031-001 SC-ITEM-REPORT-01 一键生成测试报告 | `item-report.test.mjs` `testItemReportGeneration`（第 167 行断言 `.report-row` 恰 5 行） | SPEC-01：块内新增汇总段 | 汇总段不在 `.report-list` 内、非 `.report-row`，行数断言不受影响；该用例其余断言针对分类行与覆盖率块，均不变 | 保留（核查无影响：规格明确汇总段不进分类清单） | 实现后随本单关联用例一并复跑 |
| REQ-20261215-005 产品文档变更第五分类 | `product-docs-req-20261215-005.test.mjs` `testProductDocsShownInReport`（第 59 行 `allInnerTexts` 取 `.report-row`） | SPEC-01：块内新增汇总段 | 同上——汇总段非 `.report-row`，行清单不变 | 保留（核查无影响，同上） | 同上 |
| BUG-20261124-001 SC-04 历史条目缺基线 | `test-changes-bug-20261124-001.test.mjs` `testMissingBaselineNotice`（第 124 行取变更块整块 `innerText` 做 `doesNotMatch`） | SPEC-01：块内新增汇总段 | 负向断言只排除「无法准确区分 / AI 开发后变更」措辞，汇总段文字不含这些词 | 保留（核查无影响：负向口径与本单文案无交集） | 同上 |
| REQ-20261124-004 摘要区装载 | `retire-batch-settings-req-20261124-004.test.mjs`（第 261 行断言 `.report-row` 计数） | SPEC-01：块内新增汇总段 | 同上——`.report-row` 计数不变 | 保留（核查无影响） | 同上 |
| REQ-20261211-008 逐项 OK / BUG-20261203-009 / BUG-20261202-033 等行文字断言 | `report-summary-ok-marks-req-20261211-008.test.mjs` 等 | SPEC-01：块内新增汇总段 | 各用例按分类文字过滤单行并做整行正则匹配，汇总段不命中任何分类过滤词 | 保留（核查无影响） | 同上 |
| BUG-20261205-003 摘要区滚动保位 | `drawer-summary-scroll-bug-20261205-003.test.mjs` | SPEC-01：块内新增段落改变内容高度 | 保位逻辑按装载后实际高度动态补恢复，不依赖固定高度 | 保留（核查无影响） | 同上 |

- **未覆盖范围**（如实注明，不虚构）：
  - 单文件行数护栏截断（>2000 行，`addedOmitted / removedOmitted` 不参与配对、按增删计入）暂无专用用例——病态体量场景，落盘报告本身对超限文件已是截断口径，豁免专用用例，实现按 design.md 口径评审。
  - 「先增后删」不配对形态与同块多段混合配对不单设用例——相邻「先删后增」配对已由 SC-02 锁住，其余形态按 README SPEC-02 规则推导，豁免专用用例。
  - 检视报告块（非基本信息摘要区）的显示与摘要区共用同一渲染函数（既有架构事实），不为同管线重复设例，由摘要区用例覆盖。
- **本轮执行记录**：
  - `node --test scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs` → 5 用例全部红灯（未实现行为导致的有效断言红灯：汇总段 / 概览行 / 空态文案不存在；SC-05 兼容态断言先绿、重新生成后的新预期红；各用例基线断言——分类行既有口径——先绿后红在新预期上）。
  - `npx eslint scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs` → 0 错误 0 警告。
  - 实现后同命令复跑 → 5 用例全部通过（SC-01～SC-05，退出码 0）。
  - `npm run lint`（eslint . --max-warnings 0）→ 通过，0 错误 0 警告。
  - i18n 相关测试（BUG-20260912-001，文案同步两语言）：`node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs scripts/tests/ui/site/site-i18n.test.mjs scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs` → 10 用例全部通过。
  - 既有用例核查清单复跑（上表 6 个文件）：`node --test scripts/tests/ui/requirements/{item-report,product-docs-req-20261215-005,test-changes-bug-20261124-001,retire-batch-settings-req-20261124-004,report-summary-ok-marks-req-20261211-008,drawer-summary-scroll-bug-20261205-003}.test.mjs` → 35 用例全部通过（汇总段不进 `.report-list`，`.report-row` 断言不受影响，与核查结论一致）。

## 具体用例

### SPEC-01 摘要新增变更行数汇总段

规格原文：摘要新增变更行数汇总段：生成检视报告后，「关键代码变更」块内、分类摘要行清单上方显示一行汇总段，文字为「变更行数：新增 X 行 · 修改 Y 行 · 删除 Z 行」。三个数字按 SPEC-02 口径统计；三段恒显示，某一段为 0 时如实显示 0（如「变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」）。基本信息摘要区与检视报告块共用同一渲染管线，两处一致显示。

#### 正常流程

##### SC-01 摘要显示变更行数汇总段（单文件改实现）

- 对应预期：SPEC-01（夹具兼及 SPEC-02 的最小配对：删 1 增 1 计修改 1）。
- 前置：`scripts/tool.mjs` 随播种基线提交；唯一关联提交把其中 1 行改成另一行（无导出面变化、不属其他分类——现状摘要对该文件完全不可见）。
- 真实入口操作：打开条目详情基本信息，点「代码检视」按钮，等生成结束后读变更块正文与配置行。
- 明确预期：块内出现「变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」；配置行等分类摘要行维持既有口径（无记录显示 OK），汇总段不挤掉分类行。
- 实际文件/方法：`scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs` 的 `testLineStatsShownAfterGenerate`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs", "method": "testLineStatsShownAfterGenerate"}
```

### SPEC-02 行数统计口径（与既有报告可对账）

规格原文：行数统计口径（与既有报告可对账）：统计范围为落盘概览「开发变更文件」的同一清单——配置与依赖清单文件（package.json / package-lock.json / eslint.config.mjs 等配置类）、测试用例文件、公开接口文件、需求说明文档、产品文档、以及未进前述分类的其它代码文件；看板数据目录与纯报告留痕提交不计入（与现状同口径）。每个文件按「本单首次触达的父版本 → 最后一次触达」的净差异统计（与既有逐文件行级差异同一基线，本单内反复修改的中间态不重复累计）。三个数的计算规则：对每文件净差异的每个差异块，把「连续若干条删除行紧跟连续若干条新增行」的替换段按位置配对，配对数计入「修改」；配对后剩余的新增行计入「新增」、剩余的删除行计入「删除」。单文件行数护栏截断后省略的行不参与配对，按新增 / 删除分别如实计入。全部文件累加得到 X / Y / Z，且与落盘报告概览行的数字一致（SPEC-03）。

#### 正常流程

##### SC-02 三数按配对口径跨文件聚合

- 对应预期：SPEC-02（删 2 增 1 的配对 + 跨文件聚合；BUG-20261217-002 收窄后测试文件行数不计入）。
- 前置：`scripts/tool.mjs` 随播种基线提交（4 行）；第一笔关联提交把第 2～3 行替换为 1 行（删 2 增 1 相邻），第二笔关联提交新增 `scripts/tests/reg.test.mjs`（2 行）。
- 真实入口操作：点基本信息「代码检视」，读变更块正文与测试用例行。
- 明确预期：汇总段为「变更行数：新增 0 行 · 修改 1 行 · 删除 1 行」；测试行维持既有免检口径（一笔合入显示 OK）。
- 实际文件/方法：同上文件的 `testLineStatsAggregatesPairingAcrossFiles`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs", "method": "testLineStatsAggregatesPairingAcrossFiles"}
```

#### 异常流程

（截断省略行与「先增后删」形态按上文「未覆盖范围」豁免。）

### SPEC-03 落盘报告概览同步呈现

规格原文：落盘报告概览同步呈现：`dev-changes.md` 的「概览」节在「开发变更文件」行之后新增一行「- 变更行数：新增 X 行 · 修改 Y 行 · 删除 Z 行」，数字与摘要汇总段同源一致；报告是生成时快照，已落盘的旧报告不回写，重新生成后带最新统计。

#### 正常流程

##### SC-03 落盘报告概览写入变更行数

- 对应预期：SPEC-03（夹具同 SC-01，数字可对账：新增 0 · 修改 1 · 删除 0）。
- 前置：同 SC-01。
- 真实入口操作：点基本信息「代码检视」生成后，读条目目录 `dev-changes.md` 的「## 概览」节。
- 明确预期：概览节保留「- 开发变更文件：1 个」既有行，并出现「- 变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」。
- 实际文件/方法：同上文件的 `testLineStatsWrittenToReportOverview`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs", "method": "testLineStatsWrittenToReportOverview"}
```

### SPEC-04 旧报告兼容

规格原文：旧报告兼容：界面数据载荷里没有行数统计（旧报告）时，摘要不显示汇总段、不用 0 冒充，既有分类摘要行照常显示；点「代码检视」重新生成后按新口径显示。

#### 异常流程

##### SC-05 旧报告不显示汇总段，重新生成后显示

- 对应预期：SPEC-04（兼容态不显示 + 重新生成后显示，两阶段各一断言）。
- 前置：条目目录预置一份旧格式 `dev-changes.md`（含 `dev-changes-json` 围栏、无行数统计字段）；一笔关联提交把 `scripts/tool.mjs` 的 1 行改成另一行。
- 真实入口操作：打开条目详情读变更块（兼容态），再点基本信息「代码检视」重新生成后复读变更块。
- 明确预期：打开（未重新生成）时块内不出现「变更行数：」且分类行照常显示；重新生成后出现「变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」。
- 实际文件/方法：`scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs` 的 `testLegacyReportHidesLineStatsUntilRegenerate`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs", "method": "testLegacyReportHidesLineStatsUntilRegenerate"}
```

### SPEC-05 空态（无可统计变更）

规格原文：空态：可统计的变更行数为 0（没有任何可统计的开发变更文件，如关联提交全部是纯报告留痕）时，汇总段显示「变更行数：无变更」，不显示三个 0 段；分类摘要行维持既有空态口径（OK / 无变更）。

#### 异常流程

##### SC-04 无可统计变更时汇总段显示无变更

- 对应预期：SPEC-05（纯报告留痕提交整笔排除 → 无任何可统计变更）。
- 前置：唯一关联提交只触达条目目录内 `dev-changes.md`（纯报告留痕文件，整笔排除）。
- 真实入口操作：点基本信息「代码检视」，读变更块正文与配置行。
- 明确预期：块内出现「变更行数：无变更」，且不出现「变更行数：新增」等 0 段形态；配置行维持既有 OK 口径。
- 实际文件/方法：同上文件的 `testLineStatsEmptyShowsNoChange`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs", "method": "testLineStatsEmptyShowsNoChange"}
```
