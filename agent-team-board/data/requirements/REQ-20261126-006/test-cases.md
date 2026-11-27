# 测试用例 — REQ-20261126-006 覆盖率报告的运行输出后面去掉执行日期

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

先说结论：本单登记 **6 个用例，全部是修订既有用例**（没有新建测试文件），全部是在真实页面上验证行为。在当前代码上这 6 个都是断言红灯（`ERR_ASSERTION`，意思是「实际结果与预期不符」），开发完成后应全部转绿。没有占位、跳过或待办的用例。

各规格对应的用例：

| 规格 | 用例 | 数量 | 实际文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 报告不再带执行日期 | SC-01 | 1 | `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs` / `testCoverageReportCarriesLocalExecutionDate` |
| SPEC-02 重复生成不再因跨日重新留痕 | SC-03 | 1 | 同上 / `testSameDaySkipAndCrossDayRecommit` |
| SPEC-03 异常流程下的行为不变 | SC-02、SC-04 | 2 | 同上 / `testFailedCoverageReportStillCarriesDate`、`testCoverageReportWithoutTableStillCarriesDate` |
| SPEC-04 弹层不再显示报告执行日期 | REQ-20261124-006 的 SC-01、SC-07 | 2 | `scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs` / `testViewUncoveredSource`、`testUncoveredSourceLocaleAndEmptyReport` |
| 合计 | | 6 | 2 个文件 |

关于编号：SC-01 到 SC-04 是 `coverage-report-date-req-20261110-001.test.mjs` 里的编号，与 REQ-20261110-001 原来的编号一一对应（同一条用例翻转了预期）。弹层的两条用例在 REQ-20261124-006 的文件里，沿用那里的编号 SC-01、SC-07；本文写作「REQ-20261124-006 的 SC-xx」，避免与上表的 SC-01 混淆。

### 用例影响与修订依据（先登记影响，再修改可执行用例）

本单取消了一个已有行为（报告里的执行日期行），受影响的是那些「断言这个行为存在」的既有用例。逐项说明如下：

| 用例编号与名称 | 实际文件 / 方法 | 对应规格的变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 覆盖率报告带本地执行日期（REQ-20261110-001） | `coverage-report-date-req-20261110-001.test.mjs` / `testCoverageReportCarriesLocalExecutionDate` | SPEC-01：日期行取消 | 输入不变（通过的 TAP、全绿覆盖率表、本地与 UTC 日期不同的时点）。预期从「含一行本地执行日期」翻转为「不含执行日期，覆盖率围栏之后直接是标准错误输出节」；补充三节顺序与内容不变的断言。页签预览的预期从「呈现日期行」翻转为「不含日期行」 | 修改：被验证的行为已由本单取消，同一场景按新规格翻转预期 | `node --test scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs` |
| SC-02 命令失败的报告同样带执行日期（REQ-20261110-001） | 同上 / `testFailedCoverageReportStillCarriesDate` | SPEC-03 第 1 条：命令失败仍生成报告，同样不带日期 | 输入不变（退出码 1、失败 TAP、标准错误）。预期翻转；标准错误原文保留的断言不变 | 修改：同上 | 同上 |
| SC-03 同日重复生成跳过留痕与跨日重新留痕（REQ-20261110-001） | 同上 / `testSameDaySkipAndCrossDayRecommit` | SPEC-02：跨日不再重新留痕 | 前三轮输入与时钟不变。第三轮（跨过本地零点）的预期从「日期更新、内容变化、提交数 2」翻转为「内容逐字节相同、提交数仍为 1」。新增第四轮：命令输出变化后内容有差异、提交数 2 | 修改：跨日重新留痕是日期行带来的行为，随日期行一起取消；补第四轮，保证「内容有变化照常留痕」不被误改 | 同上 |
| SC-04 无覆盖率表的报告仍带本地执行日期（REQ-20261110-001） | 同上 / `testCoverageReportWithoutTableStillCarriesDate` | SPEC-03 第 2 条：没有覆盖率表时同样不带日期 | 输入不变。预期翻转；补充「覆盖率节沿用既有占位说明」的断言 | 修改：同上 | 同上 |
| REQ-20261124-006 的 SC-01 查看未覆盖源码并切换区间 | `uncovered-source-req-20261124-006.test.mjs` / `testViewUncoveredSource` | SPEC-04（人工裁定「接受消失」） | 输入不变：报告仍是带「执行日期：2026-11-24」行的格式，相当于一份旧报告。预期从「弹层含 2026-11-24」翻转为「弹层可见文本不含『报告执行日期』和日期值，来源说明保留」；高亮、切换、只读的断言不变 | 修改：REQ-20261124-006「保留报告生成时间」的要求自本单起作废 | `node --test scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs` |
| REQ-20261124-006 的 SC-07 英文查看源码并返回空报告 | 同上 / `testUncoveredSourceLocaleAndEmptyReport` | SPEC-04：中英文案一并清理 | 输入不变。新增预期：英文弹层不含「Report execution date」和日期值；其余断言不变 | 修改：补英文断言。原用例没有涉及日期，补上后才能验证「英文也不再显示」 | 同上 |
| SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过（护栏，不登记） | `req-detail-testcase.test.mjs` / `testCoverageReportGenerationAndCommit` | 没有行为变化 | 输入与断言都不变 | 只更正注释和断言说明里「含执行日期」的措辞，使其与本单一致 | `node --test --test-name-pattern='^SC-CASES-TAB-06' scripts/tests/ui/requirements/req-detail-testcase.test.mjs` |

