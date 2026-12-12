# 测试用例 — REQ-20261211-008 代码检视报告摘要中要显示关键代码变更和用例执行情况

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本条目为界面展示层新行为，红灯 = 断言尚不存在的 OK 显示 / 执行情况状态行。

## 用例统计

- **总数**：登记用例 6 例（全部为本单新行为的红灯用例，集中在 1 个文件）；另有 2 个护栏用例（免检条件不满足时维持计数）随同一文件执行、当前已绿，按护栏口径不登记、不占编号。
- **登记用例分布**（文件均为 `scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs`，下称「本单用例文件」）：

| 规格 | 用例（SC 编号 · 方法） | 数量 | 当前结果 |
| --- | --- | --- | --- |
| SPEC-01 配置变更行无记录显示 OK | SC-01 `testSummaryShowsOkWhenNothingToReview` | 1 | 红（预期） |
| SPEC-02 测试用例变更行满足免检条件显示 OK | SC-02 `testTestsRowOkWhenAllNewFilesAcrossCommits` | 1 | 红（预期） |
| SPEC-03 公开接口变更行无记录显示 OK | SC-01（与 SPEC-01 同用例，兼及接口行断言） | 1 | 红（预期） |
| SPEC-04 用例执行情况状态行（通过 / 跳过） | SC-03 `testExecutionStatusOkWhenAllCasesPass`、SC-04 `testExecutionStatusSkippedShownWithOk` | 2 | 红（预期） |
| SPEC-05 未全过 / 缺席与数据不足的执行情况展示 | SC-05 `testExecutionStatusNotOkWhenCasesFail`、SC-06 `testExecutionStatusNotOkWhenCaseAbsent` | 2 | 红（预期） |
| SPEC-06 OK 展示不改变既有行为 | SC-01（同一用例兼及详情入口与文档行断言） | 1 | 红（预期） |

> 交回分析轮注（run-20261212-103502）：上表「当前结果」为第一轮分析（实现前）的预期红灯口径；开发实现已停放在本条目工作区（`scripts/web/app.js` + `scripts/web/i18n.js`），登记用例 SC-01～SC-06 与护栏用例复跑均绿，见下方执行记录末条。第一轮登记的 code-ref-js 引用块保持原文未动。

