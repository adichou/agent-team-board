# 测试用例 — BUG-20261202-032

## 用例统计

2026-12-03 重新分析后的口径：登记 **5 个引用块**（2 个本单新增用例 + 3 个既有用例的修订），全部是真实页面黑盒断言，没有占位断言。引用块与上一轮登记的逐字一致，本轮只改了用例的进入方式和文档说明。

**先说清楚现在红在哪：**

| 预期行为 | 用例 | 实际文件与方法 | dev 当前代码 | 说明 |
| --- | --- | --- | --- | --- |
| EXPECT-01 | SC-BUG-32-01（主） | scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs / testPerCommitPopupHidesEmptyCommits | 绿 | 行为已由 BUG-20261202-005（`ebf5b69a`）实现，本例作为「不回退」守护 |
| EXPECT-01 | SC-BUG-05-03 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testTimelineLeftPanel | 绿 | BUG-20261201-005 自己的用例，已由 005 修订为「无文件的不列出」；本轮不再由本单改它 |
| EXPECT-01 | SC-BUG-05-02 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testSummaryRowsFollowPerCommitFiles | 绿 | 同上 |
| EXPECT-01 | SC-ITEM-REPORT-01 | scripts/tests/ui/requirements/item-report.test.mjs / testItemReportGeneration | 红 | 005 合入时漏改，dev 上仍断言「无文件的一笔也列出」；本单把它改成「不列出」。改完后该用例在第 195 行（文件行文字格式 `.gitignore （+1 −0）`）另有一处红灯，与本单无关，见下方影响表 |
| EXPECT-03、EXPECT-04 | SC-BUG-32-02 | scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs / testPerCommitPopupShowsSortDirection | **红（ERR_ASSERTION，0 !== 1）** | 本单唯一待开发的行为；排在停放工作区（已含标注实现）上是绿 |
| EXPECT-02（空态，保持现状） | SC-BUG-05-01（守护，不登记） | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testTestsRowReadsPerCommit | 绿 | 空分类显示「本分类无变更」；同时守护 EXPECT-01 不变项与 EXPECT-05 |
| EXPECT-05（不可读提交，保持现状） | SC-PER-COMMIT-02（守护，不登记） | scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs / testMissingCommitDoesNotHideNeighbors | 未在本轮重跑 | 读不到的提交在摘要行下方标明且不进左栏，不受本单影响（开发交回后重新核对时已重跑，绿） |

未覆盖：英文界面下标注显示英文译文（由 BUG-20260912-001 的 i18n 词条与翻译层测试守护，本单用例只锁定中文原文，它同时是 i18n 的键）；空分类弹层不显示标注（没有带空分类的登记用例，实现时按 EXPECT-02 / EXPECT-04 的条件「提交数 ≥2 才渲染」保证）。

### 本轮改了什么、为什么

开发方交回的原因属实，逐项核实结果：

1. **用例入口失效**：三份用例都等「代码检视」页签激活，而 BUG-20261202-005 EXPECT-12 已取消页签跳转（生成后留在基本信息、摘要区就地重读）。本轮把进入方式统一改为：等「代码检视」按钮恢复可用 → 如不在基本信息页则切回 → 等 `#reportSummary [data-summary-changes] .report-list`；摘要行定位 `#reportSummary .report-row`，「详情」按钮改 `[data-summary-tips]`。
2. **`tests-row-timeline-bug-20261201-005.test.mjs` 自洽性**：停放工作区里这份文件停在旧版（等页签、`#docView`、`data-report-tips`），与 dev 上 005 修订后的版本对不上。本轮直接取 **dev 当前版本**（005 已把 SC-BUG-05-02 / SC-BUG-05-03 改成「没有文件的不列出」，与本单 EXPECT-01 同口径，断言不减），本单不再在该文件留差异。
3. **`item-report.test.mjs`**：以 dev 当前版本为底，只改两处提交计数断言（配置弹层、测试弹层各为 1），改用 node:assert 使失败码为 ERR_ASSERTION。这是本单在该文件保留的唯一差异。

### 入口与环境装配

