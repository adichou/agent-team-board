# 测试用例 — BUG-20261201-005

## 用例统计

本轮新增 3 个真实页面黑盒用例，全部登记为本单新行为的红灯用例；没有占位断言，不修改业务源码。预期行为共 16 项，每项都有 code-ref-js 引用：14 项由三个用例直接断言；EXPECT-04-2、EXPECT-05-2 没有专用用例，按「复用已登记红灯用例的引用块」口径引用最接近的用例，并在各自条目下写明实际覆盖到哪里、哪里没覆盖，不把复用引用当作已验证。

本轮复核（第三次进入分析）：三个用例的断言与引用块都没有改动，只调整了本文档的标题层级，让每个 `### EXPECT-编号` 条目与 README 的预期行为一一对应，并补上上述两项的引用。

本轮修订（第四次进入分析，开发实现完成后交回、人工撤单重排）：开发（run-20261201-627 交回分析）指出三处「已确认用例与规格互相矛盾」的用例问题，本轮按交回意见修订了两个可执行用例（SC-BUG-05-02 两处、SC-ITEM-REPORT-01 两处断言，详见「既有用例影响」表中标注「本轮修订」的行）。三个用例的 code-ref-js 引用块原文未变，断言只把写错的改对、没有放宽；修订后工作区内本单三例与受影响的既有用例全部通过（业务实现已在工作区）。

| 预期行为 | 用例 | 实际文件与方法 |
| --- | --- | --- |
| EXPECT-01-1、EXPECT-01-2、EXPECT-01-3、EXPECT-02-4、EXPECT-03-2、EXPECT-03-3、EXPECT-04-1 | SC-BUG-05-01 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testTestsRowReadsPerCommit |
| EXPECT-02-1、EXPECT-02-2、EXPECT-02-3、EXPECT-05-1 | SC-BUG-05-02 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testSummaryRowsFollowPerCommitFiles |
| EXPECT-03-1、EXPECT-03-4、EXPECT-03-5 | SC-BUG-05-03 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testTimelineLeftPanel |

跨组用例只计一次：SC-BUG-05-01 主归 EXPECT-01-1，SC-BUG-05-02 主归 EXPECT-02-1 到 02-3，SC-BUG-05-03 主归 EXPECT-03-1 到 03-5。

未覆盖范围：

- EXPECT-03-1 里的「圆点」「竖线」是纯视觉样式，用例只断言提交顺序与文字，不量像素。
- EXPECT-04-2（旧报告不出错）和 EXPECT-05-2（落盘报告不变）没有专用用例，只有复用引用，见各自条目。

### 入口与环境装配

- 文件分区：`scripts/tests/ui/`（界面用例）。清单入口：`uiTest.startup = scripts/atb.mjs serve`，首页 `http://127.0.0.1:{port}/`。
- helper 链：`i_openReqBoard` → `i_openBoard`（真实执行 `atb serve` 并用浏览器打开首页）→ `i_lane` / `i_openItem` / `i_drawerTab`（切泳道、打开条目、等页签）。虚拟 Agent `i_createMockAgent` 执行真实 CLI `claim` / `show --json` / `report`。
- 环境边界只在两处打桩并清理：覆盖率 `node --test` 命令供应 TAP 输出（`mgr.command('node').t_onRun`，`t.after` 复位）；EXPECT-04-1 用 `mgr.command('git').t_onRun` 让一笔提交的 `diff-tree` 返回 Git 错误。业务数据、Git、报告生成都跑真实逻辑，落在 litenvi 内存卷。
- 依赖：复用项目已锁定的 `litenvi-node 0.1.0`，无新增依赖，无能力缺口。

### 既有用例影响

