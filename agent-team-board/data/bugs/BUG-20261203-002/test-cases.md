## 用例统计

共 6 个可执行用例，其中 5 个登记为本单红灯用例（SC-01、SC-02、SC-03、SC-05、SC-06）；SC-04 验证的是空分类下「不显示复制按钮」，现状已经满足，作为护栏用例留在测试文件里，不计入登记数、不要求红灯。没有占位用例，没有未实现占位。

**当前红绿（第二次分析，2026-12-03）**：6 例全绿。原因是开发已把实现写完并停放在本工作区（提交 d0200cb2，含 app.js 与 style.css 改动），本轮修订的两个用例（SC-01、SC-06）是在实现之上修正用例自身的定位缺陷，所以直接是绿的。这是「开发交回、再次进入分析」的正常情形，不是回退实现去凑红灯。详见下方「再次分析记录（2026-12-03）」。

用例文件只有一个：`scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs`。

**测试入口**：文件归 UI 分区。`i_openReqBoard` → `i_openBoard` 运行清单 `bin.atb` 指向的 `scripts/atb.mjs serve`，浏览器进入首页 `http://127.0.0.1:{port}/`。helper 链：`i_openReqBoard`、`i_boardData`、`i_item`、`i_itemDirectory`（lite-board.mjs）→ `i_createMockAgent`（mock-agent.mjs，真实 CLI 认领与上报）→ `i_lane`、`i_openItem`、`i_drawerTab`、`i_SEL`（req-selectors.mjs）→ 文件内 `f_review`、`f_openTips`、`f_pick`、`f_close`。只在覆盖率 Node 命令边界供应 TAP，不替换报告生成业务。弹层入口是基本信息摘要区 `#reportSummary [data-summary-tips]`（BUG-20261202-005 已去掉「代码检视」页签）。

| 预期行为 | 用例 | 文件 / 方法 | 第一次分析时（未实现） | 现在（实现已停放） |
| --- | --- | --- | --- | --- |
| EXPECT-01 标题行、与关闭同行；EXPECT-02 图标；EXPECT-03 内容不变 | SC-01 | dev-changes-copy-icon-bug-20261203-002.test.mjs / testHeadCopyIconAlignsWithClose | 红（标题行复制按钮 0 !== 1） | 绿 |
| EXPECT-03、EXPECT-04 切换文件 | SC-02 | 同文件 / testCopyFollowsSelectedFile | 红（0 !== 1） | 绿 |
| EXPECT-01、EXPECT-02、EXPECT-04 其他分类 | SC-03 | 同文件 / testOtherCategoriesUseHeadIcon | 红（0 !== 1） | 绿 |
| EXPECT-05 空分类（护栏） | SC-04 | 同文件 / testEmptyCategoryHasNoCopy | 绿（不登记） | 绿 |
| EXPECT-06 失败与重试 | SC-05 | 同文件 / testCopyFailureAndRetry | 红（0 !== 1） | 绿 |
| EXPECT-07 中英文 | SC-06 | 同文件 / testEnglishTitle | 红（0 !== 1） | 绿 |

### 用例影响（既有用例）

