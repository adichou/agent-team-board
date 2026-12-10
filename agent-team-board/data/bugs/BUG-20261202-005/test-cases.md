# BUG-20261202-005 测试用例

## 用例统计

**总数**：本单新增 9 条可执行黑盒用例，全部登记、全部当前红灯（有效的 `node:assert` 断言失败）；另有 17 个既有测试文件因「去掉代码检视页签 / 报告只在摘要区显示」而同步修订，涉及约 60 条既有用例，逐项见下方「用例影响」。没有占位用例，没有未实现的占位。

**测试入口与装配**（项目启用 `atb/no-undeclared-entry-in-test`）：

- 分区：`ui/`。新用例文件 `scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`。
- 启动命令与首页：经 `scripts/tests/lib/lite-board.mjs` 的 `i_openReqBoard` / `i_openBoard` 执行 `scripts/atb.mjs serve`（项目 `uiTest.startup`）并由浏览器导航到 `http://127.0.0.1:{端口}/`（端口来自装配结果）。
- 调用的 helper 链：`lite-board.mjs`（`i_openReqBoard`、`i_openBoard`、`i_boardData`、`i_item`、`i_itemDirectory`、`i_PROJECT_ROOT`）→ `mock-agent.mjs`（`i_createMockAgent`，真实 CLI 认领与上报）→ `req-selectors.mjs`（`i_lane`、`i_openItem`、`i_drawerTab`）。
- 环境边界：`litenvi-node` 的 `lite-fs`（内存卷）、`lite-cmd-mgr`（只在覆盖率 `node --test` 命令边界供应 TAP；`git` 用真实内存 Git）、页面 HTTP 故障注入（`environment.http.injectFault`，只用于让生成接口返回 500）。不 Mock 任何自研业务函数，不预置报告结果——报告都由页面点「代码检视」真实生成。
- 没有引入新依赖，没有能力缺口。

**各预期行为对应的本单用例**

| 预期行为 | 用例 | 方法 |
| --- | --- | --- |
| EXPECT-01 弹层尺寸放宽 10% | SC-BUG-005-01 | `testDialogSize` |
| EXPECT-02 宽屏下左栏约占四成 | SC-BUG-005-02 | `testWideLayoutFileRows` |
| EXPECT-03 文件行分两行显示 | SC-BUG-005-02 | `testWideLayoutFileRows` |
| EXPECT-04 窄屏下计数组不拆开 | SC-BUG-005-03 | `testNarrowLayoutKeepsCountGroups` |
| EXPECT-05 弹层只列有实际变更的提交 | SC-BUG-005-04 | `testTimelineListsOnlyCommitsWithFiles` |
| EXPECT-06 只改用例登记文档的提交不列入 | SC-BUG-005-04 | `testTimelineListsOnlyCommitsWithFiles` |
| EXPECT-07 只改其它代码的提交不列入 | SC-BUG-005-05 | `testOtherCodeAndUnchangedExportsStayOut` |
| EXPECT-08 入口脚本改了但导出面未变的提交不列入接口弹层 | SC-BUG-005-05 | `testOtherCodeAndUnchangedExportsStayOut` |
| EXPECT-09 分类下没有提交时显示「本分类无变更」 | SC-BUG-005-04 | `testTimelineListsOnlyCommitsWithFiles` |
| EXPECT-10 新文案中英文同步 | SC-BUG-005-04 | `testTimelineListsOnlyCommitsWithFiles` |
| EXPECT-11 去掉「代码检视」页签 | SC-BUG-005-06 | `testNoReviewTabAndStayOnInfo` |
| EXPECT-12 生成后留在基本信息并就地刷新 | SC-BUG-005-06 | `testNoReviewTabAndStayOnInfo` |
| EXPECT-13 旧浏览快照停在已删除页签时回落基本信息 | SC-BUG-005-07 | `testStaleCoverageSnapshotFallsBackToInfo` |
| EXPECT-14 已有报告时进入详情直接显示、不触发生成 | SC-BUG-005-08 | `testSummaryHiddenWithoutReport` |
| EXPECT-15 没有任何报告时不显示摘要区 | SC-BUG-005-08 | `testSummaryHiddenWithoutReport` |
| EXPECT-16 只有覆盖率报告时照常显示 | SC-BUG-005-09 | `testSummaryShowsWhenOnlyCoverageReport` |
| EXPECT-17 生成失败时的反馈与恢复 | SC-BUG-005-08 | `testSummaryHiddenWithoutReport` |