先读了会打开代码检视「详情」弹层或依赖摘要行文字的全部既有用例（`item-report`、`per-commit-req-20261201-002`、`test-change-details-req-20261125-002`、`test-changes-bug-20261124-001`、`case-count-consistency-bug-20261126-001`、`req-detail-testcase`），逐条核对后：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-ITEM-REPORT-01 一键生成测试报告两块并切页签（REQ-20261031-001） | scripts/tests/ui/requirements/item-report.test.mjs / testItemReportGeneration | EXPECT-02-1、02-3、03-2、03-4、03-5 | 左栏不再有「新增（N）/修改（N）/删除（N）」三组和「新增组默认折叠」；改为按文件行状态标记核对同样的数量（配置 3 个修改；接口 1 新增 1 修改 0 删除；测试 1 新增 2 修改 1 删除），状态标记颜色沿用 ok/mid/warn | 修改。断言数量不减：原 12 条分组/折叠断言改为 11 条状态标记断言（折叠的 2 条按人工确认的「取消折叠、默认只展开第一笔」口径并入 EXPECT-03-2）。右栏、复制、落盘断言原样保留。**本轮修订（开发交回）**：配置弹层与测试弹层的 `[data-split-commit]` 数量断言 `toHaveCount(1)` 改为 `toHaveCount(2)`——夹具有 feat 与「doc: 分析轮补充」两笔带单号提交，第二笔在这两个分类下没有文件，按 EXPECT-03-5 没有文件的提交也要列出；原断言与规格矛盾（同类情形 SC-BUG-05-02 预期 3 断言 2）。改后该用例整条通过，断言未放宽 | `node --test scripts/tests/ui/requirements/item-report.test.mjs` |
| SC-PER-COMMIT-01、SC-PER-COMMIT-02（REQ-20261201-002） | scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs / testPerCommitReview、testMissingCommitDoesNotHideNeighbors | EXPECT-03-1、EXPECT-04-1 | 只断言弹层文字里提交从旧到新、摘要行下方标明读不到的提交、需求说明文档行显示「无变更」；新排法下这三点都成立 | 保留，未改 | `node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` |
| SC-01 到 SC-05 及护栏用例（REQ-20261125-002） | scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs / testCaseDetailsSections 等 | EXPECT-01-3（测试行右栏保留两个分框） | 打开弹层的辅助函数 `f_details` 原先靠展开「新增组」找文件，新排法下要展开提交；第二个分框标题由「代码变更（相对 AI 开发开始）」改为「代码变更（相对上一笔）」（人工确认）。夹具只有一笔提交，相对上一笔与相对开发开始的差异相同，所以用例名单、差异行、提示的断言都不变，只有框标题变 | 修改。三处：辅助函数 `f_details` 改为展开全部收起的提交；常量 `f_CODE_TITLE` 改为新标题（SC-01、SC-05 据此定位第二个框）；SC-04 的复制结果断言里的框标题改用该常量。断言不放宽。注意：该文件在当前 dev 上本来就 6 例全红，原因是夹具在认领后改了认领时已有的用例，被 BUG-20261129 系列加的「用例保护检查」拦在上报那一步（本轮用修改前的文件复跑，同样 6 例全红），与本单无关；因此本轮改的三处只能靠代码检视确认，无法实际跑到 | `node --test scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` |
| SC-01 到 SC-06（BUG-20261124-001）、用例总数一致性用例（BUG-20261126-001） | scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs、case-count-consistency-bug-20261126-001.test.mjs | EXPECT-01-2 | 只断言摘要行上的「用例总数」「AI 开发后变更」文字和落盘 payload，不打开弹层；这些文字本单不变 | 保留，未改 | — |
| 测试报告失败详情弹层（req-detail-testcase） | scripts/tests/ui/requirements/req-detail-testcase.test.mjs | 无 | 用的是同一套 `case-tips` 样式的另一个弹层，与代码检视「详情」无关 | 保留，未改 | — |

### 本轮修订明细（开发交回的三处用例矛盾）

开发在实现完成后交回分析（runtime/dispatch/runs/run-20261201-627/blocked-details.txt），指出三处「已确认用例与规格互相矛盾」的用例问题；本轮逐一核对属实后按交回意见修订，断言只把写错的改对、没有放宽：