核查范围：全部会打开代码检视「详情」弹层或点击弹层复制按钮的用例文件——`test-change-details-req-20261125-002`、`tests-row-timeline-bug-20261201-005`、`item-report`、`per-commit-req-20261201-002`、`dev-changes-tips-bug-20261202-005`、`test-changes-bug-20261124-001`、`case-count-consistency-bug-20261126-001`、`retire-batch-settings-req-20261124-004`、`coverage-copy-align-bug-20261127-003`、`copy-item-info-bug-20261126-009`。其中只有三个方法直接定位右栏的 `[data-split-copy]`，受本单影响；其余不碰弹层里的逐文件复制按钮（摘要区覆盖率「复制」、单号复制、工作区路径复制是另外的入口），不修订。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-04 复制结果保留区域标题提示和差异顺序（REQ-20261125-002） | `scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` · `testCopyCaseAndDiffDetails` | EXPECT-01（复制入口迁到标题行） | 只变点击位置：右栏 → 弹层标题行；复制内容、剪贴板、报告只读断言不变 | 修改：点击定位改为 `dialog .case-tips-head [data-split-copy]` | 见下方「运行记录」第 2 条 |
| SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情（BUG-20261201-005） | `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · `testTestsRowReadsPerCommit` | EXPECT-01、EXPECT-04 | 「复制按钮数量为 1」的断言对象从右栏改为标题行；预期数量不变 | 修改：从 `f_openTips` 多取 `dialog`，数量断言迁到标题行 | 见下方「运行记录」第 2 条 |
| SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数（BUG-20261201-005） | 同上文件 · `testSummaryRowsFollowPerCommitFiles` | EXPECT-01、EXPECT-04 | 只变点击位置；复制内容断言（分类名、文件路径、提交编号）不变 | 修改：点击定位改为 `tests.dialog .case-tips-head [data-split-copy]` | 见下方「运行记录」第 2 条 |
| SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（REQ-20261031-001） | `scripts/tests/ui/requirements/item-report.test.mjs` · `testItemReportGeneration` | EXPECT-01（公开接口变更详情的复制迁到标题行） | 只变点击位置；接口明细全文断言不变 | 修改：点击定位改为 `apiTips .case-tips-head [data-split-copy]` | 见下方「运行记录」第 2 条 |

公开接口变更的详情由 SC-ITEM-REPORT-01 覆盖（它的夹具里有接口文件）；本单新文件里公开接口分类没有文件，所以新文件用「配置变更」「需求说明文档变更」代表非测试详情。

### 再次分析记录（2026-12-03，开发第一次交回）

开发把实现写完并停放在本工作区（未合入 dev）后交回分析，指出本单 6 例里 SC-01、SC-06 是红的，原因都在用例自身，不在实现。本轮只修订这两个用例的定位缺陷，不动其它断言，也不动业务源码。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-06 标题行复制提示随界面语言切换 | `scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs` · `testEnglishTitle`（及文件内私有辅助 `f_close`） | EXPECT-07 不变 | 只变「怎么关弹层」：原按按钮名称「关闭」找，英文下找不到 | 修改：`f_close` 改按结构定位 `.case-tips-overlay .case-tips-head .close`。原因是英文界面下语言翻译层已把按钮名称译成 Close（`scripts/web/i18n.js` 的 `'关闭': 'Close'`），按中文名称查找会等到 30 秒超时。超时前的断言（Copy、与关闭同行）都已通过。 SC-04、SC-03 也调用 `f_close`，都在中文下运行，行为不变 |
| SC-01 测试详情的复制是标题行图标并与关闭同行 | 同文件 · `testHeadCopyIconAlignsWithClose` | EXPECT-03 文字收窄：去掉的是「文件级头部行」，区域标题保留 | 「右栏 `.case-tips-sec` 数量为 0」这条断言范围过宽 | 修改：改为三条更具体的断言——右栏直接子级没有 `.case-tips-sec`、没有 `.case-tips-file-title`、有且只有一个 `.case-tips-region`；并新增一条断言要求代码差异区域的标题行含「代码变更（相对上一笔）」。其余断言（复制按钮数量、图标、同行对齐、复制内容、报告不变）逐字未动 |

**为什么收窄而不是把区域标题一起去掉**：右栏代码差异区域自己的标题行「代码变更（相对上一笔）」是 REQ-20261125-002 区域分框的写法，BUG-20261203-001 没有取消它，本单的预期也只是去掉「只剩按钮的文件级头部行」。同一用例本来就要求这个区域存在（`role=region` 名称即该标题），再去掉它的标题会自相矛盾。裁定结论已写进 README 的 EXPECT-03。

**本轮运行结果**（工作区代码 = dev 基点 + 停放的实现提交 d0200cb2）

1. `cd <工作区> && node --test scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs` → 6 例全部通过（pass 6 / fail 0，约 19 秒）：SC-01 绿、SC-02 绿、SC-03 绿、SC-04 绿、SC-05 绿、SC-06 绿。修订前 SC-01 红在「右栏 `.case-tips-sec` 应为 0」、SC-06 红在关闭步骤超时；修订后两例转绿。
2. lint：`cd <工作区> && npx eslint scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs --max-warnings 0` → 0 错误 0 警告。
3. 红灯说明：本轮没有回退实现，所以修订后的 SC-01、SC-06 在工作区里是绿的。两个用例的 code-ref-js 引用块与领取时逐字一致（没有新登记引用块），按「再次进入分析」的规则不要求红灯。
4. 既有用例的复制步骤修订（SC-04、SC-BUG-05-01、SC-BUG-05-02、SC-ITEM-REPORT-01）本轮未再改动；开发在停放工作区里跑过前三例为绿，SC-ITEM-REPORT-01 仍卡在更早的「列出两笔提交」断言，由 BUG-20261203-003 处理。

### 首次分析时的运行记录（实现前，留作对照）

1. 本单新用例：`cd <工作区> && node --test scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs` → 6 例，1 通过（SC-04 护栏）、5 失败，失败全部是 `ERR_ASSERTION`（标题行复制按钮 0 !== 1），不是超时或装配错误。
2. 修订的既有用例：`cd <工作区> && node --test --test-name-pattern='SC-04 复制结果|SC-BUG-05-0[12]|SC-ITEM-REPORT-01' scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs scripts/tests/ui/requirements/item-report.test.mjs` → 修订前 SC-04、SC-BUG-05-01、SC-BUG-05-02 为绿；修订后三例红，红在点击 / 断言标题行的复制按钮（现状那里没有按钮），待开发实现后应恢复绿。SC-ITEM-REPORT-01 修订前就红在更早的第 193 行（「配置弹层左栏应列出两笔提交」期望 2 实际 1，是 BUG-20261202-005 EXPECT-05 的行为），走不到复制步骤；本单对它的修订在修复前无法单独验证，记录为「待该用例前面的红点解决后验证」。
3. lint：`cd <工作区> && npx eslint scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs scripts/tests/ui/requirements/item-report.test.mjs --max-warnings 0` → 0 错误 0 警告。
4. 夹具核对（不计入用例）：修复前用右栏现有复制按钮代替标题行按钮跑过 SC-02、SC-03、SC-05 的后续步骤（复制内容、README 提交归入文档分类、失败注入与重试），都通过，说明新用例的夹具与后半段断言可信；核对用的临时文件已删除。

### 未覆盖范围

- 键盘操作（Tab 聚焦、回车触发）没有专门用例：复制按钮是原生 `button`，键盘行为来自浏览器与既有 `.icon-btn:focus-visible` 样式。
- 公开接口变更分类在新用例文件里没有文件（由 SC-ITEM-REPORT-01 覆盖）。
- 旧格式报告（没有逐笔数据）的两栏详情没有专门的新红灯用例：上述夹具生成的都是带逐笔数据的新报告，仓库里目前没有能稳定产生旧格式两栏详情的夹具。开发实现时该形态与四类详情走同一分支，如需专门验证要另补旧报告夹具。

## 具体用例

### EXPECT-01 复制入口移到弹层标题行，与关闭按钮同行

#### 正常流程

##### SC-01 测试详情的复制是标题行图标并与关闭同行

对应 EXPECT-01、EXPECT-02、EXPECT-03。前置数据：混合用例与装配改动的测试文件 mixed.test.mjs（登记用例 kept、modified），另有配置、辅助、新增、删除等测试文件；真实认领上报后追加关联提交。入口：待确认泳道打开条目 → 点「代码检视」→ 摘要区「测试用例变更」行点「详情」→ 展开提交并点选 mixed.test.mjs。

预期与观测：标题行 `[data-split-copy]` 数量 1，右栏数量 0，弹层内没有分组文字复制按钮；复制按钮 class 含 `icon-btn`、文字为空、内含 1 个 svg、`title` 与 `aria-label` 均为「复制」，关闭按钮 `title` 仍为「关闭」；复制与关闭的垂直中心差不超过 1.5 像素，复制右边缘不超过关闭左边缘，复制在弹层右半边；右栏直接子级没有 `.case-tips-sec`、没有 `.case-tips-file-title`，直接是一个代码变更区域，该区域自己的标题行保留并含「代码变更（相对上一笔）」，区域内容含 `const early = 11;`。点复制后提示条含「已复制，可粘贴给 Agent 进一步处理」，剪贴板匹配「【测试用例变更】路径 … 【用例明细】 … 【代码变更（相对上一笔）】 … − const early = 10; / + const early = 11;」，报告文件内容不变。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testHeadCopyIconAlignsWithClose"}
```

