# 测试用例 — BUG-20261202-033

## 用例统计

- **总数：4 条本单红灯用例**（真实页面 + 真实前后端，Playwright 驱动；环境边界用 litenvi 卷、内存 Git 与 Node 测试命令打桩），文件统一为 `scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs`。另有 **7 条受影响的既有用例**已修订（不计入总数，见下方影响表）；2026-12-03 追加修订既有用例 SC-ITEM-REPORT-01（同样不计入总数）。
- **2026-12-03 实测（停放工作区，`app.js` 为 dev 上 BUG-20261203-001 之前的版本）**：
  - `node --test scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs`：4 例全部 `ERR_ASSERTION` 红灯，每例只落在本单口径断言上（摘要区按钮数 1≠0；测试行仍带「（按文件）/用例总数/AI 开发后变更/无法准确区分」；弹层顶部仍有 ⚠ 口径说明）。
  - 四个既有用例文件合跑：23 例中 16 绿、7 红；7 个红灯恰好是下表 7 条被修订的用例，且都只落在本单口径断言上（行计数本身已匹配，失败在多出的口径段或摘要区按钮数 1≠0）。护栏用例全绿。
  - `npx eslint` 五个文件：0 错误 0 警告。
  修复后 4 + 7 例应全部转绿。
- **入口口径（为什么重写）**：上一轮用例等「代码检视」页签激活，但 BUG-20261202-005 已在 dev 取消该页签（生成后留在基本信息、摘要区就地重读），4 条登记用例全部超时在页签等待，不是有效红灯。本轮读取位置统一改成基本信息里的摘要区 `#reportSummary`，完成信号改为「基本信息按钮恢复可用 + 摘要区出现报告行」。上一轮 SC-01 断言的 `#reportSummary [data-summary-empty]`「尚未生成代码检视报告」空态在 dev 上并不存在（005 EXPECT-15：未生成时摘要区整块不显示），已改为如实断言「生成前摘要区不显示 → 从基本信息生成后摘要区有报告且无按钮」。
- 按预期行为分组：
  - **EXPECT-01 摘要区去重复按钮**：SC-01（1 例；覆盖生成前 / 生成后 / 已受理带旧报告三种状态）。
  - **EXPECT-02 测试行描述同模板**：SC-02（正常：基线可用）、SC-03（异常：历史条目缺基线）（2 例）。
  - **EXPECT-03 弹层顶部收敛**：SC-04（1 例，异常：历史条目缺基线）。
- 未覆盖范围（如实说明）：
  - EXPECT-01-2 的「生成中忙态」由受影响既有用例 retire SC-07 的预期 2 覆盖（闸门挂起覆盖率命令），本单 SC-01 不重复设例。
  - EXPECT-03-3「另有 N 个文件无法按用例区分」提示保留未单独设例（需构造解析失败夹具，与既有 case-dev-changes 服务端用例重叠，如需可补）。
  - i18n 键清理属开发轮事项，由 i18n 相关既有测试护栏。
  - 旧报告（无逐笔数据）在弹层与行上的表现本单不改，沿用既有用例。