- **未覆盖范围**（如实注明，不虚构）：取消用例（`failureType: 'testAborted'` → 「取消 C」段）与「用例统计节无法解析 / 用例总数为 0 时不显示状态行」（SPEC-05 的 unknown 分支）暂无专用用例，开发实现时按 design.md 纯函数口径补齐；其余未涉及维度（无覆盖率报告时的空态等）均为既有行为，不在本单范围。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `ui/` 分区——经 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`，内部以 `atb serve` 启动并经真实浏览器进入首页）装配；helper 链为 `i_openReqBoard → i_boardData / i_item`（装配）与 `i_lane / i_openItem`（`scripts/tests/lib/req-selectors.mjs`，页面操作）；环境边界只在 Node 测试命令边界 `litenvi-node/lite-cmd-mgr` 的 `node --test` 钩子供应原始 TAP，不 Mock 自研业务、不预置报告内容。
- **用例影响（既有用例修订清单）**：本单规格改变空分类摘要行的可见文字，下列既有用例按「修订依据」逐项修订后随本轮执行；修订后红灯的（断言本单新行为）将随开发实现转绿，绿灯的保持既有守护意图。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261203-009 SC-01 基线可用时测试行显示文件数与登记用例总数 | `report-summary-case-count-bug-20261203-009.test.mjs` `testTestsRowShowsFileAndCaseCounts` | SPEC-01/02：夹具改为两笔测试触达（含修改）避开免检替换；配置行无记录的对照断言翻转为 OK | 行内计数「修改 1 → 修改 2」；配置行「全 0 计数 → OK」 | 修改（夹具 + 断言）：保留「文件口径 + 登记口径」守护意图，配置行对照随新规格翻转 | `node --test scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs`（1 红 2 绿，红灯在配置行 OK 新预期） |
| BUG-20261203-009 SC-02 缺开发基线时测试行不显示文件计数并保留用例总数 | 同上文件 `testTestsRowMissingBaseline` | SPEC-02：夹具两笔触达避开免检替换 | 行内计数「文件新增 1 · 修改 0 → 文件新增 1 · 修改 1」 | 修改（夹具 + 断言） | 同上（绿） |
| BUG-20261203-009 SC-03 无登记用例总数时测试行省略用例段 | 同上文件 `testTestsRowOmitsCaseCountWithoutData` | SPEC-02：两态夹具均避开免检替换（新报告两笔触达；旧报告聚合文件一新增一修改） | 行内计数随夹具变化 | 修改（夹具 + 断言） | 同上（绿） |
| BUG-20261202-033 SC-02 测试行描述与其他三行同模板 | `report-summary-copy-bug-20261202-033.test.mjs` `testTestsRowTemplateUniform` | SPEC-01/02：夹具两笔触达；配置行对照断言翻转为 OK | 行内计数「修改 1 → 修改 2」；配置行「全 0 计数 → OK」 | 修改（夹具 + 断言） | `node --test scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs`（1 红 3 绿，红灯在配置行 OK 新预期） |
| BUG-20261202-033 SC-03 历史条目测试行不再出现无法准确区分说明 | 同上文件 `testTestsRowHistoricalNoAiScope` | SPEC-02：夹具两笔触达避开免检替换 | 行内计数「文件新增 1 · 修改 0 → 文件新增 1 · 修改 1」 | 修改（夹具 + 断言） | 同上（绿） |
| BUG-20261126-001 SC-05 无登记引用时页面在原位置说明原因 | `case-count-consistency-bug-20261126-001.test.mjs` `test_SC_05_无登记引用时页面在原位置说明原因` | SPEC-02：新增第二笔关联提交（`f_reviseExtraTest`）避开免检替换 | 行内计数「文件新增 1 · 修改 0 → 文件新增 1 · 修改 1」 | 修改（夹具 + 断言） | `node --test scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs`（6 绿） |
| BUG-20261126-001 SC-06 失效登记引用时页面注明个数与方法名 | 同上文件 `test_SC_06_失效登记引用时页面注明个数与方法名` | SPEC-02：同上 | 同上 | 修改（夹具 + 断言） | 同上（6 绿） |
| BUG-20261201-005 SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 | `tests-row-timeline-bug-20261201-005.test.mjs` `testTestsRowReadsPerCommit`（预期 8） | SPEC-01：空配置分类的行文字断言「全 0 计数 → OK」；文档行维持「无变更」 | 空分类断言随新规格翻转 | 修改（断言） | `node --test scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs`（1 红 2 绿，红灯在配置行 OK 新预期） |
| REQ-20261031-001 SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（交回分析轮补登记） | `item-report.test.mjs` `testItemReportGeneration`（预期 3 内第 170 行断言） | SPEC-02 条件①：夹具四项测试触达（demo.test.mjs 修改、extra.test.mjs 新增、muted-helper.mjs 修改、gone-helper.mjs 删除）发生在同一笔 feat 提交——逐笔检视数据里触达测试文件的提交只有 1 笔（一次合入记录），满足免检条件 | 行内计数「测试用例变更 · 文件新增 1 · 修改 2 · 删除 1 · 已登记用例共 1 条」→「测试用例变更 · OK · 已登记用例共 1 条」；登记用例总数段保留；文件净状态计数（新增 1/修改 2/删除 1）改由同用例测试弹层文件行状态标记核对，守护意图不变 | 修改（断言文字随免检规格更新为 OK 口径）：原「核查无影响」判定有误（开发交回分析 run-20261212-952 实测命中 SPEC-02 条件①），属规格影响用例的正当修订；同文件第 151 行统计行断言不受波及——执行情况状态行改用独立标记类 report-exec-line，修订前复跑仅第 170 行一处红灯 | `node --test scripts/tests/ui/requirements/item-report.test.mjs`（修订前 1 红 1 绿；修订后 2 绿） |
| （核查无影响）BUG-20261201-005 SC-BUG-05-02/03、REQ-20261031-001 SC-ITEM-REPORT-02、REQ-20261201-002 per-commit 等 | 同各文件 | 各分类均有记录或断言不涉及行内计数文字（SC-ITEM-REPORT-01 已单列为受影响行），不受免检替换影响 | 无 | 保留 | `node --test scripts/tests/ui/requirements/item-report.test.mjs scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs`（修订后抽验绿） |

- **本轮执行记录**：
  - `node --test scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs` → 8 用例：登记的 SC-01～SC-06 全部红灯（未实现行为导致的有效断言红灯：OK 文案不存在 / 状态行数量 0 ≠ 1），2 个护栏绿灯。
  - 修订后的四个既有文件按上表命令执行：009 → 1 红 2 绿；033 → 1 红 3 绿；126-001 → 6 绿；201-005 → 1 红 2 绿（红灯均为本单新预期，随实现转绿）。
  - `npx eslint <上述全部触碰文件>` → 0 错误 0 警告。
  - 交回分析轮（run-20261212-103502，实现已停放在工作区）：修订前复跑 `node --test scripts/tests/ui/requirements/item-report.test.mjs` → 1 红 1 绿，红灯即第 170 行断言（实收「测试用例变更 · OK · 已登记用例共 1 条」，为 SPEC-02 条件①的新行为，与开发交回说明 run-20261212-952 一致）；按上表修订断言后复跑 → 2 绿；`npx eslint scripts/tests/ui/requirements/item-report.test.mjs` → 0 错误 0 警告。本轮无新增登记用例（既有 code-ref-js 引用块保持第一轮原文），故无红灯用例，收口按 --no-red-tests 如实声明。

## 具体用例

### SPEC-01 配置变更行无记录显示 OK

规格原文：配置变更行无记录显示 OK：摘要「关键代码变更」的「配置变更」行在该分类没有任何触达记录（含 package.json 依赖增删变更）时，行内计数段显示「OK」（整行为「配置变更 · OK」）；有任一配置记录时保持「新增 N · 修改 M · 删除 K」计数显示。

#### 正常流程

##### SC-01 免检分类显示 OK 且文档行与详情入口维持现状

- 对应预期：SPEC-01（并兼及 SPEC-03、SPEC-06 的可观察判定，统计只计一次）。
- 前置：历史条目（无认领、无开发开始基线），无登记用例（覆盖率生成按既有规则拒绝，不影响变更报告）；唯一关联提交只新增一个测试文件。
- 真实入口操作：打开条目详情基本信息，点「代码检视」按钮，等生成结束后读摘要区四行与配置行详情弹层。
- 明确预期：配置行为「配置变更 · OK」且不出现「新增 0」；测试行为「测试用例变更 · OK」；公开接口行为「公开接口变更 · OK」；需求说明文档行维持「无变更」且不含 OK；OK 行保留「详情」，空配置分类点开仍是「本分类无变更」。
- 实际文件/方法：`scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs` 的 `testSummaryShowsOkWhenNothingToReview`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testSummaryShowsOkWhenNothingToReview"}
```

