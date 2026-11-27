# 测试用例 — REQ-20261127-002

## 用例统计

登记 12 个独立可执行验收用例（3 条页面、9 条 CLI），另同步 6 个既有界面用例。SC-01～SC-08 保留原输入和断言。SC-09 与 SC-10 补齐依赖安装和代码检视失败后的独立重试；SC-11 验证收口生成的报告确实分为三个阶段；SC-12 验证详情切换目录时读取对应的报告。

`node --test scripts/tests/ui/requirements/self-report-req-20261127-002.test.mjs`

`node --test --test-name-pattern="本单收口" scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`

## 具体用例

### 自测报告页签（SC-01～SC-02）

#### SC-01 现有报告在详情直接可读

已有历史报告的条目从待接受列表进入详情，点击「自测报告」后显示原文标题和正文。

```code-ref-js
{"path": "scripts/tests/ui/requirements/self-report-req-20261127-002.test.mjs", "method": "testReadExistingSelfReport"}
```

#### SC-02 未上报显示空态

条目没有自测报告文件，详情中的页签可打开并显示「尚无自测报告」。

```code-ref-js
{"path": "scripts/tests/ui/requirements/self-report-req-20261127-002.test.mjs", "method": "testEmptySelfReport"}
```

### 合回前后验证（SC-03～SC-08）

#### SC-03 合回前用例失败阻止快进

认领后在 worktree 写入登记的关联测试，环境命令返回一条失败的 TAP 结果。通过上报触发收口，验证测试在 worktree 运行，目标分支提交不变。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testCloseoutStopsOnPreMergeFailure"}
```

#### SC-04 无依赖改动也在主工作区复验

本单只修改关联测试。环境命令在 worktree 返回通过，在主工作区返回失败。通过上报完成快进后，核对两次命令的目录、顺序以及主工作区提交和复验失败原因。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testCloseoutRechecksMainAfterFastForward"}
```

#### SC-05 仅锁文件变化也在复验前同步依赖

工作区写入新的锁文件但不动清单，合回前关联用例通过。装配包管理器在主工作区返回安装失败，验证安装发生在快进之后，复验未运行，失败原因可见。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testCloseoutInstallsChangedLockfile"}
```

#### SC-06 合回后复验失败也生成检视

关联用例在条目工作区通过，在主工作区失败。经报告入口完成快进后，检查主工作区保留失败结果，同时写出针对本次提交的代码检视文档。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs", "method": "testCloseoutReviewsAfterRedRecheck"}
```

#### SC-07 目标分支在测试期间前进则重新验证

从手工上报触发验证，在第一轮测试命令结束前让 dev 增加一笔提交。检查 ATB 只在第二轮确实载入该提交后才合回，且保留两边代码。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testCloseoutRechecksAdvancedDev"}
```

#### SC-08 批量复验失败后重试不重复合回

批量回执已合回，但主工作区首轮复验失败。原运行重试复验后检查相关 Git 提交列表和既有检视报告内容，仅新增一次主工作区复验。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testCloseoutRetriesWithoutAnotherMerge"}
```

#### SC-09 安装失败后从安装继续

批量回执已合回变更的锁文件。首次安装失败后复验和检视均未启动；重试再次安装，随后复验并生成检视，保留同一次合回。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testCloseoutRetriesDependencyInstall"}
```

#### SC-10 检视失败后单独重试

合回及复验成功后注入检视报告写入错误。解除错误并重试后生成检视，不再跑合回前验证或主工作区复验。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testCloseoutRetriesReviewOnly"}
```

### 三阶段报告

#### SC-11 收口报告保留三个阶段