每条预期行为都有自己的专用红灯用例，没有只靠绿灯既有用例间接覆盖的条目。SC-BUG-005-08 一条用例同时覆盖 EXPECT-14、EXPECT-15、EXPECT-17（同一个流程里先无报告、再失败、再成功、再重开）；EXPECT-17 里「有旧报告时失败仍显示旧报告」这一半未单独构造用例。

**用例影响**（既有用例的修订；只改报告的阅读位置和随页签取消的断言，不放宽其余断言）

| 用例编号与名称（所属条目） | 实际文件 / 方法 | 对应预期行为 | 修订动作及原因 | 修订后当前结果 |
| --- | --- | --- | --- | --- |
| SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（REQ-20261031-001） | `scripts/tests/ui/requirements/item-report.test.mjs` `testItemReportGeneration` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；生成后不再切页签（EXPECT-12）；弹层尺寸与两栏比例（EXPECT-01、EXPECT-02） | 定位迁到摘要区；「完成后切到代码检视页签」改为「留在基本信息且没有代码检视页签」（人工答复指定的修订）；两栏比例 1/3 : 2/3 改为约 40% : 60%，容差 0.08 收紧到 0.04；摘要区把报告小节标题降级成同款普通块，标题断言改为 `h2, .md-h2`；用例标题改为「…并留在基本信息」，方法名不变。 | 红：仍会切到页签 |
| SC-ITEM-REPORT-02 生成完成不跨条目跳转（REQ-20261031-001） | `scripts/tests/ui/requirements/item-report.test.mjs` `testItemReportNoCrossJump` | 生成后不再切页签（EXPECT-12） | 「条目2不被切到代码检视页签」改为「条目2仍停在基本信息、没有代码检视按钮、摘要区没有报告行」，观察点由被取消的页签换成仍然存在的摘要区与按钮。 | 绿 |
| SC-05 检视报告摘要区显示报告且不再有代码检视页签（REQ-20261124-004） | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` `testReportSummaryMatchesTab` | 去掉代码检视页签（EXPECT-11） | 原「切到页签逐行比对一致」随页签取消，改为「没有代码检视页签、摘要区仍显示三行」；摘要区位置、内容、不改写报告的断言保留。标题与方法名不变（方法名保留是为了别处引用不失效）。 | 红：页签仍在 |
| SC-06 摘要区三个按钮在当前页面生效（REQ-20261124-004） | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` `testReportSummaryActionsMatchTab` | 去掉代码检视页签（EXPECT-11） | 原「再在页签点复制、两处文本相同」随页签取消；摘要区的「详情」「查看代码」「复制」断言保留，复制断言补了剪贴板确实被改写。 | 绿 |
| SC-07 从摘要区重新生成并就地刷新（REQ-20261124-004） | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` `testGenerateFromSummaryFillsInPlace` | 没有报告时不显示摘要区（EXPECT-15） | 原场景「未生成时在摘要区点按钮」在新规格下不存在（摘要区此时不显示）。改为从已有报告出发：摘要区按钮生成中两处按钮同步忙态、摘要区始终显示报告、完成后就地刷新、不离开基本信息。忙态与不刷新页面的断言保留。 | 绿 |
| SC-08 重新生成后摘要区同步更新（REQ-20261124-004） | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` `testSummaryFollowsRegeneration` | 生成后不再切页签（EXPECT-12）；去掉代码检视页签（EXPECT-11） | 原「与页签逐行一致」「切回基本信息」随页签取消；改为生成结束后断言仍在基本信息，摘要区换成新报告的断言保留。 | 红：仍会切到页签 |
| SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情（BUG-20261201-005） | `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` `testTestsRowReadsPerCommit` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；「本分类无变更」（EXPECT-09） | 定位迁到摘要区；预期 8 的空分类文案由「无变更」改为「本分类无变更」。其余断言不变。 | 红：文案未改 |
| SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数（BUG-20261201-005） | `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` `testSummaryRowsFollowPerCommitFiles` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；只列有文件的提交（EXPECT-05） | 定位迁到摘要区；预期 3「配置弹层列出两笔、第二笔展开显示无变更」改为「只列出有配置文件的第一笔」。四行计数与接口弹层断言不变。 | 红 |
| SC-BUG-05-03 左栏按提交时间线列出有文件的提交（BUG-20261201-005） | `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` `testTimelineLeftPanel` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；只列有文件的提交（EXPECT-05） | 定位迁到摘要区；预期由「列出三笔、中间一笔展开显示无变更」改为「只列出有测试文件的两笔，只改配置的一笔不出现」；默认展开、右栏内容、收起、文件行计数断言保留。标题随预期改名，方法名不变。 | 红 |
| SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过（REQ-20261107-001 等） | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` `testCoverageReportGenerationAndCommit` | 去掉代码检视页签（EXPECT-11）；没有报告时不显示摘要区（EXPECT-15） | 原预期 1「页签里显示尚未生成覆盖率报告的空态指引」随页签取消，改为「没有代码检视页签、尚无报告时摘要区不显示」；生成后的阅读位置迁到摘要区，并先等生成结束再回到基本信息。命令、留痕、重复生成等断言不变。 | 红：页签仍在 |
| SC-CASES-TAB-07 / 08 / 09 覆盖率归属与范围三例（REQ-20261107-001 等） | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` `testCoverageReportAttributesRealRuleModules / testCoverageScopeNetAddedCodeLines / testCoverageScopeLargeFileExactDiff` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11） | 定位由 `#docView [data-report-*]` / `[data-report-tips]` 改为 `#reportSummary [data-summary-*]` / `[data-summary-tips]`；去掉「切到代码检视页签」的点击与等待，生成后回到基本信息再读摘要区。断言内容不变。 | 绿 |
| SC-REQ-DETAIL-03 缺失文档与固定测试页签空态（REQ-20260909-006、REQ-20261031-001） | `scripts/tests/ui/requirements/requirements-detail.test.mjs` `test_SC_REQ_DETAIL_03_缺失文档与固定测试页签空态` | 去掉代码检视页签（EXPECT-11）；没有报告时不显示摘要区（EXPECT-15） | 原预期 3「页签里两块各自的空态指引」随页签取消，改为「没有代码检视页签、没有任何报告时摘要区不显示」；补了等报告文件读取结束再判断。其余页签断言不变。同文件 SC-09、SC-15 的红灯与本单无关（基线即红）。 | 红：页签仍在 |
| SC-01、02、03、05、06（BUG-20261126-001） | `scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs` `test_SC_01_… 到 test_SC_06_…（方法名含中文，见文件）` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11） | 定位由 `#docView [data-report-*]` / `[data-report-tips]` 改为 `#reportSummary [data-summary-*]` / `[data-summary-tips]`；去掉「切到代码检视页签」的点击与等待，生成后回到基本信息再读摘要区。断言内容不变。 | 绿 |
| SC-01、SC-02、SC-03、SC-04（REQ-20261110-001） | `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs` `testCoverageReportCarriesLocalExecutionDate / testFailedCoverageReportStillCarriesDate / testSameDaySkipAndCrossDayRecommit / testCoverageReportWithoutTableStillCarriesDate` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11） | 定位由 `#docView [data-report-*]` / `[data-report-tips]` 改为 `#reportSummary [data-summary-*]` / `[data-summary-tips]`；去掉「切到代码检视页签」的点击与等待，生成后回到基本信息再读摘要区。断言内容不变。 不再使用的 `i_SEL` 导入一并删除。 | 绿 |
| SC-PER-COMMIT-01、SC-PER-COMMIT-02（REQ-20261201-002） | `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` `testPerCommitReview / testMissingCommitDoesNotHideNeighbors` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11） | 定位由 `#docView [data-report-*]` / `[data-report-tips]` 改为 `#reportSummary [data-summary-*]` / `[data-summary-tips]`；去掉「切到代码检视页签」的点击与等待，生成后回到基本信息再读摘要区。断言内容不变。 | 绿 |
| SC-01、SC-04（BUG-20261124-001） | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` `testAnalysisFileModified / testMissingBaselineNotice` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11） | 定位由 `#docView [data-report-*]` / `[data-report-tips]` 改为 `#reportSummary [data-summary-*]` / `[data-summary-tips]`；去掉「切到代码检视页签」的点击与等待，生成后回到基本信息再读摘要区。断言内容不变。 文件补充导入 `expect` 只用于等待就绪信号。 | 绿 |
| 全部 6 例（公共装配函数被改）（REQ-20261125-002） | `scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` `testExistingOutsideCaseClassification 等 6 个` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11） | 只改公共装配函数里的定位与就绪等待（同上），断言不动。 | 6 例全红，与本单无关：基线同样全红（上报被用例保护拦下） |
| SC-01、SC-02（BUG-20261127-003） | `scripts/tests/ui/requirements/coverage-copy-align-bug-20261127-003.test.mjs` `testCoverageHeadButtonsAlignRight / testCopyStaysRightWithoutUncoveredRows` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；只有覆盖率报告时仍显示（EXPECT-16） | 去掉「切到代码检视页签」，改为等摘要区里的覆盖率表；复制按钮定位迁到摘要区。 | 红：现状下摘要区不显示只有覆盖率报告的条目，待 EXPECT-16 实现 |
| SC-01、SC-02、SC-G1、SC-03（BUG-20261126-009） | `scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs` `testCopyCarriesItemInfoAndNote / testCopyCarriesCurrentItemAfterSwitch / testEmptyReportKeepsClipboard / testCopyFailureKeepsClipboardAndRetryCopiesFullContent` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；只有覆盖率报告时仍显示（EXPECT-16） | 公共函数 `f_showCoverage` 去掉「切到代码检视页签」，改为等摘要区里该条目自己的报告；复制按钮定位迁到摘要区。 | 红：同上，待 EXPECT-16 实现 |
| SC-01 到 SC-07（REQ-20261124-006） | `scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs` `testViewUncoveredSource / testUnavailableSource / testUnsafeSource / testSourceLoadingAndClose / testSourceTimeoutAndRetry / testLatestSourceSelectionWins / testUncoveredSourceLocaleAndEmptyReport` | 报告从「代码检视」页签改到基本信息摘要区显示（EXPECT-11）；只有覆盖率报告时仍显示（EXPECT-16） | 两处「切到代码检视页签」去掉，改为等摘要区里的覆盖率表；「查看代码」入口与报告块的定位迁到摘要区。 | 红：同上，待 EXPECT-16 实现 |
| SC-REQ-TABSROW-02 页签集合顺序与条件显隐（REQ-20261107-002） | `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` `test_SC_REQ_TABSROW_02_页签集合顺序与条件显隐` | 去掉代码检视页签（EXPECT-11） | 期望的页签序列去掉 `coverage`，其余顺序断言不变。 | 红：页签仍在 |
| SC-REQ-TAB-05 页签序列与文案规则（REQ-20261007-001、BUG-20261102-007） | `scripts/tests/ui/requirements/requirements-tab-restore.test.mjs` `test_SC_REQ_TAB_05_页签序列与文案规则` | 去掉代码检视页签（EXPECT-11） | 期望的页签序列去掉 `coverage`；原「coverage 页签文案为代码检视」改为「没有 coverage 页签」。 | 红：页签仍在 |
| SC-DEMO-TAB-01/02 与 COV-DEMO-TAB-01（REQ-20261107-003） | `scripts/tests/ui/requirements/req-ui-demo-embed-tab.test.mjs` `test_SC_DEMO_TAB_01_02_页签按演示文件显隐且紧邻说明 等` | 去掉代码检视页签（EXPECT-11） | 五处页签序列期望去掉末尾的 `coverage`，其余不变。 | 红：页签仍在 |