##### SC-03 配置与文档详情的复制同样在标题行

对应 EXPECT-01、EXPECT-02、EXPECT-04。前置数据：同 SC-01，另有一笔关联提交修改条目 README。输入事实断言：报告逐笔数据里配置分类有 review.config.mjs、文档分类有条目 README。

预期与观测：配置变更详情选中 review.config.mjs 后，标题行复制 1 个、右栏 0 个、复制带 `icon-btn`、无文字、`title` 为「复制」，右栏 `.case-tips-file-title` 含 review.config.mjs；关闭弹层。需求说明文档变更详情选中 README.md 后，标题行复制 1 个、内含 svg、右栏 0 个，右栏文件名含 README.md；点复制后剪贴板含 README 新增段落「这一段是开发时补的说明。」并以「【需求说明文档变更】<README 路径>」开头；关闭弹层。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testOtherCategoriesUseHeadIcon"}
```

### EXPECT-02 复制按钮由文字改为图标

由 SC-01（测试详情）与 SC-03（配置详情）覆盖，不另设用例。

### EXPECT-03 复制的内容和提示不变

由 SC-01（内容与成功提示、测试详情不留文件级头部行、区域标题保留）与 SC-05（失败与重试）覆盖；右栏头部行由 SC-01（测试详情不留文件级头部行）与 SC-03（其他文件保留文件名）覆盖。

### EXPECT-04 切换文件后复制的是当前文件

#### 正常流程

##### SC-02 切换文件后标题行复制随当前文件变化

对应 EXPECT-03、EXPECT-04。前置数据同 SC-01。操作：在测试用例变更详情里点选 fixture-data.mjs（没有用例标题的辅助文件），点复制；再点回 mixed.test.mjs，点复制。

预期与观测：两次选中后标题行复制都是 1 个、右栏 0 个；选辅助文件时右栏代码变更区域含 `fixtureValue = 20`，剪贴板含辅助文件路径与 `+ export const fixtureValue = 20;`，不含 mixed.test.mjs；切回后剪贴板含 mixed.test.mjs 与「【用例明细】」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testCopyFollowsSelectedFile"}
```

