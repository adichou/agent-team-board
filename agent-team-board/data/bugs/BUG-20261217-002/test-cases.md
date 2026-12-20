# 测试用例 — BUG-20261217-002 代码检视报告中，代码变更的行数指统计源代码，不要统计配置文件，测试代码

## 用例统计

- **总数：3 条本单红灯用例**（真实页面 + 真实「代码检视」生成管线，Playwright 驱动；环境边界用 litenvi 卷与内存 Git 承载），文件为 `scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs`。
- **按预期行为分组**：
  - **EXPECT-01 变更行数只统计源代码行数**：SC-01（1 例，源码 + 测试 + 配置混合提交，只留源码的修改/删除配对数）。
  - **EXPECT-02 无源代码变更时如实显示无变更**：SC-02（纯配置 + 测试）、SC-03（依赖清单 + 条目说明 + 产品文档）（2 例，各含「不出现行数数字冒充」负向断言）。
  - **EXPECT-03 分类清单与逐笔明细保持现状**：不另设专例——由 SC-02 / SC-03 的基线断言承载（配置、测试分类行与 md 小节照常列文件，概览「开发变更文件」总数不变）。
- **用例影响**：新增 3 / 修订既有用例 1（REQ-20261216-019 的 SC-02，由分析按本单口径修订，明细见文末「既有用例影响与修订留档」）。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `ui/` 分区——经 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`，内部以 `atb serve` 启动并经真实浏览器进入首页）装配；helper 链为 `i_openReqBoard → i_boardData / i_item / i_itemDirectory`（装配）与 `i_lane / i_openItem`（`scripts/tests/lib/req-selectors.mjs`，页面操作）；不 Mock 自研业务、不预置报告内容，行数事实一律读落盘 `dev-changes.md` 与摘要区正文。
- **登记时实测（工作区，dev 现状即缺陷现状，2026-12-17 分析轮）**：
  - `node --test --test-name-pattern "^SC-01 混合变更只统计源代码行数$" scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs` → 1 例红灯（`failureType: testCodeFailure`，`ERR_ASSERTION`）：概览实际为「变更行数：新增 5 行 · 修改 1 行 · 删除 1 行」——配置 3 行与测试 2 行被累加（期望「新增 0 行」），红灯落在本单新行为断言上；基线断言（开发变更文件 3 个）先绿。
  - 同文件按 `"^SC-02 纯配置与测试变更时显示无变更$"` → 1 例红灯（`ERR_ASSERTION`）：概览实际为「变更行数：新增 5 行 · 修改 0 行 · 删除 0 行」；基线断言（配置行显示真实分类、md 配置 / 测试小节列出两个文件、开发变更文件 2 个）先绿。
  - 同文件按 `"^SC-03 依赖清单与文档变更不计入行数$"` → 1 例红灯（`ERR_ASSERTION`）：概览实际为「变更行数：新增 12 行 · 修改 1 行 · 删除 0 行」；基线断言（配置变更小节呈现 package.json 依赖明细与 package-lock.json、开发变更文件 4 个）先绿。
  - 修复后三例应全部转绿（预期 1 的红灯随实现消失；转绿判据 = 汇总段与落盘概览只含源代码行数）。
  - `npx eslint --max-warnings 0 <本单用例文件>` → 0 错误 0 警告。
  - 修订后的 REQ-20261216-019 SC-02 同命令实测 → 红灯（`ERR_ASSERTION`）：实际「变更行数：新增 2 行 · 修改 1 行 · 删除 1 行」（测试文件行数仍计入）——属本单未实现行为的有效红灯，随修复转绿。
- **环境装配说明**：条目工作区此前无自身 `node_modules`（工作区依赖链接在工作区存放根上一级，litenvi 的 npm 守卫沿真实路径向上只查到工作区层，测试内 `atb` 安装检查会报「依赖未准备：cron-parser」）。本分析轮在工作区执行 `npm ci --offline --no-audit --no-fund`（131 包，全部命中本地缓存，不改 package-lock.json）后用例可运行；该目录被 .gitignore 忽略、不随合回进入 dev，与 REQ-20261216-018 工作区先例一致。
- **未覆盖范围（如实说明）**：
  - **纯报告留痕提交的「无变更」空态**：REQ-20261216-019 SC-04 既有用例已锁（关联提交整笔排除 → 无变更），本单不重设。
  - **「源代码变更 + 文档变更」组合**：源代码计入与文档不计入分别由 REQ-20261216-019 SC-01 / SC-03（既有，源码正向护栏）与本单 SC-03（文档排除）独立锁定，组合结果为两者叠加、不产生新规则，豁免专用用例。
  - **SwiftPM 项目的行数口径**：Swift 变更的分类路径（Sources/Tests/清单）与 Node 同构（BUG-20261215-020 建立并有用例护栏），行数累加点摘除属同一聚合位置的同类修改，豁免专用用例（不另设 Swift 夹具）。
  - **文档分类的呈现本身**：需求说明文档变更 / 产品文档变更小节的展示由 REQ-20261215-005 等既有用例护栏，本单只断言行数不计入。

## 具体用例

### EXPECT-01 变更行数只统计源代码行数

预期原文：同一批关联提交同时改源码、测试、配置等文件时，汇总段与落盘概览只累加源代码文件（公开接口变更与其它代码变更两类，即生产源码）的净差异行数；依赖清单、配置文件、测试代码、需求说明文档、产品文档的行数一律不再计入。

#### 正常流程

##### SC-01 混合变更只统计源代码行数

- 对应预期：EXPECT-01（删 2 增 1 的源码配对保留，测试 / 配置行数排除）。
- 前置：`scripts/tool.mjs` 随播种基线提交；唯一关联提交把其中连续 2 行改写成 1 行（删 2 增 1，配对计修改 1、删除 1），同笔新增测试文件 2 行与配置文件 3 行。
- 真实入口操作：打开条目详情基本信息，点「代码检视」，读变更块正文与落盘 `dev-changes.md` 概览节。
- 明确预期：概览与摘要段均为「变更行数：新增 0 行 · 修改 1 行 · 删除 1 行」；概览「开发变更文件：3 个」总数行不变（全分类口径）。
- 实际文件/方法：`scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs` 的 `testLineStatsCountSourceOnlyInMixedCommit`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs", "method": "testLineStatsCountSourceOnlyInMixedCommit"}
```