没有被删除的测试文件或整条用例。随页签取消的断言（「切到代码检视页签」「页签里的空态指引」「摘要区与页签逐行一致」「未生成时摘要区提供入口」）都在上表写明了替代验证。

**运行命令与结果（2026-12-02，本条目工作区）**

- 本单用例：`node --test scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs` → 9 例全红，均为 ERR_ASSERTION。
- lint：`npx eslint scripts/tests/ui/requirements/*.test.mjs` → 0 错误 0 警告（注意：要按目录通配的形式跑；逐个文件传路径时项目规则会把测试文件误判为生产文件而报错）。
- 修订后的既有文件：`per-commit-req-20261201-002`（2/2 绿）、`test-changes-bug-20261124-001`（6/6 绿）、`case-count-consistency-bug-20261126-001`（6/6 绿）、`coverage-report-date-req-20261110-001`（4/4 绿）、`item-report`（1/2）、`retire-batch-settings-req-20261124-004`（6/8）、`req-detail-testcase`（9/10）、`requirements-detail`（15/18；其中 SC-09、SC-15 修订前就红，原因是讨论模块已删除，与本单无关）、`drawer-tabs-row`（6/7）、`requirements-tab-restore`（4/5）、`req-ui-demo-embed-tab`（6/8）、`tests-row-timeline-bug-20261201-005`（0/3）、`coverage-copy-align-bug-20261127-003`（0/2，修订前 2/2 绿）、`copy-item-info-bug-20261126-009`（0/4，修订前 4/4 绿）、`uncovered-source-req-20261124-006`（0/7，修订前 7/7 绿）、`test-change-details-req-20261125-002`（0/6，修订前同样全红）。
- 这些红灯是预期中的：开发实现对应预期行为后转绿。后三个「只有覆盖率报告」的文件要等 EXPECT-16 实现才转绿——现状下摘要区不显示这类条目，以前靠页签看。

