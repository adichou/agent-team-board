# 测试用例

## 用例统计

登记 6 个预期红灯：SC-01–SC-04 为首次分析登记，SC-05、SC-06 为按交回分析轮（run-20261209-873）修订两份受影响的既有确认用例后登记；本轮（run-20261209-072232-4604，开发交回分析的复审轮）逐项复核，规格映射仍然成立，引用块原文保留、不再重复执行。本轮另按开发交回分析修订 1 份既有确认用例（item-report.test.mjs 的 SC-ITEM-REPORT-01，见下方影响清单）：实现修复已在工作区，更正其写错的摘要行预期后由红转绿，因此本轮没有新增红灯登记。通过浏览器的「代码检视」操作生成真实报告。复用 litenvi-node 0.1.0 的文件与命令门面、假 Git 和看板装配。

影响清单如下。每个文件运行 `node --test <文件路径>`，静态检查运行 `npm run lint`。

- `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · SC-01 testAnalysisFileModified、SC-02 testAnalysisFileUnchanged、SC-03 testTotalCasesShown、SC-04 testMissingBaselineNotice、SC-05 testAddedRemovedCases、SC-06 testRestoredCases。现有认领、提交与登记数据继续使用，预期改为逐笔提交文件数据，剔除已取消的基线对照，保留登记数与无关分类断言。

- `scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs` · SC-02 testTestsRowMissingBaseline。现有认领、提交与登记数据继续使用，预期改为逐笔提交文件数据，剔除已取消的基线对照，保留登记数与无关分类断言。

- `scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs` · SC-03 testTestsRowHistoricalNoAiScope。现有认领、提交与登记数据继续使用，预期改为逐笔提交文件数据，剔除已取消的基线对照，保留登记数与无关分类断言。

- `scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs` · 历史条目与引用失效场景。现有认领、提交与登记数据继续使用，预期改为逐笔提交文件数据，剔除已取消的基线对照，保留登记数与无关分类断言。

- `scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` · SC-05 testNoBaselineCaseComparison（原 testExistingOutsideCaseClassification「用例外代码判定护栏保留文件归类和计数」）。原用例断言报告按认领基线拆用例：载荷取 `testBaseline.state='ok'` 与 harness / modified / unchanged 基线字段，正文取「未改 1 个；用例正文未变，用例外代码有变更」「新增用例「新增的用例」」等基线口径文字——与 SPEC-01「不再计算基线对照」矛盾，「新增用例「…」」明细又与本单 SC-01 的正文禁令在同一节不可调和，按 REQ-20261125-005 交回分析修订。修订依据：载荷不再有 testBaseline 与基线用例配对字段、不再有 AI 开发后变更计数，登记用例总数照常（SPEC-01/05）；文件归类保留，按提交净状态断言文件状态与新增 / 删除用例标题（SPEC-02）；正文只写文件状态与行数，不再出现统计口径与用例增删改明细（SPEC-04）。同文件 testCopyCaseAndDiffDetails 的弹层复制断言豁免不改：复制保留的是该笔提交相对父版本的用例配对，不属 SPEC-04 禁止的「开发前 → 开发后」对照明细，既有确认用例 dev-changes-copy-icon-bug-20261203-002 也仍要求复制内容含用例明细。

- `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · SC-06 testTestsRowReadsPerCommit。原「开发基线应可用」断言（`payload.testBaseline.state='ok'`）与 SPEC-01「不再计算基线对照」矛盾：改为断言报告载荷不再保留 testBaseline。逐笔展示、摘要行数字与登记用例总数等其余断言与本单规格一致，保持不变。

- `scripts/tests/ui/requirements/item-report.test.mjs` · SC-ITEM-REPORT-01 testItemReportGeneration（登记于 BUG-20261202-005 的既有确认用例，本轮按 REQ-20261125-005 交回分析修订）。本单落地后摘要行不再出现「缺少开发基线，无法统计」，开发停放现场把该行预期改成「测试用例变更 · 文件新增 1 · 修改 1 · 删除 0 · 已登记用例共 1 条」，与夹具事实不符：夹具一笔 feat 提交动了 4 个测试文件（extra.test.mjs 新增、demo.test.mjs 与 muted-helper.mjs 修改、gone-helper.mjs 删除），同一用例自己的弹层断言即新增组 1 行、修改组 2 行、删除组 1 行，tests-row-timeline-bug-20261201-005 的不变量也要求摘要行计数等于弹层文件数。修订动作：预期更正为「测试用例变更 · 文件新增 1 · 修改 2 · 删除 1 · 已登记用例共 1 条」，断言说明与注释里过时的「缺基线应说明原因」理由同步改为本单 SPEC-03 口径（恒显文件计数与登记总数、不再区分基线）。修订前该用例红灯（预期 1/1/0、实现 1/2/1），更正后真实执行转绿，属既有确认用例更正而非本单新行为，不设 code-ref-js 引用。

## 具体用例

### SPEC-01 **报告不再做开发基线对照**。「测试用例变更」不再计算、不再展示「开发新增 / 修改 / 删除用例」的对照结果，也不区分「基线可用」「基线缺失」两种口径。

##### SC-01

无基线时生成报告，正文省略对照说明。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testMissingBaselineNotice"}
```

##### SC-05

基线可用的开发场景同样不再做对照：报告载荷没有基线状态与基线用例字段，正文没有统计口径说明和用例增删改明细，按提交列出文件状态与行数，登记用例总数照常。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testNoBaselineCaseComparison"}
```

### SPEC-02 **直接列提交记录**。「测试用例变更」按与本条目相关的提交逐笔列出：提交短号、提交主题，以及这笔提交动到的测试文件（路径、新增 / 修改 / 删除状态、行数增减）。

##### SC-02

测试文件先提交新增再提交修改，正文逐笔保留提交主题、路径、状态和行数。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testAnalysisFileModified"}
```

##### SC-06

聚合为空的条目不再回退基线口径：载荷不再保留基线状态字段，正文与弹层仍按提交逐笔展示并可打开详情。

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

### SPEC-03 **摘要行写明数字**。摘要行形如「测试用例变更 · 文件新增 1 · 修改 0 · 删除 0 · 已登记用例共 4 条」，不再出现「缺少开发基线，无法统计」。

##### SC-03

无基线但有一次新增提交时，摘要显示新增 1、修改 0、删除 0，并显示登记用例 2 条。

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs","method":"testTestsRowMissingBaseline"}
```

### SPEC-04 **去掉对照说明**。报告正文与「详情」弹层不再出现「统计口径：无法准确区分 AI 开发后变更……」这类对照说明，也不再展示「开发前 → 开发后」的用例增删改明细。

##### SC-04

无基线时，摘要和正文都省略对照说明。

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs","method":"testTestsRowHistoricalNoAiScope"}
```

### SPEC-05 **保留登记用例总数**。「已登记用例共 N 条」来自 `test-cases.md` 的登记引用，与基线无关，照常显示。

豁免专用用例：现有登记用例总数回归保持原预期。

### SPEC-06 **其它分类不变**。配置变更、公开接口变更、需求说明文档变更三行保持现状。

豁免专用用例：已有配置行及分类展示回归覆盖，预期无变化。

### SPEC-07 **收口核验不变**。上报收口时的机器核验（新增用例是否已登记、已确认用例是否被改动或删除）仍按原逻辑执行，本单只改报告的生成与展示。

豁免专用用例：沿用已有收口核验回归，本单没有引入收口行为。