没有删除任何用例：被取消的行为（带执行日期、跨日重新留痕、弹层显示日期）都由翻转后的同一用例继续验证「不再发生」，替代验证是完整的。

### 核查过、确认不受影响的既有用例

- `uncovered-source-req-20261124-006.test.mjs` 的 SC-02 到 SC-06（文件缺失与行号失效、越界路径、加载中关闭、超时重试、旧响应不覆盖新选择）：断言不涉及日期，本轮实际运行全部通过。
- `req-detail-testcase.test.mjs` 的其余用例与 `item-report.test.mjs` 的 SC-ITEM-REPORT-01、SC-ITEM-REPORT-02：检索不到「执行日期」「报告执行日期」字样，断言不依赖日期；其中 SC-CASES-TAB-06 本轮实际运行通过。
- `scripts/tests/ui/i18n/i18n-wiring.test.mjs`：只检查语言切换的接线，不检查词条清单，开发清理「报告执行日期」词条不会影响它。

### 测试入口与环境装配

- **入口分区**：两个测试文件都属于 `ui/` 分区。清单入口是 `package.json` 的 `bin.atb`（指向 `bin/atb`）；UI 启动命令按 `eslint.config.mjs` 的 `uiTest.startup` 为 `atb serve`。
- **怎么进入页面**：经 `scripts/tests/lib/lite-board.mjs` 的 `i_openReqBoard → i_openBoard` 启动真实看板服务并导航到首页 `http://127.0.0.1:{port}/`（端口动态分配），再从需求列表点开条目详情。用到的其他 helper：`lite-board.mjs` 的 `i_boardData`、`i_item`、`i_itemDirectory`、`i_readState`，`scripts/tests/lib/req-selectors.mjs` 的 `i_lane`、`i_openItem`、`i_drawerTab`、`i_SEL`。helper 只负责装配、操作和读取，断言都写在用例里。
- **控制了哪些环境边界**（只控制环境，不替换报告生成、解析、留痕提交或页面逻辑）：
  - 文件与 Git 在内存卷里，报告文件和提交记录都在那里独立读取；
  - 外部的覆盖率命令（`node --test --experimental-test-coverage`）经 `litenvi-node/lite-cmd-mgr.mjs` 的 `t_onRun` 提供原始 TAP、覆盖率表与退出码，用例收尾复位；
  - 时钟经 `litenvi-node/lite-timer.mjs` 的 `t_mock`、`t_advanceMs`、`t_unmock` 控制，并通过 `node:module` 的 register hook 只给 `scripts/lib/case-coverage.mjs` 注入 `Date`；时区用 `process.env.TZ=Asia/Shanghai` 钉住，用例后恢复；
  - 弹层读取源码时的等待与 504，经既有文件读取接口 `GET /api/fs/file` 的响应边界注入。
