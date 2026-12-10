# 测试用例 — BUG-20261203-009

## 用例统计

- **总数：3 条本单红灯用例**（真实页面 + 真实前后端，Playwright 驱动；环境边界用 litenvi 卷、内存 Git 与 Node 测试命令打桩），文件为 `scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs`。另有 **8 条受影响的既有用例**已修订（不计入总数，见下方影响表）。
- **2026-12-03 实测（本条目停放工作区，`app.js` 为 dev 上 BUG-20261202-033 已合入的版本，即缺陷现状）**：
  - `node --test scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs`：3 例全部 `ERR_ASSERTION` 红灯，各落在本单口径断言上（SC-01 实际行「测试用例变更 · 新增 0 · 修改 1 · 删除 0」无「文件」口径与用例段；SC-02 实际行仍显示 Git 文件数；SC-03 实际行无「文件」口径）。修复后应全部转绿。
  - 修订后的 5 个既有用例文件合跑（`node --test` 033 + test-changes + case-count + timeline + item-report，共 21 例）：13 绿、8 红；8 个红灯恰好是下表 8 条被修订的用例，且都只落在本单措辞断言上。护栏用例全绿。
  - `npx eslint` 六个测试文件 `--max-warnings 0`：0 错误 0 警告。
- 按预期行为分组：
  - **EXPECT-01 基线可用时行显示文件数与登记用例总数**：SC-01（1 例）。
  - **EXPECT-02 缺开发基线时说明原因、保留用例总数**：SC-02（1 例）。
  - **EXPECT-03 登记用例总数取不到时省略用例段**：SC-03（1 例，覆盖无登记引用新报告 + 旧报告两态）。
- 未覆盖范围（如实说明）：
  - 中英文同步（README「界面设计」节要求，非独立编号预期）的英文措辞验证：本项目页面黑盒用例均跑中文界面，英文文案由 `scripts/web/i18n.js` 静态映射与 i18n 相关既有测试护栏，开发轮改动后跑 i18n 测试即可覆盖，本单不重复设例。
  - 「已登记用例共 N 条」与覆盖率块「用例总数」的数字一致性由 SC-01 首例覆盖（断言两处同读 `testCases.total` 后相等的表现）；覆盖率块自身的统计口径不在本单范围。
  - 行上「详情」弹层内容不受本单影响，由既有弹层用例护栏，不重复设例。