| 用例与位置 | 实际文件/方法 | 问题 | 修订 | 修订依据 |
| --- | --- | --- | --- | --- |
| SC-BUG-05-02 预期 3 与预期 4 之间 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testSummaryRowsFollowPerCommitFiles | 预期 3 打开「配置变更」弹层后没有关闭，预期 4 直接点「需求说明文档变更」的「详情」——配置弹层的全屏遮罩挡住点击，等待 30 秒超时，任何实现都过不了这一步 | 预期 3 末尾补一步：点弹层的「关闭」按钮 | 测试装配缺陷；同文件预期 2、5 已有关闭先例，README 界面状态表也要求弹层可正常关闭 |
| SC-BUG-05-02 预期 4 | 同上 | 定位 README 文件行用文件名 `[data-split-file="README.md"]`，而实现与 README「测试定位约定」都写完整路径，必然找不到元素 | 改为按完整路径 `[data-split-file="${f.itemReadme}"]`，与预期 2 定位口径一致 | README「测试定位约定」：「文件按钮的 data-split-file 是文件路径」——约定本身不动，改用例 |
| SC-ITEM-REPORT-01 原 188、261 行 | scripts/tests/ui/requirements/item-report.test.mjs / testItemReportGeneration | 配置、测试两个弹层断言 `[data-split-commit]` 数量为 1，但夹具有 feat 与「doc: 分析轮补充」两笔带单号提交，第二笔在这两个分类下没有文件——与 EXPECT-03-5「没有文件的提交也列出」矛盾（同类情形 SC-BUG-05-02 预期 3 断言的是 2） | 两处 `toHaveCount(1)` 改为 `toHaveCount(2)`，断言说明同步改写 | EXPECT-03-5；开发交回前已用临时副本验证改后该用例整条通过 |

### 运行命令与当前结果

（以下为 2026-12-01 本轮分析在条目工作区的实跑结果；开发实现已在工作区。）

- lint：`npx eslint scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs scripts/tests/ui/requirements/item-report.test.mjs --max-warnings 0` → 0 错误 0 警告。
- 本单三个用例：`node --test scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` → 3 pass / 0 fail。
  - 首轮分析（页面还没改时）的红灯证据保留：3 例全红，且都红在 node:assert 的有效断言上——SC-BUG-05-01 红在测试行仍是「新增 0 · 修改 0 · 删除 0」；SC-BUG-05-02 红在公开接口行仍按接口数显示「新增 2」；SC-BUG-05-03 红在弹层左栏没有 `[data-split-commit]` 提交条目。
  - 本轮修订前：SC-BUG-05-01、SC-BUG-05-03 绿；SC-BUG-05-02 红在预期 4 被配置弹层遮罩挡住 30 秒超时（装配问题，不是有效断言红灯），即上表第 1、2 行。
- 受影响既有用例（本轮在工作区实跑）：
  - `node --test scripts/tests/ui/requirements/item-report.test.mjs` → 2 pass / 0 fail。修订前 SC-ITEM-REPORT-01 红在 `toHaveCount(1)`（实际 2，断言与 EXPECT-03-5 矛盾），SC-ITEM-REPORT-02 一直绿。
  - `node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` → 2 pass / 0 fail。
  - REQ-20261125-002 的测试文件仍 6 例全红，红在夹具上报被「用例保护检查」拦下（与本单无关的既有问题，未修改的同一文件在主仓 dev 复跑同样全红，本轮复跑确认）；上一轮对该文件的三处修订（f_details 展开提交、f_CODE_TITLE 新标题、SC-04 复制断言）仍无法实际跑到。

## 具体用例

以下每项预期行为的文字与 README「预期行为」节对应条目逐字一致（直接复制，未改写）。每个 `### EXPECT-编号` 条目对应 README 的一项预期行为；条目下的引用块指向验证它的用例。本轮修订只动了 SC-BUG-05-02 的两处操作步骤（补关闭弹层、README 文件行改按完整路径定位）和 SC-ITEM-REPORT-01 的两处数量断言（见「本轮修订明细」），三个用例的 code-ref-js 引用块原文与领取时记录一致。