- 测试入口归类：ui 入口（`i_openReqBoard` → 真实页面），本单文件经 `i_item` / `i_openItem` / `i_lane` 装配，首跳页面为看板详情抽屉「基本信息」。
- **用例影响（修订既有用例，7 条；修订依据 = README 预期行为）**。本轮共同处理：上一轮修订写在 005 合入之前，与 005 对同一批文件的后续修订叠成了未解决的合并冲突标记（文件无法加载）。本轮以 dev 最新版本为底重新叠加本单修订，005 的修订全部保留；方法名不变，原条目引用仍可解析。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令与结果 |
| --- | --- | --- | --- | --- | --- |
| SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（REQ-20261031-001 既有用例） | `scripts/tests/ui/requirements/item-report.test.mjs` / `testItemReportGeneration` | 不是本单行为变化；合并 dev 最新代码后，三处断言随已确认界面改动过期 | ① 配置弹层与测试弹层左栏 `[data-split-commit]` 计数 2 → 1：BUG-20261202-005 规定进入逐笔容器的提交都带文件，夹具里「doc: 分析轮补充」这笔在这两个分类下没有文件，不再列出；② 配置弹层 `.gitignore` / `eslint.config.mjs` 文件行文字：BUG-20261202-005 把文件行拆成「文件名 + 状态标记」「行数」两行显示，原来的「文件名 （+1 −0）」写法不再匹配，改为按文件行按钮断言「文件名 + 修改 + （+1 −0）」；③ 复制按钮定位 `.case-tips-head [data-split-copy]` 已是 BUG-20261203-002 的写法，核对后未动 | 只改上述定位、文字格式与提交计数，每处注明依据单号；复制内容、摘要行计数、落盘与留痕提交等实质断言不动、不删弱 | `node --test --test-name-pattern="SC-ITEM-REPORT-0" scripts/tests/ui/requirements/item-report.test.mjs`（dev 合并后 2 例全绿）；`npx eslint scripts/tests/ui/requirements/item-report.test.mjs --max-warnings 0`（0 错误 0 警告） |
| retire SC-07 已有报告时摘要区无重复按钮，从基本信息重新生成就地刷新 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testGenerateFromSummaryFillsInPlace` | EXPECT-01-1：摘要区不再提供生成按钮 | 005 版本从摘要区按钮发起并断言该按钮存在、两处按钮同步忙态；本单取消该入口 | 改为从基本信息按钮发起：摘要区有报告且标题照常、整份详情 `[data-summary-gen]` 数量 0（生成前 / 生成中 / 刷新后三次）、基本信息按钮忙态与恢复、就地重读、不刷新、留在基本信息（005 EXPECT-12 保留）。用例标题随场景更新 | `node --test scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs`（SC-07 红灯 `1 !== 0`，其余 7 例绿） |
| test-changes SC-03 关联范围总用例包含开发未改用例 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` / `testTotalCasesShown` | EXPECT-02-1 / 02-3 | 页面行「用例总数 2」「AI 开发后变更…修改 1」三断言指向被取消的展示 | 行整行严格匹配 `测试用例变更 · 新增 1 · 修改 1 · 删除 0 详情`；原三条口径断言改到落盘数据：`testCases.total === 2`、`testCases.modified === 1`、报告正文含「用例总数：2」（数据层不动，只增不减）。计数说明：夹具的分析提交带单号、首次入库记新增 1，人工维护提交记修改 1，是 005 的逐笔口径 | `node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs`（SC-03 红灯，行上仍有口径段） |
| test-changes SC-04 历史条目缺失开发基线不得默认开发新增 | 同文件 / `testMissingBaselineNotice` | EXPECT-02-1 / 02-3 | 原「页面应出现无法准确区分」断言被取消 | 改为页面「关键代码变更」块不含「无法准确区分 / AI 开发后变更」；落盘报告仍含「统计口径：无法准确区分 AI 开发后变更」 | 同上（SC-04 红灯） |
| test-changes SC-05 开发增删用例计入净变化且删除不计总数 | 同文件 / `testAddedRemovedCases` | EXPECT-02-1 / 02-3 | 页面行「用例总数 1」「不出示 2」两断言被取消 | 保留 payload `testCases.total === 1`；行整行严格匹配 `新增 1 · 修改 1 · 删除 0`，不再断言页面总数 | 同上（SC-05 红灯） |
| case-count SC-05 无登记引用时页面在原位置说明原因 | `scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs` / `test_SC_05_无登记引用时页面在原位置说明原因` | EXPECT-02-1 / 02-3：说明位置从页面行收敛到落盘报告 | 页面行「用例总数：无法统计（无登记引用）」与悬停说明、「无法准确区分」保留断言被取消 | 行严格匹配计数且不含口径段与口径悬停；新增落盘报告仍写明「用例总数：无法统计」与「无登记引用」。用例名沿用（保持既有引用可解析），含义已是「落盘报告在原位置说明原因」 | `node --test scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs`（SC-05 红灯，其余 5 例绿） |
| case-count SC-06 失效登记引用时页面注明个数与方法名 | 同文件 / `test_SC_06_失效登记引用时页面注明个数与方法名` | EXPECT-02-1 / 02-3：说明位置收敛到落盘报告与覆盖率区块 | 页面行「用例总数 1」「2 个登记引用无法解析…」及悬停断言被取消 | 行严格匹配计数、不含总数与失效引用说明及其悬停；新增落盘报告仍注明「无法解析的登记引用…ghostCase…missingCase」与「用例总数：1」；覆盖率区块断言保留 | 同上（SC-06 红灯） |
| timeline SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 | `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` / `testTestsRowReadsPerCommit` | EXPECT-02-1：取代 BUG-20261201-005 EXPECT-01-2 的行上口径断言 | 「用例总数 2」「AI 开发后变更：新增 0 · 修改 0 · 删除 0」两断言被取消 | 预期 6 改为：行匹配逐笔计数 `新增 1 · 修改 0 · 删除 1` 且不含口径段；新增落盘报告仍含「用例总数：2」。该例其余预期（005 与 BUG-20261203-001 的右栏断言）按 dev 最新版本原样保留 | `node --test scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs`（SC-BUG-05-01 仅在预期 6 红灯，02 / 03 绿） |