- **依赖**：复用项目已有的 `litenvi-node 0.1.0` 与 `@playwright/test 1.64.1`，本单没有新增依赖，不需要 `licenses.md`。
- **能力缺口**：没有发现。本单需要控制的环境（命令输出、时钟、文件读取响应）litenvi-node 现有接口都能做到。

### 本轮实际运行结果

在工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-006` 里实际执行：

| 命令 | 结果 |
| --- | --- |
| `npm run lint` | 退出码 0（0 错误 0 警告） |
| `node --test scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs` | 4 例全部红灯，`code: 'ERR_ASSERTION'`，失败点都是「报告不应再带执行日期行」 |
| `node --test scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs` | 7 例中 SC-01、SC-07 红灯（`ERR_ASSERTION`，弹层仍显示「报告执行日期：2026-11-24」），其余 5 例通过 |
| `node --test --test-name-pattern='^SC-CASES-TAB-06' scripts/tests/ui/requirements/req-detail-testcase.test.mjs` | 通过（护栏，行为未变） |

**开发后能否转绿的佐证**：红灯用例只有在功能实现后才能完整执行到后面的断言。为了确认后面的断言没有写错，本轮在仓库之外做了一份临时副本，只在副本里模拟开发完成后的改动（去掉日期行、去掉弹层的日期解析与显示），再从副本运行：两个文件共 11 例全部通过。仓库内的业务代码没有改动，临时副本已删除。

**未覆盖范围**（如实声明）：

- 覆盖率命令真实超时、真实启动失败，以及运行范围非法（缺 `test-cases.md`、无有效引用、路径越界、文件数超上限）这几种情况，本单没有新增或修订用例——它们的行为不变，现有用例也没有覆盖真实的 600 秒超时。
- SC-02（命令失败）没有断言页签预览；预览只在 SC-01、SC-04 里核对。
- 弹层用例的输入是仍带日期行的旧报告（更严格的情况）。新格式的报告（不带日期行）在当前实现下弹层本来就不显示日期，没有可登记的红灯，所以没有单独立例。
- 「标准错误输出」原文的换行、「覆盖率」标题后的空行数量属于既有排版，用例刻意不约束它们。

## 具体用例

### SPEC-01 报告不再带执行日期

#### 正常流程

##### SC-01 覆盖率报告不再带执行日期

对应规格：SPEC-01（报告不带执行日期、页签预览同步）。

- 前置数据：内存卷里的项目根与一个被引用的测试文件；条目 `test-cases.md` 含一个 code-ref-js 引用；覆盖率命令返回通过的 TAP 与全绿覆盖率表；时钟冻结在东八区本地 2026-11-25 01:30（UTC 还是 11-24）。
- 入口操作：在需求「待确认」列打开条目，到「基本信息」点「代码检视」，等页面自动切到「代码检视」页签。
- 预期：
  - 生成前条目目录没有报告；
  - 报告落盘后，正文不含「执行日期」；
  - 「## 覆盖率」的代码围栏之后恰好一个空行，下一行就是「## 标准错误输出」——中间不留日期、占位或替代文字；
  - 三节顺序是「用例统计 → 覆盖率 → 标准错误输出」，用例统计照常写入「总数 1、通过 1、失败 0」，无标准错误时写既有的「（无）」；
  - 页签预览渲染出报告后，预览区域里没有「执行日期」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testCoverageReportCarriesLocalExecutionDate"}
```

### SPEC-02 重复生成不再因跨日重新留痕

#### 正常流程

##### SC-03 跨日重复生成内容不变且不再重新留痕

对应规格：SPEC-02。

- 前置数据：同 SC-01；时钟从东八区本地 2026-11-25 17:00 开始；提交记录从「没有覆盖率留痕提交」开始。
- 入口操作：连续四轮在「基本信息」点「代码检视」。第二轮前时钟推进 2 小时（同日 19:00），第三轮前再推进 7 小时（跨过零点到 2026-11-26 02:00）。前三轮命令输出相同；第四轮前把命令输出改成用例数 2。
- 预期（每轮都独立读取报告文件与 Git 提交记录）：
  - 第一轮：报告不带执行日期，覆盖率留痕提交 1 次；
  - 第二轮（同日）：报告与第一轮逐字节相同，提交数仍是 1；
  - 第三轮（跨日）：报告不带执行日期，与第二轮逐字节相同，提交数仍是 1；
  - 第四轮（命令输出变化）：报告写入了新的用例数、不带执行日期，与第三轮不同，提交数变为 2。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testSameDaySkipAndCrossDayRecommit"}