- 文件分区：`scripts/tests/ui/`（界面用例）。清单入口：`uiTest.startup = atb serve`，首页 `http://127.0.0.1:{port}/`。首跳页面：需求看板 → 待确认泳道 → 条目详情（基本信息页）。
- helper 链：`i_openReqBoard` → `i_openBoard`（真实执行 `atb serve` 并用浏览器打开首页）→ `i_lane` / `i_openItem` / `i_drawerTab('info')`（切泳道、打开条目、回基本信息页）→ `i_createMockAgent`（虚拟 Agent 执行真实 CLI `claim` / `show --json` / `report`）→ 弹层经摘要行 `[data-summary-tips]`「详情」按钮进入。
- 环境边界只在覆盖率 `node --test` 命令打桩（`mgr.command('node').t_onRun` 供应 TAP 输出，`t.after` 复位）；业务数据、Git、报告生成、页面渲染都跑真实逻辑，落在 litenvi 内存卷。无新增依赖，无能力缺口。
- 夹具：上报后主仓三笔关联提交——第一笔新增 `dev-added.test.mjs`（测试分类）、第二笔只改 `eslint.config.mjs`（配置分类）、第三笔修改 `dev-added.test.mjs`（测试分类），与 README 复现步骤同形态。

### 受影响的既有用例

逐一读过会打开变更明细弹层或断言左栏提交清单的用例（`item-report`、`tests-row-timeline-bug-20261201-005`、`per-commit-req-20261201-002`、`test-change-details-req-20261125-002`、`test-changes-bug-20261124-001`、`case-count-consistency-bug-20261126-001`、`req-detail-testcase`、`dev-changes-tips-bug-20261202-005`）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-ITEM-REPORT-01（REQ-20261031-001） | scripts/tests/ui/requirements/item-report.test.mjs / testItemReportGeneration | EXPECT-01 | 两处 `[data-split-commit]` 计数 `toHaveCount(2)`（注释「无文件的一笔也列出」）。该断言与 BUG-20261202-005 EXPECT-05 和本单 EXPECT-01 相反，dev 上现为红灯 | 修改（沿用上一轮）：两处改为 `count() === 1`，node:assert。依据：没有文件的提交不列出。其余断言不动 | `node --test scripts/tests/ui/requirements/item-report.test.mjs` |
| SC-BUG-05-02、SC-BUG-05-03（BUG-20261201-005） | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testSummaryRowsFollowPerCommitFiles、testTimelineLeftPanel | EXPECT-01 | 上一轮本单把这两例改成「无文件的不列出」；BUG-20261202-005 开发时独立做了同样的修订并已合入 dev | 撤回本单对该文件的差异，直接采用 dev 版本。两例的引用块保留，指向 dev 版本里的同名用例 | `node --test scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` |
| SC-BUG-32-01、SC-BUG-32-02（本单新增） | scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs / testPerCommitPopupHidesEmptyCommits、testPerCommitPopupShowsSortDirection | 全部 | 进入方式等已取消的页签，必然超时（超时不算有效红灯） | 修改：按 EXPECT-12 的新入口重写 `f_review` / `f_row` / `f_openTips`；断言一条未改 | `node --test scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs` |
| SC-BUG-05-01（BUG-20261201-005） | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs / testTestsRowReadsPerCommit | EXPECT-02、EXPECT-05 | 两笔提交都有测试文件；空分类文案已由 005 改为「本分类无变更」 | 保留 dev 版本，未改 | 同上 |
| SC-PER-COMMIT-01、02（REQ-20261201-002） | per-commit-req-20261201-002.test.mjs | EXPECT-05 | 左栏提交在各自分类下都有文件 | 保留，未改 | — |
| REQ-20261125-002、BUG-20261124-001、BUG-20261126-001、req-detail-testcase、BUG-20261202-005 各用例 | 各自文件 | 无 | 夹具只有一笔有文件的提交（标注不显示），或不断言左栏提交清单 | 保留，未改 | — |

### 运行命令与实测结果（2026-12-03）

实测用了两份代码，结论分开写：

- **A. dev 当前代码**（`d7c9e996`，临时副本，不含停放实现）——这才是「还没开发」的真实状态：
  - `node --test --test-name-pattern="SC-BUG-32|SC-ITEM-REPORT-01" scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs scripts/tests/ui/requirements/item-report.test.mjs` → SC-BUG-32-01 绿（EXPECT-01 已实现）；**SC-BUG-32-02 红，`ERR_ASSERTION`，「左栏应显示排序方向标注」0 !== 1**；SC-ITEM-REPORT-01 红。
  - 主仓原样跑 SC-ITEM-REPORT-01 也红（红在「配置弹层左栏应列出两笔提交」Expected 2 / Received 1），证明 dev 上这条用例本身就是过期的；套用本单的计数修订后，它在 dev 代码上继续红在第 195 行「左栏应列 .gitignore 与行数」（期望 `.gitignore （+1 −0）`，实际文件行文字变成「修改（+1 −0）」），属于 BUG-20261203-001 改弹层后的遗留，不在本单范围，**请人工决定由哪一单修订**。