## 正常流程

### EXPECT-01-1 测试用例变更行改读逐笔数据

- **EXPECT-01-1 测试用例变更行改读逐笔数据。** 前置：新报告，开发基线可用，聚合的测试变更为空，逐笔数据里有测试文件变更。操作：打开条目详情并点「代码检视」。预期：「测试用例变更」行的新增 / 修改 / 删除按逐笔数据显示（每笔提交里的每个测试文件各算一次），不再显示三个 0；行尾有「详情」按钮；点开后左栏能选到该笔提交下的该测试文件，右栏显示这一笔的行级差异。

SC-BUG-05-01（主用例）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

### EXPECT-01-2 用例计数不变

- **EXPECT-01-2 用例计数不变。** 前置：同 EXPECT-01-1。操作：查看「测试用例变更」行。预期：「用例总数 N」与「AI 开发后变更：新增 a · 修改 b · 删除 c」仍按登记口径显示，数字与修复前相同；用例计数不因为改读逐笔而变化。

SC-BUG-05-01（随 SC-BUG-05-01 的预期 6 一并断言）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

说明：这一项单独看是现有行为（现在就显示用例总数与 AI 开发后变更），所以不单独登记引用；它随 SC-BUG-05-01 的预期 6 一起断言，防止改读逐笔后用例计数被文件数替代。

### EXPECT-01-3 测试行右栏保留两个分框

- **EXPECT-01-3 测试行右栏保留两个分框。** 前置：新报告，逐笔数据里某笔提交改了测试文件。操作：点「测试用例变更」的「详情」，选该笔提交下的测试文件。预期：右栏分两个带标题的框，顺序为先「用例明细」后「代码变更（相对上一笔）」；用例明细列出这一笔相对上一笔的新增 / 修改 / 删除 / 未改的用例名，用例之外的代码有变更时保留原有提示；第二个框只放这一笔的逐行代码差异；两框内容都以同一笔提交为准，不混入其他提交；复制结果按界面顺序带两个框的标题。

SC-BUG-05-01（主用例，预期 4b、5b）与 SC-BUG-05-02（随 SC-BUG-05-02 的预期 5 一并断言复制结果）。

修订的其他条目用例：REQ-20261125-002 的 SC-01、SC-05 用新标题定位第二个框，SC-04 断言复制结果带新标题（见「既有用例影响」）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testSummaryRowsFollowPerCommitFiles"}
```

说明：SC-BUG-05-01 断言右栏两个 region 的 aria-label 顺序、用例明细只列这一笔的用例名且不含代码、代码框只含逐行差异、切到另一笔后用例明细随之切换；SC-BUG-05-02 断言复制结果带分类名、文件路径与这一笔提交编号。「用例外代码有变更」提示和「修改（标题未变）」标签在新增 / 删除场景里不出现，由 REQ-20261125-002 的护栏用例与 SC-01 验证（该文件当前因与本单无关的原因全红，见影响表）。未覆盖：三框以上的长用例名单截断、非 JS 测试文件（逐笔数据里不带用例信息）的用例明细显示。

### EXPECT-02-1 配置行按逐笔文件计数

- **EXPECT-02-1 配置行按逐笔文件计数。** 前置：新报告，某笔提交改了配置文件（如 eslint.config.mjs）或 package.json 依赖。操作：查看「配置变更」行并点「详情」。预期：行上的新增 / 修改 / 删除等于弹层里配置文件行按状态标记分组的数量；package.json 的依赖明细仍可在弹层中查看。

SC-BUG-05-02（主用例）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testSummaryRowsFollowPerCommitFiles"}
```

### EXPECT-02-2 需求说明文档行按逐笔文件计数

- **EXPECT-02-2 需求说明文档行按逐笔文件计数。** 前置：新报告，某笔提交改了条目 README。操作：查看「需求说明文档变更」行并点「详情」。预期：行上的新增 / 修改 / 删除等于弹层里文档文件行按状态标记分组的数量。