- 测试入口归类：ui 入口（`i_openReqBoard` → 真实页面），首跳页面为条目详情抽屉「基本信息」摘要区 `#reportSummary`。
- 口径依据：行上措辞结构为人工确认（批次 RFB-20261203-143 作答）——中文「测试用例变更 · 文件新增 1 · 修改 0 · 删除 0 · 已登记用例共 2 条」，英文「Test case changes · 1 file added · 0 modified · 0 deleted · 2 registered test cases」；缺开发基线时仍展示可靠的登记用例总数，文件变更计数显示「缺少开发基线，无法统计」，只有登记总数也取不到时才省略用例段。
- **用例影响（修订既有用例，8 条；修订依据 = README 预期行为，共因：测试行措辞从「新增 N · 修改 M · 删除 K」改为「文件新增 N · 修改 M · 删除 K · 已登记用例共 T 条」，缺开发基线时改为「缺少开发基线，无法统计 · 已登记用例共 T 条」）**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令与结果 |
| --- | --- | --- | --- | --- | --- |
| 033 SC-02 测试行描述与其他三行同模板 | `scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs` / `testTestsRowTemplateUniform` | EXPECT-01：行标明文件口径并显示登记用例总数 | 原锚定断言 `/^测试用例变更\s*·\s*新增 0 · 修改 1 · 删除 0\s*详情$/` 与「不得出现用例总数」禁止项指向被本单取消的展示 | 测试行断言改为「文件新增 0 · 修改 1 · 删除 0 · 已登记用例共 2 条」，禁止项保留（按文件）/AI 开发后变更/无法准确区分；配置行对照断言与落盘数据断言不动。方法名不变，033 条目引用仍可解析 | `node --test scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs`（SC-02 红灯，落在措辞断言；SC-01 / SC-04 绿） |
| 033 SC-03 历史条目测试行不再出现无法准确区分说明 | 同文件 / `testTestsRowHistoricalNoAiScope` | EXPECT-02：缺基线时不显示文件计数数字、说明原因、保留用例总数 | 原「历史条目测试行显示 新增 1 · 修改 0 · 删除 0」断言指向被本单取消的展示 | 断言改为「缺少开发基线，无法统计 · 已登记用例共 2 条」，并禁止行上出现文件计数数字；落盘报告口径断言不动 | 同上（SC-03 红灯，落在措辞断言） |
| test-changes SC-03 关联范围总用例包含开发未改用例 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` / `testTotalCasesShown` | EXPECT-01 | 原锚定断言「新增 1 · 修改 1 · 删除 0」与「不得追加用例总数」指向被取消的展示 | 行断言改为「文件新增 1 · 修改 1 · 删除 0 · 已登记用例共 2 条」；禁止项保留（按文件）/AI 开发后变更；落盘数据断言（total 2、modified 1）不动 | `node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs`（SC-03 / SC-05 红灯；其余绿） |
| test-changes SC-05 开发增删用例计入净变化且删除不计总数 | 同文件 / `testAddedRemovedCases` | EXPECT-01 | 同上，本夹具登记总数为 1（乙失效、丙未登记） | 行断言改为「文件新增 1 · 修改 1 · 删除 0 · 已登记用例共 1 条」；其余断言不动 | 同上（SC-05 红灯） |
| case-count SC-05 无登记引用时页面在原位置说明原因 | `scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs` / `test_SC_05_无登记引用时页面在原位置说明原因` | EXPECT-02 / EXPECT-03：本夹具为缺基线且无登记引用——文件计数段改说明原因、用例段省略 | 原「新增 1 · 修改 0 · 删除 0」匹配与「不得出示用例总数」指向被取消的展示 | 行断言改为锚定「测试用例变更 · 缺少开发基线，无法统计 详情」，禁止项扩为 用例总数/已登记用例共/新增 N/（按文件）等；落盘报告「用例总数：无法统计」断言不动 | `node --test scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs`（SC-05 / SC-06 红灯；SC-01～04 绿） |
| case-count SC-06 失效登记引用时页面注明个数与方法名 | 同文件 / `test_SC_06_失效登记引用时页面注明个数与方法名` | EXPECT-02：缺基线时说明原因并显示登记用例总数 1（只计可解析的 passCase） | 原「新增 1 · 修改 0 · 删除 0」匹配指向被取消的展示 | 行断言改为「缺少开发基线，无法统计 · 已登记用例共 1 条」；禁止项增加文件计数数字；落盘报告与覆盖率区块的失效引用断言不动 | 同上（SC-06 红灯） |
| timeline SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 | `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` / `testTestsRowReadsPerCommit` | EXPECT-01（该夹具基线可用） | 预期 6 原「逐笔计数 新增 1 · 修改 0 · 删除 1 且不得出现用例总数」指向被取消的展示 | 预期 6 断言改为「文件新增 1 · 修改 0 · 删除 1 · 已登记用例共 2 条」，禁止项保留（按文件）/AI 开发后变更/无法准确区分；弹层、逐笔、落盘断言（预期 1～5、7、8）不动。预期行 147 的非锚定计数匹配在新措辞下仍成立，保留作护栏 | `node --test scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs`（SC-BUG-05-01 仅预期 6 红灯；02 / 03 绿） |
| item-report SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 | `scripts/tests/ui/requirements/item-report.test.mjs` / `testItemReportGeneration` | EXPECT-02（该夹具为历史条目缺基线） | 原「测试用例变更 · 新增 1 · 修改 2 · 删除 1」toContainText 指向被取消的展示 | 该行断言改为「测试用例变更 · 缺少开发基线，无法统计 · 已登记用例共 1 条」（登记 passCase）；配置行、覆盖率块、弹层与落盘断言不动 | `node --test scripts/tests/ui/requirements/item-report.test.mjs`（SC-01 红灯，落在该 toContainText；SC-02 绿） |

- 护栏用例（不受影响、本轮不登记引用）：033 SC-01 / SC-04、test-changes SC-01 / SC-02 / SC-04 / SC-06、case-count SC-01～SC-04、timeline SC-BUG-05-02 / 03、item-report SC-02——2026-12-03 实测保持绿灯。

## 具体用例

### EXPECT-01 基线可用时，测试行同时显示文件数和登记用例总数

#### 正常流程

##### SC-01 基线可用时测试行显示文件数与登记用例总数

- 对应预期行为：EXPECT-01（行 = 「测试用例变更 · 文件新增 N · 修改 M · 删除 K · 已登记用例共 T 条」，T 与覆盖率块「用例总数」同源；其他三行不变）。
- 前置数据：夹具 JS 项目，test-cases.md 登记 2 例（caseAlpha、caseBeta，均在 `scripts/tests/analysis.test.mjs`）；分析提交不带单号入库，真实认领并上报建立开发基线，上报后人工修改该测试文件并带单号提交。
- 真实入口操作：条目详情「基本信息」点「代码检视」，等生成结束（按钮恢复可用）后读摘要区「测试用例变更」行文字与「测试用例覆盖率」块文字。
- 明确预期与独立观测：
  1. 行文字锚定匹配 `^测试用例变更 · 文件新增 0 · 修改 1 · 删除 0 · 已登记用例共 2 条 详情$`（文件口径标明、登记总数 2）；
  2. 覆盖率块含「用例总数 2」——两处数字同源可对照；
  3. 配置行仍匹配原模板 `^配置变更 · 新增 0 · 修改 0 · 删除 0 详情$`（对照不受影响）。
- 实际文件/方法：`scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs` / `testTestsRowShowsFileAndCaseCounts`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs","method":"testTestsRowShowsFileAndCaseCounts"}
```