**未覆盖范围**

- EXPECT-03 只对测试文件行做了几何断言；配置 / 公开接口 / 需求说明文档的文件行走同一个渲染函数，没有单独量尺寸。
- EXPECT-17 的「有旧报告时失败仍显示旧报告」没有专用用例。
- EXPECT-15 里「基本信息按钮始终可用」只验证了待测试条目（按钮本来就只在待测试条目出现），没有扩展到其他状态。

## 具体用例

### EXPECT-01 弹层尺寸放宽 10%

- **前置环境**：任意条目已生成代码检视报告，四个分类（配置变更、测试用例变更、公开接口变更、需求说明文档变更）里至少一个有文件。
- **操作**：在基本信息「代码检视报告摘要」里点任一分类的「详情」，打开「变更明细」弹层。
- **预期结果**：弹层最大宽度为 1188 像素（原 1080），高度为视口高度的 79%（原 72%），弹层四边都不超出浏览器视口。

#### 正常流程

##### SC-BUG-005-01

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testDialogSize"}
```

### EXPECT-02 宽屏下左栏约占四成

- **前置环境**：同 EXPECT-01，浏览器视口宽度大于 640 像素。
- **操作**：打开「变更明细」弹层。
- **预期结果**：左栏（提交与文件清单）宽度约占左右两栏总宽的 40%（原三分之一），右栏约占 60%。

#### 正常流程

##### SC-BUG-005-02

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testWideLayoutFileRows"}
```