- **装配修正（不属于本单口径，请人工知悉）**：`retire-batch-settings-req-20261124-004.test.mjs` 的 SC-05（`testReportSummaryMatchesTab`）在 dev 最新版本里引用了未定义的 `before`（005 修订时基线行丢失），运行即 `ReferenceError`。本轮在该例补回一行「操作前读取检视报告原文」的基线，断言未改，补后该例转绿。
- 护栏用例（不受影响、本轮不登记引用）：retire SC-01～SC-06、SC-08、test-changes SC-01/02/06、case-count SC-01～SC-04、timeline SC-BUG-05-02/03——2026-12-03 实测保持绿灯。

**开发交回后重新核对（工作区对齐 dev，2026-12-03，批次 RFB-20261203-140 / run-20261203-090228-be7b）**

- **经过**：本单的分析和用例修订早已完成，这次交回不是重做分析，只是为了刷新认领基线。开发已把停放工作区对齐到 dev 最新提交 `ed9434e3`（含 BUG-20261203-002 的代码与文档提交），并补回 SC-BUG-05-01（`tests-row-timeline-bug-20261201-005.test.mjs` 的 `testTestsRowReadsPerCommit`）预期 6 的本单修订——此前它与 BUG-20261203-002 冲突时被 dev 版本覆盖。`item-report.test.mjs` 带 BUG-20261203-003 的修订（提交计数 2→1、文件行按两行匹配），已在影响表登记，本轮保持不动。
- **基线过旧原因**：上一次实测时工作区的 `app.js` 还是 dev 上 BUG-20261203-001 之前的版本，测试文件里也叠着与 BUG-20261202-005 的未解决冲突标记；本轮工作区以 dev 最新为底重新叠加本单修订，六个文件均无冲突标记。
- **逐例结果**（`node --test` 六个文件合跑，共 29 例：18 绿、11 红；11 个红灯恰好是 4 条本单用例 + 7 条被修订的既有用例，无多无少，且都只落在本单口径断言上）：