```

### SPEC-03 异常流程下的行为不变

#### 异常流程

##### SC-02 命令失败的报告同样不带执行日期

对应规格：SPEC-03 第 1 条（命令失败仍生成报告，标准错误原文保留）。

- 前置数据：同 SC-01，但覆盖率命令退出码 1、TAP 里失败 1 例、标准错误为「覆盖率命令的标准错误」；时钟冻结在东八区本地 2026-11-25 02:00。
- 入口操作：同 SC-01。
- 预期：生成前没有报告；生成后报告存在、不含「执行日期」；覆盖率围栏之后直接是标准错误输出节；用例统计为「总数 1、通过 1、失败 1」；「标准错误输出」节保留标准错误原文。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testFailedCoverageReportStillCarriesDate"}
```

##### SC-04 无覆盖率表的报告同样不带执行日期

对应规格：SPEC-03 第 2 条（没有覆盖率表时沿用占位说明，标准错误原文保留）。

- 前置数据：同 SC-01，但命令输出不含覆盖率表（只有 TAP 汇总）、退出码 1、标准错误为「覆盖率执行没有产出表格」。
- 入口操作：同 SC-01。
- 预期：生成前没有报告；生成后报告存在、不含「执行日期」；「覆盖率」节是既有的占位说明「（无未覆盖行——…）」，其后直接是标准错误输出节；标准错误原文保留；页签预览里没有「执行日期」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testCoverageReportWithoutTableStillCarriesDate"}
```

### SPEC-04 弹层不再显示报告执行日期

#### 正常流程

##### REQ-20261124-006 的 SC-01 查看未覆盖源码并切换区间

对应规格：SPEC-04（弹层不显示报告执行日期；来源说明与只读行为不变）。

- 前置数据：条目目录里有一份带「执行日期：2026-11-24」行的报告（相当于旧报告），列出 `scripts/demo.mjs` 的 2、4–5 行与 `scripts/other.mjs` 的第 2 行；工作区里有对应源码。
- 入口操作：打开条目，到「代码检视」页签，点「查看代码」，再切换区间与文件，最后关闭。
- 预期：
  - 输入报告确实带执行日期行（基线）；
  - 报告块上有「查看代码」入口；弹层可见，保留来源说明「当前工作区源码，可能与报告生成时不同」，显示未覆盖的源码；
  - 等源码渲染完成后读取弹层整体可见文本：不含「报告执行日期」，也不含日期值「2026-11-24」；
  - 第 2、4、5 行标为未覆盖，第 3 行不标；切换到 `scripts/other.mjs` 后显示其源码；
  - 关闭后回到报告；报告文件、源码、条目状态、提交数、写请求次数都与打开前相同。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testViewUncoveredSource"}
```

##### REQ-20261124-006 的 SC-07 英文查看源码并返回空报告

对应规格：SPEC-04（英文界面同样不显示）。

- 前置数据：两条已接受的需求，一条的报告带未覆盖行（仍是带执行日期行的格式），另一条的报告没有未覆盖行。
- 入口操作：切到英文，打开第一条的报告，点查看源码，关闭；再打开第二条的报告。
- 预期：英文界面里查看入口、来源说明、关闭按钮都可用英文操作，源码原样显示；等源码渲染完成后读取弹层整体可见文本，不含「Report execution date」，也不含「2026-11-24」；第二条（空报告）显示没有未覆盖行的说明，没有查看入口，也不再发起源码读取。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testUncoveredSourceLocaleAndEmptyReport"}
```

#### 异常流程

本规格的异常反馈（读取中、读取失败可重试、文件已删除、行号越界、关闭后迟到响应不重开）行为不变，由 REQ-20261124-006 的 SC-02 到 SC-06 作为护栏用例覆盖，本轮实际运行通过；按「护栏用例不登记」的约定不在这里登记。