### EXPECT-02 无源代码变更时如实显示无变更

预期原文：关联提交只触达配置、测试、依赖清单或文档（没有任何源代码文件变更）时，汇总段与落盘概览显示「变更行数：无变更」，不拿配置与测试行数冒充源代码行数。

#### 正常流程

##### SC-02 纯配置与测试变更时显示无变更

- 对应预期：EXPECT-02（验收 1）兼 EXPECT-03（配置 / 测试分类照常呈现）。
- 前置：唯一关联提交只新增配置文件 `tool.config.mjs`（3 行）与测试文件 `scripts/tests/reg.test.mjs`（2 行）。
- 真实入口操作：点基本信息「代码检视」，读摘要配置行、变更块正文与落盘概览 / 配置变更 / 测试用例变更节。
- 明确预期：概览与摘要段均为「变更行数：无变更」且不出现「变更行数：新增」形态；配置、测试分类行与 md 小节仍列出两个文件，概览「开发变更文件：2 个」不变。
- 实际文件/方法：同上文件的 `testLineStatsIgnoreConfigAndTestOnlyChanges`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs", "method": "testLineStatsIgnoreConfigAndTestOnlyChanges"}
```

#### 异常流程

##### SC-03 依赖清单与文档变更不计入行数

- 对应预期：EXPECT-02（验收 2）兼 EXPECT-03（依赖并入配置分类的呈现不变）。
- 前置：唯一关联提交只修改 package.json（新增 dependencies 区块引入 1 个依赖）、新增 package-lock.json、条目目录 notes.md 与根 README.md。
- 真实入口操作：点基本信息「代码检视」，读变更块正文与落盘概览 / 配置变更节。
- 明确预期：概览与摘要段均为「变更行数：无变更」且不出现「变更行数：新增」形态；配置变更小节仍呈现 package.json 依赖明细与 package-lock.json，概览「开发变更文件：4 个」不变。
- 实际文件/方法：同上文件的 `testLineStatsIgnoreDepsAndDocChanges`。

```code-ref-js
{"path": "scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs", "method": "testLineStatsIgnoreDepsAndDocChanges"}
```

### EXPECT-03 分类清单与逐笔明细保持现状

预期原文：行数统计口径收窄只影响「变更行数」三个数字；分类摘要行、「详情」弹层、`dev-changes.md` 各小节的逐笔文件与行级差异照旧呈现，概览「开发变更文件」总数仍数全部分类文件。

豁免专用用例：本预期是 SC-02 / SC-03 的基线断言面（两例已分别在正常流程中先绿断言配置行、测试小节、依赖明细与文件总数不变），不另设专例。

## 既有用例影响与修订留档

改动入口 = `i_runDevChanges`（`scripts/lib/case-dev-changes.mjs`）聚合循环的行数累加点（五类分支摘除 `f_accLineStats`，源代码两类保留）。按被改入口反查全部触达检视报告的既有测试文件（检索 `i_runDevChanges` / `dev-changes` / `lineStats` / 「变更行数」调用与断言痕迹），逐个核查：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261216-019 SC-02 三数按配对口径跨文件聚合 | `scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs` › `testLineStatsAggregatesPairingAcrossFiles` | EXPECT-01（源代码口径）：测试代码行数不再计入汇总 | 旧断言把第二笔新增测试文件的 2 行计入（「变更行数：新增 2 行 · 修改 1 行 · 删除 1 行」） | 断言改为「变更行数：新增 0 行 · 修改 1 行 · 删除 1 行」，夹具（两笔提交）与源码配对断言不变，方法名不变（既有 code-ref 引用继续解析）；文件头与用例注释同步改写。原因：测试代码按本单口径不属于源代码，行数不计入 | `node --test --test-name-pattern "^SC-02 三数按配对口径跨文件聚合$" scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs`（修复合入前该例红灯属预期，随本单修复转绿） |
| REQ-20261216-019 SC-01 / SC-03 / SC-04 / SC-05 | 同上文件其余四例 | 无变化 | 夹具只涉源码文件（SC-01 / SC-03 / SC-05 重新生成段）或纯留痕提交（SC-04），行数本就全部来自源码 / 为空，新口径下数字不变 | 保留（核查无影响） | `node --test scripts/tests/ui/requirements/summary-line-stats-req-20261216-019.test.mjs`（修复后随本单关联用例一并复跑） |
| 其余检视报告相关用例（`item-report`、`per-commit-req-20261201-002`、`config-classify-req-20261213-005`、`product-docs-req-20261215-005`、`swift-review-changes-bug-20261215-020`、`swift-review-coverage-bug-20261215-019`、`test-changes-bug-20261124-001`、`tests-row-timeline-bug-20261201-005`、`dev-changes-copy-icon-bug-20261203-002`、`dev-changes-tips-bug-20261202-005`、`report-summary-case-count-bug-20261203-009`、`report-summary-copy-bug-20261202-033`、`drawer-summary-scroll-bug-20261205-003`、`requirements-detail`、`req-detail-testcase`、`case-count-consistency-bug-20261126-001`、`commit-filter-direction-bug-20261202-032`、`worktree-lifecycle-req-20261125-005`） | 各自文件 | 无变化 | 全仓检索「变更行数」与 `lineStats` 仅命中 REQ-20261216-019 用例文件；上述用例断言分类行、弹层、逐笔明细、复制文案等，均不读「变更行数」三个数字 | 保留（核查无影响） | 修复后按本单影响面复跑（开发阶段验证范围） |

REQ-20261216-019 条目 test-cases.md 的对应修订记录见该文件「用例统计」节（2026-12-17 口径修订条目）。