- **B. 条目停放工作区**（dev `76a772b9` + 排序标注实现）：
  - `node --test scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs scripts/tests/ui/requirements/item-report.test.mjs` → 6 pass / 1 fail：SC-BUG-32-01、SC-BUG-32-02、SC-ITEM-REPORT-02、SC-BUG-05-01 / 02 / 03 全绿；SC-ITEM-REPORT-01 红在第 195 行（同上，与本单无关）。
  - lint：`npx eslint scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs scripts/tests/ui/requirements/item-report.test.mjs --max-warnings 0` → 0 错误 0 警告。
- 开发完成标志：SC-BUG-32-02 在 dev 上转绿，SC-BUG-32-01 与 005 的三个用例保持绿；另跑 `node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 确认守护用例不破。

### 开发交回后重新核对（合入 dev）

2026-12-03 开发第二次交回。这次交回**不是用例有问题，而是开发的认领基线过旧**：

- **经过**：开发第一次认领时，工作区还停在旧 dev（`76a772b9`）。开发把 dev 合进了条目分支（合并提交 `3b60b613`），现在工作区 = dev 当前 + 本单改动。本单在源码和测试上只剩 4 个文件的差异：`scripts/web/app.js` 加 3 行（排序方向标注）、`scripts/web/i18n.js` 加 2 行（词条）、新用例文件 `commit-filter-direction-bug-20261202-032.test.mjs`、`item-report.test.mjs` 两处提交计数修订。
- **为什么被「用例保护」拦下**：认领那一刻留存的测试基线是合入 dev **之前**的工作区。所以 `test-change-details-req-20261125-002.test.mjs` 里由 BUG-20261203-001 修订并改名的两个用例，被误判成「本单修改/删除」。
- **结论**：规格和用例都不用改。处理路径只有一条：交回分析 → 重新分析回执 → **人工重新移入计划** → 开发重新认领（新基线 = 合入 dev 后的工作区）→ 上报。本轮只刷新认领基线。
- **本轮做了什么**：只补了这一段运行记录。用例统计里登记的 5 个引用块逐字未动，用例文件一个字未改；没有新增引用块，所以没有待实现行为可以出红灯，回执用 `--no-red-tests`。

在合入 dev 的工作区（分支 `atb/BUG-20261202-032`，HEAD `95552c3e` 停放现场提交）重跑：

| 命令 | 结果 |
| --- | --- |
| `cd <条目工作区> && node --test scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` | 7 例全绿：SC-BUG-32-01、SC-BUG-32-02、SC-PER-COMMIT-01 / 02、SC-BUG-05-01 / 02 / 03（上一轮标「未在本轮重跑」的 SC-PER-COMMIT-02 本轮已跑，绿） |
| `cd <条目工作区> && node --test --test-name-pattern="SC-ITEM-REPORT-0" scripts/tests/ui/requirements/item-report.test.mjs` | SC-ITEM-REPORT-02 绿；SC-ITEM-REPORT-01 红 |

SC-ITEM-REPORT-01 的红灯与上一轮记录一致：失败在第 195 行「左栏应列 .gitignore 与行数」，期望 `.gitignore （+1 −0）`，实际是 `.gitignore修改（+1 −0）`。这是 BUG-20261203-001 把文件行改成「文件名 + 状态」文字格式后的遗留，**已另登记 BUG-20261203-003，不在本单范围**；本单对 `item-report.test.mjs` 只负责两处提交计数，那两处在本工作区通过。开发上报时 lint 为 0 错误 0 警告（本轮未重跑）。

本单的行为由 SC-BUG-32-01（没有变更内容的提交不显示，守护）和 SC-BUG-32-02（超过一笔提交时标明排序方向，本单核心）守住，两例在该工作区均绿。

## 具体用例

每项预期行为的文字与 README「预期行为」节对应条目逐字一致。EXPECT-02、EXPECT-05 是保持现状的既有行为，不登记引用块（见用例统计的守护行）。

## 正常流程

### EXPECT-01 没有变更内容的提交不再显示

- **EXPECT-01 没有变更内容的提交不再显示。** 前置：新报告，本单多笔关联提交，某笔在当前分类下没有文件。操作：打开该分类的「详情」弹层。预期：左栏只列出**在本分类下有变更文件**的提交；没有文件的那笔不再出现（不渲染展开后只有「无变更」的提交容器）。左栏列出的每笔提交都带文件行，默认展开第一笔并选中其第一个文件（行为不变）。**现状：已由 BUG-20261202-005（提交 `ebf5b69a`）在 dev 上实现，本单只要求不回退。** 不变的事实：四个分类弹层里的文件行、右栏差异内容、摘要行「新增 x · 修改 y · 删除 z」计数都保持逐笔口径不变；落盘 `dev-changes.md` 与界面数据 payload 保持全量逐笔数据（过滤只发生在弹层渲染，不改归档内容）。

SC-BUG-32-01（主用例：测试 / 配置两个分类的过滤、无空提交容器、默认展开、落盘数据全量、摘要计数不变。已在 dev 上为绿，作不回退守护）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs","method":"testPerCommitPopupHidesEmptyCommits"}
```