#### 异常流程

（配置行有记录时维持计数由 SC-02 预期 2 兼及断言，不重复设例。）

### SPEC-02 测试用例变更行满足免检条件显示 OK

规格原文：测试用例变更行满足免检条件显示 OK：「测试用例变更」行在满足任一条件时把文件计数段换成「OK」（整行为「测试用例变更 · OK」），已登记用例总数段（有登记数据时）保持显示——①逐笔检视数据里触达测试文件的提交只有 1 笔（一次合入记录）；②所有触达的测试文件状态都是「新增」。该分类没有任何触达记录时同样显示 OK；两个条件都不满足（触达测试的提交多于 1 笔且存在修改或删除的测试文件）时保持「文件新增 N · 修改 M · 删除 K」计数显示；旧报告（无逐笔检视数据）仅按条件②的聚合文件状态判定。

#### 正常流程

##### SC-02 测试行两笔全新增提交显示 OK 并保留登记用例段

- 对应预期：SPEC-02 条件②（兼及 SPEC-01 反向、SPEC-03）。
- 前置：登记甲乙两例（`scripts/tests/reg.test.mjs` 的 `caseAlpha` / `caseBeta`）；关联提交两笔各新增一个测试文件、一笔修改 eslint 配置（配置基线随播种提交、不带单号）。
- 真实入口操作：点基本信息「代码检视」，读测试行、配置行、公开接口行。
- 明确预期：测试行「测试用例变更 · OK · 已登记用例共 2 条」且不再出现「文件新增」；配置行「配置变更 · 新增 0 · 修改 1 · 删除 0 · 详情」且不含 OK；公开接口行 OK。
- 实际文件/方法：同上文件的 `testTestsRowOkWhenAllNewFilesAcrossCommits`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testTestsRowOkWhenAllNewFilesAcrossCommits"}
```

#### 异常流程

（条件都不满足时维持计数由本单用例文件的护栏用例 `testTestsRowKeepsCountsWhenModifiedAcrossCommits` 守护；护栏按口径不登记、无引用块。）

### SPEC-03 公开接口变更行无记录显示 OK

规格原文：公开接口变更行无记录显示 OK：「公开接口变更」行在该分类没有任何记录（新增、修改、删除均为 0）时，行内计数段显示「OK」（整行为「公开接口变更 · OK」）；有任一接口记录时保持计数显示。

#### 正常流程

##### SC-07 公开接口行无记录显示 OK（复用 SC-01 同一用例）

- 对应预期：SPEC-03（复用 SC-01 场景——该场景里接口分类无任何触达，断言 3 直接检查接口行 OK 文案与全 0 计数消失）。
- 前置：同 SC-01。
- 真实入口操作：同 SC-01。
- 明确预期：接口行为「公开接口变更 · OK · 详情」且不出现「新增 0」。
- 实际文件/方法：同上文件的 `testSummaryShowsOkWhenNothingToReview`（与 SC-01 同一具名用例，不再重复登记方法）。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testSummaryShowsOkWhenNothingToReview"}
```