开发自测有独立摘要，合回前通过而合回后失败。读取合回后的报告，检查阶段顺序与红灯结果。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testCloseoutWritesThreeReportStages"}
```

### 自测报告的工作区切换

#### SC-12 切换目录读取对应报告

看板目录和条目工作区有不同报告。在详情打开自测报告后切回看板目录并再次切回工作区，核对每次显示的标题。

```code-ref-js
{"path":"scripts/tests/ui/requirements/self-report-req-20261127-002.test.mjs","method":"testSwitchSelfReportWorkspace"}
```

## 再次分析验证

在本单停放工作区执行上述两条命令：CLI 9 例和页面 3 例均按预期失败（两条命令均退出 1）。SC-09 的回执没有安装失败原因，SC-10 没有执行主工作区复验，SC-11 的现有报告没有三阶段，SC-12 的详情没有自测报告页签。三个 CLI 新用例均从真实上报或批量回执入口进入；页面用例通过真实认领建立工作区，并在详情切换目录。依赖和检视失败分别注入包管理器命令和文件写入边界。没有改动 SC-01～SC-08 的断言。

`npm run lint` 退出 0，0 错误、0 警告。复用工作区现有的 litenvi-node 依赖。

## 开发复核发现的既有用例冲突

现有界面用例在有报告和无报告的输入下都把详情页签集合锁定在新增「自测报告」之前。新增固定页签会改变这些用例的预期，分析需更新对应断言，同时保留原有页签的顺序、演示和许可页签的显隐以及旧快照处理的原有验证。

- `requirements-tab-restore.test.mjs` 的 SC-REQ-TAB-05（`test_SC_REQ_TAB_05_页签序列与文案规则`）使用包含旧报告的条目，断言固定序列且不出现报告文件对应的页签。
- `drawer-tabs-row.test.mjs` 的 SC-REQ-TABSROW-02（`test_SC_REQ_TABSROW_02_页签集合顺序与条件显隐`）对完整条目和仅有 README 的条目都断言精确序列。
- `req-ui-demo-embed-tab.test.mjs` 的 SC-DEMO-TAB-01/02（`test_SC_DEMO_TAB_01_02_页签按演示文件显隐且紧邻说明`）和 COV-DEMO-TAB-01（`test_COV_DEMO_TAB_01_页签函数矩阵_迟到回调隔离与失败形态`）锁定演示及多个文档组合的精确序列。
- `requirements-detail.test.mjs` 的详情文档用例直接断言报告页签不存在，应一起核对旧页签兼容口径。

另需核查 CLI 的 SC-08～SC-10。当前 SC-08 和 SC-09 的批量回执都报告看板目录在 dev、清理时却核验 `atb/REQ-20261008-001`。分析应检查批量用例夹具的分支来源，区分夹具错误与生产问题，确保红灯能定位到缺失的复验或重试。

开发重新执行本单 CLI 9 例、页面 3 例，结果均为红灯。发现上述冲突后交回分析，未修改业务实现和既有测试断言。

## 既有用例修订

固定「自测报告」页签置于「测试用例」和「代码检视」之间，页签键沿用文档文件名 `test-report.md`。保留其他页签的相对顺序、显隐条件和旧快照测试中的其余行为。

| 用例 | 文件与方法 | 输入及修订后的预期 |
| --- | --- | --- |
| SC-REQ-DETAIL-02 说明设计许可页签 | `requirements-detail.test.mjs` · `test_SC_REQ_DETAIL_02_说明设计许可页签` | 已有历史报告时点击「自测报告」，通过真实读取入口显示原文。 |
| SC-REQ-DETAIL-03 缺失文档与固定测试页签空态 | 同上 · `test_SC_REQ_DETAIL_03_缺失文档与固定测试页签空态` | 仅有 README 时，许可页签仍隐藏，自测报告页签显示空态。 |
| SC-REQ-TAB-05 页签序列与文案规则 | `requirements-tab-restore.test.mjs` · `test_SC_REQ_TAB_05_页签序列与文案规则` | 多文档条目的固定顺序新增自测报告，并验证名称。 |
| SC-REQ-TABSROW-02 页签集合顺序与条件显隐 | `drawer-tabs-row.test.mjs` · `test_SC_REQ_TABSROW_02_页签集合顺序与条件显隐` | 有报告及无报告的条目都增加固定页签。 |
| SC-DEMO-TAB-01/02 页签按演示文件显隐且紧邻说明 | `req-ui-demo-embed-tab.test.mjs` · `test_SC_DEMO_TAB_01_02_页签按演示文件显隐且紧邻说明` | 有演示的条目增加自测报告，演示页签仍紧邻说明。 |
| COV-DEMO-TAB-01 页签函数矩阵、迟到回调隔离与失败形态 | 同上 · `test_COV_DEMO_TAB_01_页签函数矩阵_迟到回调隔离与失败形态` | 四种文档组合都增加固定页签，保留原来的异步隔离和失败断言。 |

SC-08～SC-10 的输入增加分支基线：领取后由 `atb show` 确认合回目标是 dev。回执中的条目分支名来自合回成功后的工作分支删除检查，并非领取时的目标分支。该检查调用 `git worktree list --porcelain -z`，它发生在本单新增的安装、复验和检视之后，不能作为这三项的测试判据。

### 本轮复验

- CLI 9 例执行后均红灯，退出 1。SC-08～SC-10 的 dev 目标分支基线均通过；后续分别在复验失败反馈、安装失败反馈和主工作区复验断言处失败。
- 页面 9 例执行后均红灯，退出 1。缺少固定自测报告页签，导致页签存在性或完整序列断言失败。执行命令为：

```sh
node --test --test-name-pattern='SC-01|SC-02|SC-12|SC-REQ-DETAIL-0[23]|SC-REQ-TAB-05|SC-REQ-TABSROW-02|SC-DEMO-TAB-01/02|COV-DEMO-TAB-01' scripts/tests/ui/requirements/{self-report-req-20261127-002,requirements-detail,requirements-tab-restore,drawer-tabs-row,req-ui-demo-embed-tab}.test.mjs
```

当前 litenvi-node 的 Git 命令门面对 `git worktree list --porcelain -z` 返回 129，仅实现该命令族的 add/remove。SC-08～SC-10 验证的是清理前的行为；清理分支引用的成功结果无法由当前 Git 门面覆盖。本轮没有模拟该命令的成功结果。

## Git 测试环境升级后的用例影响

本机项目解析到的 litenvi-node 已支持工作区列表和带旧值校验的分支引用删除。以下既有用例按其原本要验证的行为修订，原条目编号和用例编号保留。

| 用例 | 文件与方法 | 输入及预期变化 |
| --- | --- | --- |
| REQ-20261125-005 SC-06 手工收口 | `worktree-lifecycle-req-20261125-005.test.mjs` · `testManualCloseoutMergesGroupsAndRemovesWorktree` | 正常上报后直接验证工作区、分支引用和记录均已删除，保留对提交内容与数量的检查。 |
| SC-07 批量收口 | 同上 · `testBatchCloseoutMergesAndRecordsWorktree` | 正常回执后账本记录 `merged`，同时检查分支引用和工作区记录均已删除。 |
| SC-10 合回后再次上报、SC-24 完成后驳回 | 同上 · `testReportAfterMergeDoesNotRecommit`、`testRejectedAfterDoneRebuildsFromDev` | 前置收口后确认工作区记录已清除，移除夹具手工删分支的步骤。原来的二次上报和重建断言保留。 |
| SC-12 无法核验目标分支 | 同上 · `testMergeBackFailsWhenBoardNotOnDev` | 看板切换到 feature-x 后显式注入工作区列表命令失败，继续验证不快进、保留工作区并转人工。 |
| SC-33 查看中收口并清理失败 | `worktree-drawer-req-20261125-005.test.mjs` · `testWorktreeMergedWhileViewingSwitchesBack` | 显式注入一次分支引用删除失败，验证已合回、目录已删除、路径隐藏，再通过页面重试完成真实清理。 |

本轮收口用例使用的是正常检出 dev 的路径。`git update-ref <ref> <新 SHA> <旧 SHA>` 仍超出当前测试门面的支持范围，涉及目标分支未检出时写引用的场景另行核验。

### 升级后的复验

- `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`：37 例中，既有 28 例通过，本单新增 CLI 9 例仍红灯，退出 1。SC-08、SC-09 的回执现已正常完成合回与清理，红灯定位在尚未实现的复验或安装失败反馈；SC-10 红灯定位在尚未执行主工作区复验。
- `node --test --test-name-pattern='SC-33' scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs`：1 例通过，退出 0。首次注入分支清理失败，随后经页面重试清理成功。
- `npm run lint`：退出 0，0 错误、0 警告。