### EXPECT-05 分类下没有文件时不显示复制按钮

护栏行为（现状已满足），见 SC-04 `testEmptyCategoryHasNoCopy`：找一个逐笔数据里没有文件的分类，打开详情，标题行复制 0 个、关闭 1 个、弹层任何位置复制 0 个，左栏「本分类无变更」、右栏「左侧暂无变更项」，关闭后弹层移除。不登记为红灯用例。

### EXPECT-06 复制失败有提示且可重试

#### 异常流程

##### SC-05 标题行复制失败保留原剪贴板且可重试

对应 EXPECT-06。前置数据同 SC-01；剪贴板先写入「复制前的内容」。环境：`writeText` 抛 `NotAllowedError`、`execCommand('copy')` 返回 false，finally 恢复。

预期与观测：故障期间点标题行复制，提示条含「复制失败」，剪贴板仍是「复制前的内容」，标题行复制仍为 1 个；恢复后重试，提示条含「已复制」，剪贴板含 mixed.test.mjs 与「【用例明细】」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testCopyFailureAndRetry"}
```

### EXPECT-07 悬停提示随界面语言切换

#### 正常流程

##### SC-06 标题行复制提示随界面语言切换

对应 EXPECT-07、EXPECT-01。操作：先点语言按钮切到英文（弹层是全屏遮罩，语言按钮要在打开前点），按分类序号打开第 2 行「测试用例变更」的详情并选中 mixed.test.mjs；点标题行的关闭按钮关掉弹层（按 `.case-tips-head .close` 定位，英文下按钮名称是 Close，不能按「关闭」找）；切回中文重新打开。

预期与观测：英文下标题行复制 1 个，`title` 与 `aria-label` 均为 Copy，无文字，右栏 0 个，复制与关闭垂直中心差不超过 1.5 像素；切回中文后 `title` 与 `aria-label` 均为「复制」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testEnglishTitle"}
```