- 当前结果：红灯（实际行「测试用例变更 · 新增 0 · 修改 1 · 删除 0」，无文件口径与用例段）。

### EXPECT-02 缺开发基线时，不显示文件计数数字，登记用例总数照常

#### 异常流程

##### SC-02 缺开发基线时测试行不显示文件计数并保留用例总数

- 对应预期行为：EXPECT-02（人工确认口径：文件计数段显示「缺少开发基线，无法统计」，登记用例总数照常展示）。
- 前置数据：同 SC-01 登记2 例，但为历史条目（不认领、无开发基线），改动以一笔带单号提交入库（测试文件首次入库）。
- 真实入口操作：基本信息点「代码检视」，读测试行。
- 明确预期与独立观测：
  1. 行文字锚定匹配 `^测试用例变更 · 缺少开发基线，无法统计 · 已登记用例共 2 条 详情$`；
  2. 行上不出现「文件新增 / 新增 N / 修改 N / 删除 N」等文件计数数字（不用 Git 逐笔数冒充开发归属）。
- 实际文件/方法：同文件 / `testTestsRowMissingBaseline`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs","method":"testTestsRowMissingBaseline"}
```

- 当前结果：红灯（实际行仍显示「新增 1 · 修改 0 · 删除 0」文件数）。

### EXPECT-03 登记用例总数取不到时，省略用例段

#### 异常流程

##### SC-03 无登记用例总数时测试行省略用例段

- 对应预期行为：EXPECT-03（total 为 null 或旧报告无用例数据时省略「已登记用例共 N 条」，不用 0 冒充；文件计数段按 EXPECT-01 / EXPECT-02 规则照常）。
- 前置数据与操作：
  - 态一：基线可用的正常条目，但 test-cases.md 无 code-ref-js 登记引用；生成检视报告后读测试行。
  - 态二：已受理条目带旧报告（落盘 payload 无 `testBaseline` / `testCases` 字段），打开详情读测试行。
- 明确预期与独立观测：
  1. 态一行锚定匹配 `^测试用例变更 · 文件新增 0 · 修改 1 · 删除 0 详情$`，且不出现「已登记用例共 / 用例总数」；
  2. 态二行锚定匹配 `^测试用例变更 · 文件新增 1 · 修改 0 · 删除 0 详情$`，同样无用例数（旧报告文件计数行为与现状一致）。
- 实际文件/方法：同文件 / `testTestsRowOmitsCaseCountWithoutData`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs","method":"testTestsRowOmitsCaseCountWithoutData"}
```

- 当前结果：红灯（两态实际行均无「文件」口径）。

## 运行命令

```bash
# 本单 3 例（修复前应 3 红灯，每例落在本单措辞断言）
node --test scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs
# 修订的既有用例（修复前 8 红灯落在措辞断言，护栏绿；修复后全绿）
node --test scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs \
  scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs \
  scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs \
  scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs \
  scripts/tests/ui/requirements/item-report.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs \
  scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs \
  scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs \
  scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs \
  scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs \
  scripts/tests/ui/requirements/item-report.test.mjs --max-warnings 0
```