SC-BUG-05-02（主用例）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testSummaryRowsFollowPerCommitFiles"}
```

### EXPECT-02-3 公开接口行改按文件计数

- **EXPECT-02-3 公开接口行改按文件计数。** 前置：新报告，某笔提交在一个生产文件里新增了 2 个导出。操作：查看「公开接口变更」行并点「详情」。预期：行上显示「新增 1 · 修改 0 · 删除 0」（按文件数，不再按接口数）；弹层里该文件行仍显示「新增 2」这类接口数。

SC-BUG-05-02（主用例）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testSummaryRowsFollowPerCommitFiles"}
```

### EXPECT-02-4 空分类仍可打开

- **EXPECT-02-4 空分类仍可打开。** 前置：新报告，某个分类在该单的提交里没有任何文件。操作：查看该分类行并点「详情」。预期：「详情」按钮仍显示，行上计数为新增 0 · 修改 0 · 删除 0（需求说明文档行沿用「无变更」字样）；点开后弹层显示「无变更」，不出错。

SC-BUG-05-01（随 SC-BUG-05-01 的预期 8 一并断言）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

说明：随 SC-BUG-05-01 的预期 8 断言：配置行与需求说明文档行都保留「详情」，弹层显示「无变更」且没有文件行。

### EXPECT-03-1 左栏按提交时间线排列

- **EXPECT-03-1 左栏按提交时间线排列。** 前置：新报告，某分类涉及三笔提交。操作：点该分类「详情」。预期：左栏从旧到新列出本单的每一笔提交，每笔一个圆点，圆点之间有竖线，圆点右侧是「短编号 提交主题」；四个分类的左栏用同一种排法。

SC-BUG-05-03（主用例；圆点与竖线是纯视觉，未断言）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTimelineLeftPanel"}
```

### EXPECT-03-2 展开提交看目录和文件

- **EXPECT-03-2 展开提交看目录和文件。** 前置：同 EXPECT-03-1。操作：点提交行或它左侧的箭头。预期：该笔提交展开 / 收起；展开后按「目录 → 文件」两级显示，目录也可收起；文件行最右侧显示状态标记（新增 / 修改 / 删除）。默认只展开时间线中的第一笔，其余提交默认收起，新增文件的提交也一样，不再有「新增组默认折叠」。

SC-BUG-05-01 与 SC-BUG-05-03（随 SC-BUG-05-01 的预期 5 展开第二笔、SC-BUG-05-03 的预期 3 收起一并断言；与 EXPECT-03-3 共用同一用例）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

### EXPECT-03-3 点文件看这一笔的差异

- **EXPECT-03-3 点文件看这一笔的差异。** 前置：已展开一笔提交。操作：点该笔下的某个文件。预期：右栏切换为该文件在这一笔提交里的差异，右栏头部带这笔提交的短编号；当前选中的提交行高亮，同一时间只有一个文件处于选中态。

SC-BUG-05-01（随 SC-BUG-05-01（预期 4、5）断言）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

### EXPECT-03-4 状态标记与摘要行同源

- **EXPECT-03-4 状态标记与摘要行同源。** 前置：同 EXPECT-03-2。操作：数弹层里各状态标记的文件行数，再与摘要行对照。预期：三种状态的文件行数量分别等于摘要行的新增 / 修改 / 删除三个数字。

SC-BUG-05-03（主用例，预期 4）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTimelineLeftPanel"}
```

## 异常流程

### EXPECT-03-5 没有文件的提交仍列出

- **EXPECT-03-5 没有文件的提交仍列出。** 前置：新报告，某分类只涉及三笔提交中的一笔。操作：点该分类「详情」并展开另外两笔。预期：三笔提交都列在左栏；展开没有文件的那笔显示「无变更」；默认只展开一笔——第一笔有文件时展开第一笔，第一笔没有文件时改为展开第一笔有文件的提交；默认选中的是这一笔，右栏显示它的第一个文件。