| 用例 | 结果 | 失败落点 |
| --- | --- | --- |
| 本单 SC-01 `testSummaryGenButtonRemoved` | 红 | 生成后摘要区按钮数 `1 !== 0` |
| 本单 SC-02 `testTestsRowTemplateUniform` | 红 | 测试行仍带「（按文件）· 用例总数 2 · AI 开发后变更：新增 0 · 修改 1 · 删除 0」 |
| 本单 SC-03 `testTestsRowHistoricalNoAiScope` | 红 | 历史条目测试行仍带「（按文件）· 用例总数 2 · 无法准确区分 AI 开发后变更：缺少开发开始基线」 |
| 本单 SC-04 `testTipsTopNoticeNoAiScope` | 红 | 弹层顶部仍有「⚠ 无法准确区分 AI 开发后变更 —— 缺少开发开始基线…」说明 |
| case-count SC-05 `test_SC_05_无登记引用时页面在原位置说明原因` | 红 | 行上仍有「用例总数：无法统计（无登记引用）」与「无法准确区分」 |
| case-count SC-06 `test_SC_06_失效登记引用时页面注明个数与方法名` | 红 | 行上仍有「用例总数 1 · 2 个登记引用无法解析…」与「无法准确区分」 |
| retire SC-07 `testGenerateFromSummaryFillsInPlace` | 红 | 摘要区按钮数 `1 !== 0` |
| test-changes SC-03 `testTotalCasesShown` | 红 | 行上仍有「用例总数 2 · AI 开发后变更」 |
| test-changes SC-04 `testMissingBaselineNotice` | 红 | 行上仍有「用例总数 2 · 无法准确区分…」 |
| test-changes SC-05 `testAddedRemovedCases` | 红 | 行上仍有「用例总数 1 · 1 个登记引用无法解析… · AI 开发后变更」 |
| timeline SC-BUG-05-01 `testTestsRowReadsPerCommit` | 红（仅预期 6） | 行上仍有「用例总数 2 · AI 开发后变更：新增 0 · 修改 0 · 删除 0」 |
| item-report SC-ITEM-REPORT-01 / 02 | 绿 | 两例全绿（含 BUG-20261203-003 修订） |
| 其余护栏 16 例（case-count 01～04、retire 01～06 / 08、test-changes 01 / 02 / 06、timeline 02 / 03） | 绿 | — |

- **lint**：`npx eslint <上述六个测试文件> --max-warnings 0` 退出码 0，0 错误 0 警告。
- **本轮未改任何测试文件**：没有出现红在与本单无关位置的用例，所以没有新的定位/格式断言修订；4 个本单引用块原文未变。

## 具体用例

### EXPECT-01 摘要区去掉重复的「代码检视」按钮

#### 正常流程

##### SC-01 摘要区不再重复提供代码检视按钮

- 对应预期：EXPECT-01-1（无重复按钮）、EXPECT-01-2（生成流程不变：留在基本信息、摘要区就地重读）、EXPECT-01-3（未生成时摘要区不显示，沿用 005）。
- 前置数据：【条目甲】待测试（开发中且已上报），test-cases.md 登记引用、测试文件就位、尚无检视报告；【条目乙】已受理，带一份预置的检视报告。
- 真实入口操作：打开条目甲详情「基本信息」→ 点基本信息「代码检视」生成；再打开条目乙详情。
- 明确预期与独立观测：
  - 生成前（基线）：基本信息按钮可见（`#drawer [data-report-gen]`）；`#reportSummary` 整块隐藏；检视报告文件不存在。
  - 生成后：摘要区出现报告行；`#reportSummary [data-summary-gen]` 与 `#drawer [data-summary-gen]` 数量都是 0；基本信息生成按钮恰好 1 个且已恢复为「代码检视」；详情里没有 `data-tab="coverage"` 页签、仍停在 `data-tab="info"`；检视报告真实落盘。
  - 已受理条目：摘要区照常显示已生成报告的各行；`[data-summary-gen]` 数量为 0；基本信息无生成按钮（沿用既有出现条件）。
- 实际文件/方法：`scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs` / `testSummaryGenButtonRemoved`。
- 修复前红灯信息（2026-12-03 实测）：`摘要区不得再重复提供「代码检视」按钮（生成后）：1 !== 0`。

```code-ref-js
{ "path": "scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs", "method": "testSummaryGenButtonRemoved" }
```

### EXPECT-02 「测试用例变更」行描述与其他三行同模板

#### 正常流程

##### SC-02 测试行描述与其他三行同模板