#### 异常流程

（接口有记录时维持计数由本单用例文件的护栏用例 `testApiRowKeepsCountsWhenInterfaceChanged` 守护；护栏按口径不登记、无引用块。）

### SPEC-04 用例执行情况状态行

规格原文：用例执行情况状态行：摘要「测试用例覆盖率」块顶部显示一条用例执行情况状态行——覆盖率报告用例统计满足「通过 ≥ 1、失败 0、取消 0、无缺席用例注记」时显示「OK」（「用例执行情况：OK（通过 2）」，有跳过时附「跳过 K」：「用例执行情况：OK（通过 1 · 跳过 1）」）。

#### 正常流程

##### SC-03 全部用例通过时覆盖率块显示执行情况 OK

- 对应预期：SPEC-04 全通过分支。
- 前置：登记甲乙两例且夹具文件就位；Node 测试命令边界返回两例全绿 TAP（退出码 0）。
- 真实入口操作：点基本信息「代码检视」，读覆盖率块。
- 明确预期：覆盖率块恰好一条以「用例执行情况」开头的状态行，文字为「用例执行情况：OK（通过 2）」。
- 实际文件/方法：同上文件的 `testExecutionStatusOkWhenAllCasesPass`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testExecutionStatusOkWhenAllCasesPass"}
```

##### SC-04 存在跳过用例时执行情况 OK 附跳过数

- 对应预期：SPEC-04 跳过附注分支。
- 前置：同 SC-03，但 TAP 为「一通过一跳过」（`ok 2 - 分析用例乙 # SKIP 暂缓执行`）。
- 真实入口操作：同 SC-03。
- 明确预期：状态行为「用例执行情况：OK（通过 1 · 跳过 1）」。
- 实际文件/方法：同上文件的 `testExecutionStatusSkippedShownWithOk`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testExecutionStatusSkippedShownWithOk"}
```

### SPEC-05 未全过 / 缺席与数据不足的执行情况展示

规格原文：不满足通过条件与数据不足时的执行情况展示：存在失败或取消或登记用例缺席运行结果时，状态行按段如实显示并以「通过 N」收尾（如「用例执行情况：失败 1 · 通过 1」「用例执行情况：缺席 1 例 · 通过 1」），不出现「OK」；用例总数为 0（没有可判定的登记用例）或用例统计节无法解析时，不显示该状态行、不用 OK 冒充。

#### 异常流程

##### SC-05 存在失败用例时状态行如实显示且不出现 OK

- 对应预期：SPEC-05 失败分支。
- 前置：登记甲乙两例；TAP 为「一过一败」且退出码 1（报告仍生成——既有口径）。
- 真实入口操作：点基本信息「代码检视」，读覆盖率块状态行。
- 明确预期：状态行文字恰为「用例执行情况：失败 1 · 通过 1」，不含「OK」。
- 实际文件/方法：同上文件的 `testExecutionStatusNotOkWhenCasesFail`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testExecutionStatusNotOkWhenCasesFail"}
```