SC-BUG-05-03（主用例，预期 2、3）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTimelineLeftPanel"}
```

### EXPECT-04-1 读不到的提交如实标明

- **EXPECT-04-1 读不到的提交如实标明。** 前置：新报告，其中一笔提交的文件清单读取失败。操作：查看代码检视页并打开任一分类「详情」。预期：摘要行下方照旧显示「无法读取 短编号 提交主题」，其余提交在左栏仍可点选；弹层不出错。

SC-BUG-05-01（随 SC-BUG-05-01 的预期 3、7 一并断言）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```

说明：随 SC-BUG-05-01 的预期 3、7 断言：读不到的第三笔不进左栏，摘要行下方出现「无法读取 短编号」。既有用例 SC-PER-COMMIT-02（REQ-20261201-002）已覆盖摘要行下方的提示，本轮不重复登记。

## 不可改变的行为

### EXPECT-04-2 旧报告不出错

- **EXPECT-04-2 旧报告不出错。** 前置：报告没有逐笔数据（REQ-20261201-002 之前生成的报告）。操作：打开条目详情的代码检视页，分别点配置、测试用例、公开接口三行的「详情」。预期：三行都保留现有的聚合弹层（按新增 / 修改 / 删除分组），不显示需求说明文档行，页面不报错。

**没有专用用例，以下为复用引用（不是直接验证）。** 复用 SC-BUG-05-03：它从同一个代码检视页打开弹层、走同一条渲染路径，能证明弹层入口没有坏；但它用的是带逐笔数据的新报告，没有覆盖「不带逐笔数据的旧报告仍显示聚合弹层」这一点。查过全部既有用例，没有一条用「不带逐笔数据」的报告打开过代码检视的「详情」弹层；`scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs`（方法 testViewUncoveredSource 等）读取的是旧覆盖率报告的另一个弹层，不是本项。所以 EXPECT-04-2 的弹层内容属于未覆盖。开发实现时须保留 `scripts/web/app.js` 里对旧报告的回退分支（没有逐笔数据时仍按新增 / 修改 / 删除分组），并在测试报告里写明是否手动用旧报告核对过。

复用的引用块（与 SC-BUG-05-03 登记的引用块逐字相同）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTimelineLeftPanel"}
```

### EXPECT-05-1 右栏内容不变

- **EXPECT-05-1 右栏内容不变。** 前置：新报告。操作：在任一分类弹层里选一个文件。预期：右栏的文件路径、行数、提交、复制按钮和行级差异框的样式与内容口径和现在一致；复制按钮的结果仍带分类名、文件路径和这笔提交。唯一的变化在测试用例变更行：按 EXPECT-01-3 保留两个分框，第二个分框改名为「代码变更（相对上一笔）」。

SC-BUG-05-02（随 SC-BUG-05-02 的预期 5 一并断言复制结果）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testSummaryRowsFollowPerCommitFiles"}
```

### EXPECT-05-2 落盘报告不变

- **EXPECT-05-2 落盘报告不变。** 前置：任意报告。操作：生成或重新生成代码检视。预期：`dev-changes.md` 的文字与数据围栏不因本单改变；本单只改页面怎么读。

**没有专用用例，以下为复用引用（不是直接验证）。** 落盘报告由 `scripts/lib/case-dev-changes.mjs` 生成，本单不打算改它，现在的生成结果就是预期结果，属于绿灯现状，单独登记会被 `refine done` 拒绝。复用 SC-BUG-05-01：它的预期 1 先读落盘报告的 `dev-changes-json` 围栏确认输入事实，围栏读不到或结构变了这一例会先红；它不断言围栏的全部文字。既有用例 SC-ITEM-REPORT-01（REQ-20261031-001，`scripts/tests/ui/requirements/item-report.test.mjs` / testItemReportGeneration）与 SC-PER-COMMIT-01（REQ-20261201-002，`scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` / testPerCommitReview）断言了落盘报告的文字与围栏；开发若动了落盘格式，这些用例会红。

复用的引用块（与 SC-BUG-05-01 登记的引用块逐字相同）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTestsRowReadsPerCommit"}
```