- 对应预期：EXPECT-02-1（统一模板）、EXPECT-02-2（重新生成后同样生效）、EXPECT-02-3（数据层不动）。
- 前置数据：分析阶段 2 个登记用例入库；真实认领并上报（建立开发基线）；上报后人工修改该测试文件并带单号提交。
- 真实入口操作：打开条目详情，点基本信息「代码检视」，留在基本信息看摘要区四行摘要。
- 明确预期与独立观测：测试行匹配 `测试用例变更 · 新增 0 · 修改 1 · 删除 0` 且不含（按文件）/用例总数/AI 开发后变更；对照配置行保持 `新增 0 · 修改 0 · 删除 0`；落盘 `dev-changes.md` 的数据围栏 `testCases.total` 仍为 2 且正文仍写「用例总数：2」（数据层不动）。
- 实际文件/方法：同上文件 / `testTestsRowTemplateUniform`。
- 修复前红灯信息：`测试行应与其他三行同模板（文件计数）——且不得再追加剧本行独有的口径段`（行上仍有（按文件）/用例总数/AI 开发后变更）。

```code-ref-js
{ "path": "scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs", "method": "testTestsRowTemplateUniform" }
```

#### 异常流程

##### SC-03 历史条目测试行不再出现无法准确区分说明

- 对应预期：EXPECT-02-1（基线缺失的口径段一并取消）、EXPECT-02-3（落盘报告口径说明保留）。
- 前置数据：历史条目（无认领、无开发开始基线），分析 2 例登记；改动以一笔带单号提交入库（测试文件首次入库记新增）。
- 真实入口操作：打开条目详情，点基本信息「代码检视」，看摘要区测试行与落盘报告。
- 明确预期与独立观测：测试行匹配 `测试用例变更 · 新增 1 · 修改 0 · 删除 0` 且不含（按文件）/用例总数/AI 开发后变更/无法准确区分；落盘报告仍含「统计口径：无法准确区分 AI 开发后变更」。
- 实际文件/方法：同上文件 / `testTestsRowHistoricalNoAiScope`。
- 修复前红灯信息：`历史条目测试行应与其他三行同模板——且不得再追加剧本行独有的口径段`（行上仍有「无法准确区分 AI 开发后变更：…」；2026-12-03 复测结果相同）。

```code-ref-js
{ "path": "scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs", "method": "testTestsRowHistoricalNoAiScope" }
```

### EXPECT-03 测试详情弹层顶部不再显示 AI 开发口径说明

#### 异常流程

##### SC-04 测试详情弹层顶部不再显示 AI 开发口径说明

- 对应预期：EXPECT-03-1（顶部口径说明取消）、EXPECT-03-2（弹层内容不受影响）。
- 前置数据：同 SC-03 的历史条目夹具（缺基线时顶部说明最典型）。
- 真实入口操作：打开条目详情 → 点基本信息「代码检视」→ 在摘要区点测试行「详情」。
- 明确预期与独立观测：弹层全文不含「无法准确区分」「AI 开发后变更」；弹层左栏仍有逐笔提交与文件行、右栏仍显示这一笔里测试文件的代码差异（含首次入库的用例名「分析用例甲」），且不含同笔提交里其它分类文件（`production.mjs`）的差异——右栏只列本分类的文件（内容不受影响；不依赖 BUG-20261203-001 已去掉的「用例明细」名单）。
- 修订记录（2026-12-03，批次 RFB-20261203-141 / run-20261203-091155-d368）：原右栏断言找的是 `export const value = 2;`，该内容写在 `production.mjs`，不属于「测试用例变更」分类，弹层右栏只显示测试文件，所以实现正确时这条断言也会红——是断言找错了对象，不是功能缺陷。改为核对测试文件 `scripts/tests/analysis.test.mjs` 本次提交新增的用例名「分析用例甲」，并加一条「右栏不含 production.mjs 差异」的反向核对；仍不是「右栏非空」这类放宽。修订后实测：本文件 4 例全绿，`npx eslint` 该文件 0 错误 0 警告。
- 实际文件/方法：同上文件 / `testTipsTopNoticeNoAiScope`。
- 修复前红灯信息：`详情弹层顶部不得再显示 AI 开发口径说明`（实际弹层顶部为「⚠ 无法准确区分 AI 开发后变更 —— 缺少开发开始基线：…」多段说明）。

```code-ref-js
{ "path": "scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs", "method": "testTipsTopNoticeNoAiScope" }
```