##### SC-06 登记用例缺席运行结果时状态行显示缺席计数

- 对应预期：SPEC-05 缺席分支。
- 前置：登记甲乙两例；TAP 只含甲例结果行（乙例缺席，报告带缺席注记）。
- 真实入口操作：同 SC-05。
- 明确预期：状态行文字恰为「用例执行情况：缺席 1 例 · 通过 1」，不含「OK」。
- 实际文件/方法：同上文件的 `testExecutionStatusNotOkWhenCaseAbsent`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testExecutionStatusNotOkWhenCaseAbsent"}
```

（豁免专用用例：取消分支与「统计不可解析不显示状态行」分支暂无专用用例——见用例统计「未覆盖范围」，留待实现阶段按 design.md 纯函数口径补齐。）

### SPEC-06 OK 展示不改变既有行为

规格原文：OK 展示不改变既有行为：摘要行显示「OK」只替换计数文字，各行的「详情」入口与逐笔弹层数据保持现状（空分类点开仍显示「本分类无变更」），落盘报告工件（dev-changes.md）与界面数据载荷内容不变；「需求说明文档变更」行不参与 OK 判定、维持现状（有记录显示计数，无记录显示「无变更」）。

#### 正常流程

##### SC-08 OK 展示不改变详情入口与文档行（复用 SC-01 同一用例）

- 对应预期：SPEC-06（复用 SC-01 场景——断言 4 检查文档行「无变更」不含 OK，断言 5 检查 OK 行详情入口与空分类弹层「本分类无变更」）。
- 前置：同 SC-01。
- 真实入口操作：同 SC-01，并点配置行「详情」打开弹层后关闭。
- 明确预期：见 SC-01 预期 4 / 预期 5；落盘 dev-changes.md 内容不受 OK 显示影响（数据层不动由 SC-02 的落盘断言口径延续守护）。
- 实际文件/方法：同上文件的 `testSummaryShowsOkWhenNothingToReview`（与 SC-01 同一具名用例）。

```code-ref-js
{"path": "scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs", "method": "testSummaryShowsOkWhenNothingToReview"}
```