### EXPECT-03 文件行分两行显示

- **前置环境**：弹层左栏里有文件行（按提交逐笔展示的新报告）。
- **操作**：查看左栏的文件行。
- **预期结果**：第一行是文件名（左）和状态标记（新增 / 修改 / 删除，右）；第二行是计数——测试文件显示用例计数与行计数两组，其他文件显示它们原有的一组计数；每个计数组（数字和单位）始终在同一行，不再逐个数字折成竖排。

#### 正常流程

##### SC-BUG-005-02

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testWideLayoutFileRows"}
```

### EXPECT-04 窄屏下计数组不拆开

- **前置环境**：浏览器视口宽度不超过 640 像素。
- **操作**：打开「变更明细」弹层查看文件行。
- **预期结果**：弹层四边不超出视口；文件名与右侧状态标记仍在第一行；计数组之间允许换行，但每个计数组自身不拆行。

#### 正常流程

##### SC-BUG-005-03

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testNarrowLayoutKeepsCountGroups"}
```

### EXPECT-05 弹层只列有实际变更的提交

- **前置环境**：本单关联提交里，有的提交改了当前分类的文件，有的没改。
- **操作**：打开任一分类的「详情」。
- **预期结果**：左栏只列出在当前分类下有文件的提交（按提交短编号、从旧到新）；没有文件的提交不出现，也不再出现展开后写「无变更」的提交行；默认展开并选中第一笔有文件的提交。