SC-BUG-05-03（BUG-20261201-005 的用例，dev 版本已断言只列有测试文件的第一、三笔）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testTimelineLeftPanel"}
```

SC-BUG-05-02（BUG-20261201-005 的用例，dev 版本已断言配置弹层只列有配置文件的第一笔）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","method":"testSummaryRowsFollowPerCommitFiles"}
```

SC-ITEM-REPORT-01（修订：配置与测试弹层的提交容器数量各为 1）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/item-report.test.mjs","method":"testItemReportGeneration"}
```

### EXPECT-02 分类整体无文件时保留空态提示

- **EXPECT-02 分类整体无文件时保留空态提示。** 前置：新报告，当前分类下所有提交都没有文件（分类计数为空）。操作：打开该分类的「详情」弹层。预期：左栏显示「本分类无变更」空态文字，不显示任何提交容器，也不显示排序方向标注；摘要行仍保留「详情」按钮（分类空态是 BUG-20261201-005 的既有行为，文案「本分类无变更」由 BUG-20261202-005 EXPECT-09 定下；它是整个分类为空时的提示，不是 EXPECT-01 要去掉的空提交容器）。**现状：已实现，本单只要求不回退。**

保持现状，由 SC-BUG-05-01 的预期 8 守护（配置 / 需求说明文档分类弹层显示「本分类无变更」、无文件行），不作为红灯登记。

### EXPECT-03 超过一笔提交时标明排序方向

- **EXPECT-03 超过一笔提交时标明排序方向。** 前置：新报告，当前分类弹层左栏列出**超过一笔**提交。操作：打开该分类的「详情」弹层。预期：左栏第一个提交容器上方出现排序方向标注，固定文案「按提交时间从旧到新排列」；排序本身不变（仍从旧到新，第一笔最早、最后一笔最新，与右栏「相对上一笔」的逐笔差异语义一致）。新文案须在 `scripts/web/i18n.js` 登记英文翻译（BUG-20260912-001 中英文同步），英文界面显示对应译文。**现状：未实现，是本单唯一待开发的行为。**

SC-BUG-32-02（主用例，**本单待开发的红灯**：标注文案、位于左栏首个提交容器之前、不改变从旧到新的排序）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs","method":"testPerCommitPopupShowsSortDirection"}
```

## 异常流程

### EXPECT-04 只有一笔提交时不显示方向标注

- **EXPECT-04 只有一笔提交时不显示方向标注。** 前置：新报告，当前分类弹层左栏只有一笔提交。操作：打开该分类的「详情」弹层。预期：不显示排序方向标注（单笔无方向歧义）；弹层其余行为不变。**现状：未实现时同样不显示，实现时须保证只在提交数 ≥2 时才渲染。**

随 SC-BUG-32-02 的预期 3 一并断言（配置弹层只有第二笔提交、无标注）：

```code-ref-js
{"path":"scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs","method":"testPerCommitPopupShowsSortDirection"}
```

### EXPECT-05 读不到的提交处理不变

- **EXPECT-05 读不到的提交处理不变。** 前置：本单某笔提交的变更内容读取失败。操作：生成报告并打开任一有文件分类的「详情」弹层。预期：读不到的提交不进左栏，摘要行下方标明「无法读取 某提交 …」（REQ-20261201-002 SPEC-06 现状保持）；其余提交按 EXPECT-01 / EXPECT-03 正常显示。

保持现状，由 SC-PER-COMMIT-02 与 SC-BUG-05-01 的预期 7 守护，不作为红灯登记。