#### 正常流程

##### SC-BUG-005-04

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testTimelineListsOnlyCommitsWithFiles"}
```

### EXPECT-06 只改用例登记文档的提交不列入

- **前置环境**：一笔关联提交只改了条目目录的 test-cases.md 或 testcase.md。
- **操作**：打开四个分类的「详情」。
- **预期结果**：这笔提交不出现在任何弹层里（用例登记的变化按用例口径统计，不算某一类文件变更）。

#### 正常流程

##### SC-BUG-005-04

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testTimelineListsOnlyCommitsWithFiles"}
```

### EXPECT-07 只改其它代码的提交不列入

- **前置环境**：一笔关联提交只改了既不属于配置、测试、公开接口，也不属于需求说明文档的代码。
- **操作**：打开四个分类的「详情」。
- **预期结果**：这笔提交不出现在任何弹层里。

#### 正常流程

##### SC-BUG-005-05

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testOtherCodeAndUnchangedExportsStayOut"}
```

### EXPECT-08 入口脚本改了但导出面未变的提交不列入接口弹层

- **前置环境**：一笔关联提交改了 package.json 入口清单里的脚本，但文件对外的导出没有增、删、改。
- **操作**：打开「公开接口变更」的「详情」。
- **预期结果**：这笔提交不出现在公开接口弹层里。

#### 正常流程

##### SC-BUG-005-05

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testOtherCodeAndUnchangedExportsStayOut"}
```

### EXPECT-09 分类下没有提交时显示「本分类无变更」

- **前置环境**：当前分类下没有任何一笔符合条件的提交。
- **操作**：点该分类的「详情」。
- **预期结果**：左栏显示「本分类无变更」，没有提交行和文件行；右栏显示「左侧暂无变更项」；摘要行照旧保留「详情」按钮和原有计数。

#### 正常流程

##### SC-BUG-005-04

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testTimelineListsOnlyCommitsWithFiles"}
```

### EXPECT-10 新文案中英文同步

- **前置环境**：界面语言切换为英文。
- **操作**：打开没有提交的分类的「详情」。
- **预期结果**：左栏显示「本分类无变更」的英文译文 No changes in this category。

#### 正常流程

##### SC-BUG-005-04

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testTimelineListsOnlyCommitsWithFiles"}
```

### EXPECT-11 去掉「代码检视」页签

- **前置环境**：任意条目，打开详情。
- **操作**：查看详情页的页签行。
- **预期结果**：页签里没有「代码检视」；检视报告（生成时间、关键代码变更、测试用例覆盖率两块）只在基本信息页签底部的「代码检视报告摘要」区显示；其余页签（基本信息、说明、设计、测试用例、自测报告等）不受影响。

#### 正常流程

##### SC-BUG-005-06

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testNoReviewTabAndStayOnInfo"}
```

### EXPECT-12 生成后留在基本信息并就地刷新

- **前置环境**：待测试条目，停在基本信息。
- **操作**：点基本信息的「代码检视」按钮；或已有报告时点摘要区里的「代码检视」按钮。
- **预期结果**：生成期间按钮显示「检视中…」并禁用；生成完成后仍停在基本信息，不切换页签，摘要区就地显示最新报告。

#### 正常流程

##### SC-BUG-005-06

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testNoReviewTabAndStayOnInfo"}
```

### EXPECT-13 旧浏览快照停在已删除页签时回落基本信息

- **前置环境**：浏览器里保存的浏览快照停在该条目的「代码检视」页签。
- **操作**：刷新页面恢复详情。
- **预期结果**：回落到基本信息页签，不显示「代码检视」页签；恢复过程不修改条目、不触发生成。

#### 正常流程

##### SC-BUG-005-07

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testStaleCoverageSnapshotFallsBackToInfo"}
```

### EXPECT-14 已有报告时进入详情直接显示、不触发生成

- **前置环境**：条目目录已有检视报告（dev-changes.md 或 coverage-report.md 至少一份）。
- **操作**：打开该条目详情。
- **预期结果**：摘要区自动读取并显示已有报告；期间不调用生成接口、不改写报告文件。

#### 异常与恢复

##### SC-BUG-005-08

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testSummaryHiddenWithoutReport"}
```

### EXPECT-15 没有任何报告时不显示摘要区

- **前置环境**：条目目录既没有 dev-changes.md 也没有 coverage-report.md。
- **操作**：打开该条目详情；再点基本信息的「代码检视」按钮。
- **预期结果**：进入详情时摘要区整体不显示（没有标题、「尚未生成」说明和摘要区按钮），读取落定前后都不闪现；基本信息里原有的「代码检视」按钮照常可用；点按钮才生成，完成后摘要区出现并显示报告。

#### 异常与恢复

##### SC-BUG-005-08

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testSummaryHiddenWithoutReport"}
```

### EXPECT-16 只有覆盖率报告时照常显示

- **前置环境**：条目目录有 coverage-report.md、没有 dev-changes.md（例如非 Git 项目，代码变更分析被跳过）。
- **操作**：打开该条目详情。
- **预期结果**：摘要区显示；「测试用例覆盖率」一块渲染出报告；「关键代码变更」一块显示既有说明「尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。」。

#### 正常流程

##### SC-BUG-005-09

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testSummaryShowsWhenOnlyCoverageReport"}
```

### EXPECT-17 生成失败时的反馈与恢复

- **前置环境**：待测试条目，生成接口返回错误。
- **操作**：点基本信息的「代码检视」。
- **预期结果**：页面提示「生成失败」并带上原因；仍停在基本信息；摘要区保持原状（之前没有报告就仍不显示，有旧报告则继续显示旧报告）；按钮恢复为「代码检视」可再次点击；生成请求整体失败时不产生报告文件。撤销故障后重试成功，摘要区显示报告且报告落盘。

#### 异常与恢复

##### SC-BUG-005-08

- 类型：本轮新增的可执行黑盒用例（登记引用）。
- 输入、操作与预期：与上方预期行为一致；逐步输入、断言与诊断见用例文件里该用例的注释。
- 运行命令：`node --test scripts/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs`
- 当前结果：红灯，`node:assert` 断言失败（ERR_ASSERTION），不是超时或加载错误。

```code-ref-js
{"path": "scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs", "method": "testSummaryHiddenWithoutReport"}
```

- 间接覆盖与未覆盖说明：失败前没有报告、失败后重试成功的路径由 SC-BUG-005-08 直接断言；「有旧报告时失败仍显示旧报告」这一半没有专用用例（需要先有报告再让生成接口失败，本轮未单独构造），记为未覆盖。

## 本轮修订（2026-12-03 重新分析）

上一轮经 return-analysis 退回的两处用例缺陷已修订（实现未改动，仍在停放工作区现场）：

| 用例 | 文件 / 方法 | 缺陷 | 修订 |
| --- | --- | --- | --- |
| SC-BUG-005-04（等）共用关闭弹层 helper | `scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs` `f_closeTips` | EN 界面下关闭按钮 aria-label「关闭」被翻译层改为 "Close"，`getByRole(name: '关闭')` 定位超时 | 改按 `.case-tips-overlay .icon-btn.close` 类名定位，不依赖界面语言 |
| SC-BUG-005-08 | 同文件 `testSummaryHiddenWithoutReport` | 关闭详情抽屉断言 `toBeHidden(#drawer)` 与抽屉常驻栅格实现相悖（探针实测抽屉元素始终可见、宽 884px 不变） | 改为 `#drawer h2`（抽屉标题）关闭后 `toHaveCount(0)`，与 drawer-tabs-row 既有口径一致 |

修订后本单 9 条用例在停放工作区现场全部通过（9 pass / 0 fail，2026-12-03 实测）。
