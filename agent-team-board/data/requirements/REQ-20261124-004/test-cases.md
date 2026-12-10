# 测试用例 — REQ-20261124-004 下线详情页「批量执行设置」的依赖与 Codex 本项模型，并在原位置增加代码检视报告摘要区

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格文字与 [README.md](./README.md) 的规格清单逐字一致。

## 用例统计

本单登记 15 条用例：新增 11 条，改写 4 条既有用例（方法名保持不变，所属条目的引用仍可定位）。全部经真实页面、真实 atb CLI 或公开 HTTP 接口驱动生产逻辑；存量 `policies.json` 只作为「下线前遗留数据」的初始输入播种，不预置任何被测结果。

首次分析（实现尚未开发）时 15 条均为断言红灯。工作区里已有开发留下的实现，实际结果见下方「运行命令与当前结果」：2026-12-01 复核轮二（refine-3）按文档命令实跑，15 条全部通过——SC-DISPATCH-21 随实现推进转绿；SC-D02 前一轮的红灯经核实是用例自身缺陷（漏了产品「预留 → 认领」两步里的 claim 步骤），补步骤后转绿，判定标准与断言强度不变（见「用例修订记录」）。

| 规格 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| SPEC-01 | SC-01 详情页不再出现批量执行设置 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testBatchSettingsRemovedFromDetail` |
| SPEC-02 | SC-02 条目策略接口按未知接口返回 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testItemPolicyApiRemoved` |
| SPEC-03-1 | SC-03 派发目录初始化不再新建策略文件 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testDispatchInitNoLongerCreatesPolicies` |
| SPEC-03-2 | SC-04 旧策略文件在初始化时被删除 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testLegacyPoliciesFileRemovedOnInit` |
| SPEC-04-1 | SC-BATCH-03 存量依赖条目照常进入批次 | `scripts/tests/ui/batch/batch-lifecycle.test.mjs` / `test_SC_BATCH_03_全受阻建轮就地收尾` |
| SPEC-04-1 | SC-D02 存量依赖记录不再阻止领取后续条目 | `scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` / `testDependentItemKeepsWaiting` |
| SPEC-04-1 | SC-D09 存量依赖条目按队列顺序照常可领 | `scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` / `testIndependentItemDispatchedWhileDependentWaits` |
| SPEC-04-2 | SC-09 AI 开发面板不再提受依赖阻塞 | `scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs` / `testDevelopPanelDropsDependencyBlocked` |
| SPEC-04-2 | SC-10 批次命令输出不再提依赖受阻 | `scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs` / `testBatchCommandsDropDependencyBlocked` |
| SPEC-05-1 | SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目 | `scripts/tests/ui/tasks/dispatch-scheduling.test.mjs` / `test_SC_DISPATCH_21_选单最旧优先与依赖排除` |
| SPEC-05-2 | SC-11 存量本项模型不生效运行模型只取项目设置 | `scripts/tests/ui/tasks/dispatch-scheduling.test.mjs` / `testLegacyItemModelIgnoredByDispatch` |
| SPEC-06-1 | SC-05 检视报告摘要区与页签内容一致 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testReportSummaryMatchesTab` |
| SPEC-06-2 | SC-06 摘要区按钮与页签按钮效果相同 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testReportSummaryActionsMatchTab` |
| SPEC-06-3 | SC-07 未生成报告时从摘要区生成并就地填入 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testGenerateFromSummaryFillsInPlace` |
| SPEC-06-4 | SC-08 重新生成后摘要区与页签同步更新 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` / `testSummaryFollowsRegeneration` |

未覆盖范围：
- SPEC-01 的「任务模块记录页仍能查看执行记录」「列表行的模型配置待处理标记不动」属于保持不变的行为，由既有记录页用例覆盖，本单不重复登记。
- SPEC-05-2 的「以新配置重试本项」保留：由 `scripts/tests/ui/tasks/dispatch.test.mjs` 的既有重试用例覆盖，本轮未改动、不重复登记。
- 使用指引 `skills/agent-team-board/batch-execution.md` 的文字修订随 SPEC-04、SPEC-05 交付，其描述的行为由 SPEC-04、SPEC-05 的用例验证。
- 英文界面只对详情页（SC-01）做了断言；面板与命令输出的英文文案未单独登记。
- SPEC-06-1 的「需求说明文档变更」第四行只在报告带时间线时出现，SC-05 的报告没有时间线，只断言了三行；第四行由「摘要区与页签逐行一致」的比对规则保证，排法以 BUG-20261201-005 定稿为准。

### 测试入口与装配（atb/no-undeclared-entry-in-test）

- 三个用例文件都在 `ui/` 分区：经 `i_openBoard` / `i_openReqBoard` / `i_openDevelop` 实际执行启动命令 `scripts/atb.mjs serve`，并用浏览器导航到 `http://127.0.0.1:{port}/`（端口取自启动结果）。改写的既有用例文件沿用各自分区：`dispatch-scheduling.test.mjs`、`dispatch-running.test.mjs`（`ui/`，经 `i_openBoard`）、`batch-lifecycle.test.mjs`、`batch-commit-confirm-continue-req-20261129-001.test.mjs`（`ui/`，经 `i_openDevelop`）。
- helper 链：`lite-board.mjs`（`i_openBoard`、`i_boardData`、`i_item`、`i_itemDirectory`、`i_clipboard`）→ `req-selectors.mjs`（`i_lane`、`i_openItem`、`i_drawerTab`）；`batch-util.mjs`（`i_openDevelop`、`i_readBatchLedger`、`i_seedBatch`）；`dispatch-world.mjs`（`i_installDispatchHook`、`i_newDispatchRoot`、`i_seedLedgerItem`、`i_seedDispatchSettings`、`i_seedPolicies`、`i_defineWorker`）；`mock-agent.mjs`（`i_createMockAgent`，经 bin 声明的 atb 命令执行 CLI）。
- 环境边界：文件在内存卷（lite-fs）；Node 命令（用例执行与覆盖率命令）经 `mgr.command('node').t_onRun` 提供输出，`t.after` 复位；Codex CLI 经 `i_defineWorker` / `mgr.t_defineUserCommand`；生成中窗口用覆盖率命令闸门制造，不用固定睡眠。

### 既有用例影响

核查范围：`scripts/tests` 全目录按 `policies`、`dependsOn`、`依赖受阻`、`受依赖阻塞`、`deps-blocked`、`modelSelection`（条目层）、`#depSettings`、`cxItemModel`、`/api/item/.../policy` 等关键词检索，并逐个打开核对输入与断言。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-POLICY-01～06（REQ-20261021-001、REQ-20261031-001） | `scripts/tests/ui/requirements/requirements-policy.test.mjs`（6 例） | SPEC-01、SPEC-02 | 只验证依赖选择 / 保存 / 循环依赖、本项模型保存与恢复继承、策略读取失败提示、迟到策略不回填 | 删除整文件：被测功能整体下线，规格已取消该行为；由 SC-01（整块不出现）与 SC-02（接口 404）替代验证 | 已删除，无需执行 |
| T2-lite 条目策略与依赖共存（REQ-20260906-024） | `scripts/tests/ui/tasks/dispatch-model-api.test.mjs` / `test_T2_lite_条目策略与依赖共存` | SPEC-02 | 经条目策略 API 保存模型与依赖并断言 200 | 删除该例：接口下线；由 SC-02 替代验证。同文件 T1-lite（项目级设置）不受影响，保留 | `node --test scripts/tests/ui/tasks/dispatch-model-api.test.mjs`（剩余 1 例通过） |
| SC-DISPATCH-19 空队列与依赖等待真实文案（REQ-20261031-004） | `scripts/tests/ui/tasks/dispatch-running.test.mjs` / `test_SC_DISPATCH_19_空队列与依赖等待真实文案` | SPEC-05-1 | 原用例的「依赖阻塞」分支断言「依赖阻塞：2 项」与 `waiting.kind === 'deps-blocked'` | 改写：删去依赖分支，只保留空队列口径（方法名不变）；依赖不再阻塞由 SC-DISPATCH-21 验证。改写后为护栏用例，当前绿灯，不登记 | `node --test --test-name-pattern="SC-DISPATCH-19" scripts/tests/ui/tasks/dispatch-running.test.mjs`（通过） |
| SC-DISPATCH-21 选单最旧优先与依赖排除（REQ-20260906-003） | `scripts/tests/ui/tasks/dispatch-scheduling.test.mjs` / `test_SC_DISPATCH_21_选单最旧优先与依赖排除` | SPEC-05-1 | 原断言依赖项零 run、`waiting.kind === 'deps-blocked'`、count 为 1 | 改写（方法名不变）：旧策略标记依赖的需求照常得到 run，等待原因为 `empty`；submitted 零 run 的断言保留 | 见下方 SC-DISPATCH-21 |
| SC-BATCH-03 全受阻建轮就地收尾（REQ-20261031-004） | `scripts/tests/ui/batch/batch-lifecycle.test.mjs` / `test_SC_BATCH_03_全受阻建轮就地收尾` | SPEC-04-1 | 原断言批次「已结束」、零运行记录 | 改写（方法名不变）：批次为待启动、恰建一轮、候选含该条目；「恰建一轮」断言保留 | 见下方 SC-BATCH-03 |
| SC-D02 依赖待确认提交条目的后续条目继续等待（REQ-20261129-001） | `scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` / `testDependentItemKeepsWaiting` | SPEC-04-1 | 原断言 next 退出码非 0、提示「依赖受阻 1 项」、B 保持已计划 | 改写（方法名不变，REQ-20261129-001 的引用仍可定位）：next 领到 B、worker 认领后 B 进入实施中；「A 的确认记录仍 waiting」断言保留。复核轮二补上漏掉的 claim 步骤并新增「领到的正是 B」断言（见用例修订记录） | 见下方 SC-D02 |
| SC-D09 待确认提交期间独立条目可领而依赖条目继续等待（REQ-20261129-001） | 同上文件 / `testIndependentItemDispatchedWhileDependentWaits` | SPEC-04-1 | 原断言领到 C、B 保持已计划 | 改写（方法名不变）：按队列顺序领到 B，C 保持已计划；批次运行与 A 等待确认的断言保留 | 见下方 SC-D09 |
| 测试辅助 `req-selectors.mjs` | `i_SEL.dep*`、`i_SEL.itemModel*`、`i_depOption` | SPEC-01 | 只被已删除的 requirements-policy 用例使用 | 删除这些选择器 | — |
| 测试辅助 `dispatch-world.mjs` | `i_seedPolicies` | SPEC-03、SPEC-04、SPEC-05 | 仅播种旧策略文件 | 保留并更新注释：只作为存量遗留数据的初始输入 | — |

未受影响的核对结果：`dispatch.test.mjs`、`dispatch-timeout.test.mjs` 不使用条目策略或依赖，只在运行记录里出现 `blocked` 阶段（worker 受阻回执，不在删除范围），保持不变。

### 运行命令与当前结果

```bash
node --test scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
node --test scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs
node --test --test-name-pattern="SC-DISPATCH-21|SC-11" scripts/tests/ui/tasks/dispatch-scheduling.test.mjs
node --test --test-name-pattern="SC-BATCH-03" scripts/tests/ui/batch/batch-lifecycle.test.mjs
node --test --test-name-pattern="SC-D02|SC-D09" scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
node --test scripts/tests/ui/tasks/dispatch-running.test.mjs scripts/tests/ui/tasks/dispatch-model-api.test.mjs
npx eslint <上述测试文件> scripts/tests/lib/req-selectors.mjs scripts/tests/lib/dispatch-world.mjs
```

首次分析轮（实现尚未开发）：上述 15 条登记用例全部红灯，失败点均为 node:assert 断言（当时实现仍渲染「批量执行设置」、策略接口仍 200、仍新建 / 读取 policies.json、仍按依赖跳过条目、运行模型仍取本项指定、基本信息尚无摘要区）。

2026-12-01 复核轮一：工作区已有开发实现（未合入 dev），按上述命令实跑 13 条通过，SC-D02、SC-DISPATCH-21 两条红灯（当时记录为「实现未做完整」）。

2026-12-01 复核轮二（refine-3，同一工作区，实现已进一步推进）：按上述命令实际执行，15 条全部通过；登记测试文件与辅助库 eslint 0 错误 0 警告。与前一轮的差异：

- SC-DISPATCH-21 已随实现推进转绿（登记过依赖的需求照常得到 run，等待原因为队列已空），用例本身没有改动。
- SC-D02 的红灯核实为用例缺陷而非实现缺口：`batch next` 只做「预留」，条目要等 worker 执行独立的 `atb claim` 才进入实施中（命令输出自带「下一步：claim 同一 owner」；同文件 SC-D01 / SC-D04 / SC-D05 及改写前的原用例都是这个两步口径）。已在用例中补上 claim 步骤（见「用例修订记录」）。
- 护栏用例 SC-DISPATCH-19、T1-lite 绿灯。

### 用例修订记录（2026-12-01 复核轮）

本轮只修正用例自身的缺陷，判定标准与断言强度不变：

| 用例 | 原缺陷 | 修正 |
| --- | --- | --- |
| SC-01 | 切回中文时等待 `html[lang="zh"]`，而产品写入的是 `zh-CN`（`scripts/web/i18n.js`），等待必然超时 | 改为等待 `zh-CN`，与既有用例 `item-report.test.mjs` 一致；断言部分不变 |
| SC-05 | 位置判断里 DOM 元素直接参与位运算，结果恒为 false，断言永远不可能通过 | 两段位置关系分别取布尔再相与；断言「摘要区在操作按钮行之后、文档区域之前」不变 |
| SC-08 | 用文件名「过期配置文件.mjs」是否出现在行文字里区分新旧报告，但行文字只有类别与计数（文件名在「详情」弹层里）；且从基本信息按钮生成后会切到页签，基本信息页签隐藏，此时要求摘要区行可见不成立 | 用「配置变更」行的计数区分（旧报告新增 1，真实生成的新报告新增 0）；先在页签读新报告行，再切回基本信息读摘要区行并逐行比对 |
| SC-10 | 连续两次 `batch create` 并期待第二次幂等成功；但已有待启动批次时再次创建会按「同一时间只一轮执行」拒绝（REQ-20260913-003 既有行为，dev 相同），与本单规格无关 | 只创建一次（`--json`），同一次输出既查文本不含「受依赖阻塞」也查结果不带受阻计数 |

### 用例修订记录（2026-12-01 复核轮二，refine-3）

| 用例 | 原缺陷 | 修正 |
| --- | --- | --- |
| SC-D02 | `batch next` 只做「预留」，条目要等 worker 执行独立的 `atb claim` 才进入实施中（命令输出自带「下一步：claim 同一 owner」；同文件 SC-D01 / SC-D04 / SC-D05 及改写前的原用例均为两步口径）。改写版在仅执行 next 后就断言 B 为 in-progress，红灯实为用例缺陷而非实现缺口 | 在 next 与状态断言之间补上真实的 `claim REQ-20261001-001 --by dep-worker` 步骤，并新增「输出已预留 REQ-20261001-001」断言；原 5 条断言全部保留，强度只增不减，方法名不变 |

## 具体用例

每项规格的文字与 README 规格清单逐字一致；用例写明准备数据、入口操作与预期。

### SPEC-01 详情页删除「批量执行设置」整块

详情页删除「批量执行设置」整块。前置环境：任意需求或 Bug 的详情页「基本信息」页签，包括存量项目里曾配置过依赖或本项模型的条目。操作：打开条目详情，并在中英文界面各看一次。预期结果：基本信息里不再有「批量执行设置」及其中的依赖多选与搜索、「保存依赖」、「最近 Zcode 执行 / 最近 Codex 执行 · 查看执行记录」、「模型配置待处理」、「Codex 模型」、「保存本项模型设置」；页面不再请求条目策略接口；元信息、状态提示与操作按钮行、下属 Bug 列表、文档页签照常显示且无报错。只删详情页里的这几行展示：执行记录本身、任务模块的记录页、列表行的「模型配置待处理」标记都不动；对应中英文文案一并删除。


#### 正常流程

##### SC-01 详情页不再出现批量执行设置

需求（带下属 Bug）与 Bug 各打开一次详情，中英文各看一次；断言没有该块的容器与文字、不请求策略接口、下属 Bug 列表与操作按钮行照常。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testBatchSettingsRemovedFromDetail"}
```

### SPEC-02 条目策略接口删除

条目策略接口删除。前置环境：服务运行中，条目已存在。操作：请求 `GET /api/item/{编号}/policy` 与 `POST /api/item/{编号}/policy`。预期结果：两者都按未知接口返回 404，错误说明为「未知接口」；请求不产生任何落盘（不新建也不改写策略文件）。


#### 正常流程

##### SC-02 条目策略接口按未知接口返回

对已存在条目发 GET 与 POST 策略请求；断言 404、错误说明为未知接口、不留下策略文件。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testItemPolicyApiRemoved"}
```

### SPEC-03 策略文件 `policies.json` 停用与清理

策略文件 `policies.json` 停用与清理。前置环境：依赖和本项模型都存在 `runtime/dispatch/policies.json`，这个文件只存这两项设置。下线后不再读写它。

本项是这一组的总说明，具体行为与用例在子项里逐条列出：
- SPEC-03-1：SC-03 派发目录初始化不再新建策略文件
- SPEC-03-2：SC-04 旧策略文件在初始化时被删除

下面重复登记第一个子项的用例引用，便于按编号找到用例：

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testDispatchInitNoLongerCreatesPolicies"}
```

### SPEC-03-1 首次初始化不再新建

首次初始化不再新建。前置环境：全新项目，派发目录 `runtime/dispatch/` 尚不存在。操作：执行一次会初始化派发目录的动作（如 `atb batch create`）。预期结果：目录创建成功，`settings.json`（计数器）与 `worker-spec.md`（执行规范）照常生成，`policies.json` 不再新建。


#### 正常流程

- SC-03 派发目录初始化不再新建策略文件

全新看板一条已计划条目，经真实 atb CLI 建批次；断言批次创建成功、settings.json 与 worker-spec.md 存在、policies.json 不存在、输出不含「受依赖阻塞」。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testDispatchInitNoLongerCreatesPolicies"}
```

### SPEC-03-2 旧文件在初始化时删除

旧文件在初始化时删除。前置环境：存量项目的派发目录里留有旧的 `policies.json`。操作：执行一次会初始化派发目录的动作（如 `atb batch create`）。预期结果：该文件被删除。它是本地应用数据，不进 git，删除后无法找回，但其中只有这两项已下线的设置，没有找回的必要（已确认清理）。


#### 正常流程

- SC-04 旧策略文件在初始化时被删除

已计划条目 + 旧 policies.json（依赖未完成前置条目），经真实 atb CLI 建批次；断言候选数为 1、旧文件被删除、结果不带受阻计数。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testLegacyPoliciesFileRemovedOnInit"}
```

### SPEC-04 「AI 开发」不再区分受依赖阻塞的条目

「AI 开发」不再区分受依赖阻塞的条目。前置环境：所有已计划且未认领的条目进入候选，包括存量 `policies.json` 里曾配置过前置条目（前置未人工验收）的条目。

本项是这一组的总说明，具体行为与用例在子项里逐条列出：
- SPEC-04-1：SC-BATCH-03 存量依赖条目照常进入批次（改写，REQ-20261031-001 原用例）
- SPEC-04-1：SC-D02 存量依赖记录不再阻止领取后续条目（改写，REQ-20261129-001 原用例）
- SPEC-04-1：SC-D09 存量依赖条目按队列顺序照常可领（改写，REQ-20261129-001 原用例）
- SPEC-04-2：SC-09 AI 开发面板不再提受依赖阻塞
- SPEC-04-2：SC-10 批次命令输出不再提依赖受阻

下面重复登记第一个子项的用例引用，便于按编号找到用例：

```code-ref-js
{"path": "scripts/tests/ui/batch/batch-lifecycle.test.mjs", "method": "test_SC_BATCH_03_全受阻建轮就地收尾"}
```

### SPEC-04-1 领取不再跳过

领取不再跳过。前置环境：已计划条目在存量策略里登记了未完成的前置条目，批次已建或待启动。操作：worker 执行 `atb batch next`（或在面板点「启动」）。预期结果：所有已计划且未认领的条目按创建时间从早到晚领取，不再跳过曾配置依赖的条目；输出不含「依赖受阻」。


#### 正常流程

- SC-BATCH-03 存量依赖条目照常进入批次（改写，REQ-20261031-001 原用例）

已计划条目 + 旧策略文件，在「AI 开发」面板点「启动」；断言批次为待启动、恰建一轮、候选包含该条目。

```code-ref-js
{"path": "scripts/tests/ui/batch/batch-lifecycle.test.mjs", "method": "test_SC_BATCH_03_全受阻建轮就地收尾"}
```


#### 异常流程（存量旧配置）

- SC-D02 存量依赖记录不再阻止领取后续条目（改写，REQ-20261129-001 原用例）

待确认提交的 A、已计划的 B、旧策略登记 B 依赖 A；worker 执行 atb batch next 再 claim；断言领到的正是 B、输出不含「依赖受阻」、认领后 B 进入实施中并有认领人、A 仍等待确认。

```code-ref-js
{"path": "scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs", "method": "testDependentItemKeepsWaiting"}
```

- SC-D09 存量依赖条目按队列顺序照常可领（改写，REQ-20261129-001 原用例）

B 在队列顺序里排在 C 前，旧策略登记 B 依赖待确认的 A；batch next 一次；断言领到 B、C 保持已计划无认领人、批次继续运行、A 仍等待确认。

```code-ref-js
{"path": "scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs", "method": "testIndependentItemDispatchedWhileDependentWaits"}
```

### SPEC-04-2 展示与命令输出去掉受阻信息

展示与命令输出去掉受阻信息。前置环境：已计划条目在存量策略里登记了未完成的前置条目。操作：打开任务模块「AI 开发」面板并点「启动」，再执行 `atb batch create`、`atb batch check`、`atb batch summary`。预期结果：面板统计里只有「已计划候选」，不再有「受依赖阻塞」；启动提示里不再有受阻数；`atb batch create` 的文本输出不再有「受依赖阻塞 N」、结果不再带受阻计数；`atb batch check` 与 `atb batch summary`（即派发摘要 brief）结果里不再有「依赖受阻 N 项」和受阻待处理计数。执行记录里的「受阻」是 worker 上交的受阻回执，属于另一种状态，不在删除范围，照常展示。


#### 正常流程

- SC-09 AI 开发面板不再提受依赖阻塞

两条已计划条目 + 旧策略文件，打开「AI 开发」面板并点「启动」；断言统计不含「受依赖阻塞」、启动提示不含受阻数、两条都进入批次候选。

```code-ref-js
{"path": "scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs", "method": "testDevelopPanelDropsDependencyBlocked"}
```

- SC-10 批次命令输出不再提依赖受阻

同一数据经真实 atb CLI 执行 batch create --json（只建一次）、check、summary；断言创建输出不含「受依赖阻塞」、counts 无 blocked、check / summary 结果不含「依赖受阻」、无 blockedPending / blockedCount。

```code-ref-js
{"path": "scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs", "method": "testBatchCommandsDropDependencyBlocked"}
```

### SPEC-05 Codex 后台自动派发不再看依赖与本项模型

Codex 后台自动派发不再看依赖与本项模型。前置环境：存量项目可能仍开着已隐藏的「Codex 后台自动派发」（入口已隐藏，REQ-20260908-020），旧的 `policies.json` 里可能留有依赖或本项模型。

本项是这一组的总说明，具体行为与用例在子项里逐条列出：
- SPEC-05-1：SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目（改写，REQ-20260906-003 原用例）
- SPEC-05-2：SC-11 存量本项模型不生效运行模型只取项目设置

下面重复登记第一个子项的用例引用，便于按编号找到用例：

```code-ref-js
{"path": "scripts/tests/ui/tasks/dispatch-scheduling.test.mjs", "method": "test_SC_DISPATCH_21_选单最旧优先与依赖排除"}
```

### SPEC-05-1 选单不再检查依赖

选单不再检查依赖。前置环境：多条已计划条目，其中一条在存量策略里登记了未完成的前置条目；另有一条未接受的条目作对照。操作：开启自动派发，等调度器跑完进入等待。预期结果：三条已计划条目按创建时间从早到晚各得到一次运行，登记过依赖的条目不再被排除；未接受条目仍不派发；跑完后的等待原因是「队列已空」，不再出现「依赖阻塞」等待状态和对应文案。


#### 正常流程

- SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目（改写，REQ-20260906-003 原用例）

最旧 Bug、需求、旧策略标记依赖的需求、未接受条目各一条，开启自动派发等调度器进入等待；断言三条已计划条目按最旧序各得一 run、未接受条目零 run、等待原因为队列已空。

```code-ref-js
{"path": "scripts/tests/ui/tasks/dispatch-scheduling.test.mjs", "method": "test_SC_DISPATCH_21_选单最旧优先与依赖排除"}
```

### SPEC-05-2 运行模型只取项目设置

运行模型只取项目设置。前置环境：条目在存量策略里指定了本项模型（如 `fake-mini`），项目设置显式指定另一模型与推理强度（如 `test-model` / `high`）。操作：开启自动派发让该条目跑完。预期结果：条目正常被派发并上报完成；运行记录的模型快照是项目设置里的模型与强度，来源为项目设置，不再是「本项指定优先」。「以新配置重试本项」保留，新配置只作用于这一次执行，不再写成本条目的设置（设计阶段可调整）。


#### 正常流程

- SC-11 存量本项模型不生效运行模型只取项目设置

已计划条目在旧策略里指定 fake-mini，项目设置显式 test-model / high，开启自动派发跑完；断言条目被派发上报、运行记录模型快照为 test-model / high、来源 project-explicit。「以新配置重试本项」保留的既有用例在 dispatch.test.mjs，本轮未改动。

```code-ref-js
{"path": "scripts/tests/ui/tasks/dispatch-scheduling.test.mjs", "method": "testLegacyItemModelIgnoredByDispatch"}
```

### SPEC-06 基本信息新增「代码检视报告摘要」区

基本信息新增「代码检视报告摘要」区。前置环境：「批量执行设置」删除后，在它原来的位置——「基本信息」页签里、下属 Bug 列表之后、文档页签区域之前——增加一块「代码检视报告摘要」，把「代码检视」页签的信息整合到这里展示，不用切换页签就能看到检视结果。数据来源是同一份报告：摘要区和页签读同一些文件（`dev-changes.md`、`coverage-report.md`），不重复生成、不另存一份数据。

本项是这一组的总说明，具体行为与用例在子项里逐条列出：
- SPEC-06-1：SC-05 检视报告摘要区与页签内容一致
- SPEC-06-2：SC-06 摘要区按钮与页签按钮效果相同
- SPEC-06-3：SC-07 未生成报告时从摘要区生成并就地填入
- SPEC-06-4：SC-08 重新生成后摘要区与页签同步更新

下面重复登记第一个子项的用例引用，便于按编号找到用例：

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testReportSummaryMatchesTab"}
```

### SPEC-06-1 已生成报告时的位置与内容

已生成报告时的位置与内容。前置环境：条目目录已有 `dev-changes.md` 与 `coverage-report.md`。操作：打开条目详情的「基本信息」。预期结果：摘要区出现在操作按钮行之后、文档区域之前，显示报告生成时间、「关键代码变更」（配置 / 测试用例 / 公开接口 / 需求说明文档四行，各带新增 / 修改 / 删除的按文件计数和「详情」按钮）、「测试用例覆盖率」（统计口径、用例总数与通过 / 失败、覆盖率；「复制」「查看代码」按钮），逐行文字与「代码检视」页签一致。「代码检视」页签保留不变，内容与摘要区同源。四行摘要和弹层的排法以 BUG-20261201-005 的定稿为准。


#### 正常流程

- SC-05 检视报告摘要区与页签内容一致

条目目录已有 dev-changes.md 与 coverage-report.md，打开基本信息再切到页签；断言摘要区在操作按钮行之后、文档区域之前，含生成时间、关键代码变更各行（本例报告没有时间线，只有配置 / 测试用例 / 公开接口三行）与用例总数，逐行文字与页签一致，页签保留，报告未被改写。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testReportSummaryMatchesTab"}
```

### SPEC-06-2 摘要区按钮与页签按钮效果相同

摘要区按钮与页签按钮效果相同。前置环境：同 SPEC-06-1，报告含未覆盖行。操作：在摘要区点「详情」「复制」「查看代码」，再在页签点「复制」比对。预期结果：「详情」在当前页面打开与页签相同的变更明细弹层；「查看代码」在当前页面打开未覆盖源码弹层；摘要区与页签「复制」写出的文本相同（带上所看条目的编号）。


#### 正常流程

- SC-06 摘要区按钮与页签按钮效果相同

报告含 demo.mjs 第 2 行未覆盖；在摘要区点「详情」「查看代码」「复制」，再在页签点「复制」；断言两个弹层在当前页面打开并显示对应内容，两处复制文本相同且带条目编号。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testReportSummaryActionsMatchTab"}
```

### SPEC-06-3 未生成与生成中

未生成与生成中。前置环境：条目尚无检视报告（待测试条目，开发中且 Agent 已上报）。操作：看摘要区；点摘要区的「代码检视」生成，期间再看两处按钮。预期结果：还没生成报告时摘要区显示「尚未生成代码检视报告」和一个「代码检视」按钮，点它生成；生成期间摘要区按钮与基本信息里原有的「代码检视」按钮都显示「检视中…」并禁用（两处状态同步）；完成后摘要区自动填入内容，不需要刷新页面，从摘要区点的不切换页签；基本信息原有的「代码检视」按钮保留，从它点的仍按原行为完成后切到「代码检视」页签。


#### 正常流程

- SC-07 未生成报告时从摘要区生成并就地填入

待测试条目尚无报告；摘要区先显示未生成提示与按钮；挂起覆盖率命令后点摘要区按钮，断言两处按钮「检视中…」禁用；放行后断言摘要区自动填入、两处按钮恢复、报告真实落盘、页面未刷新且仍停留基本信息、页签与摘要区一致。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testGenerateFromSummaryFillsInPlace"}
```

### SPEC-06-4 同源更新

同源更新。前置环境：条目带着一份上一次生成的检视报告。操作：在基本信息点原有的「代码检视」重新生成。预期结果：生成前摘要区显示旧报告；重新生成后摘要区随之换成新报告，与页签逐行一致，任一处重新生成后另一处随之更新。


#### 正常流程

- SC-08 重新生成后摘要区与页签同步更新

待测试条目带旧报告；先确认摘要区的「配置变更」行是新增 1，再点基本信息的「代码检视」重新生成；断言完成后切到页签、页签显示新报告，切回基本信息后摘要区的「配置变更」行变成新增 0 且与页签逐行一致。

```code-ref-js
{"path": "scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs", "method": "testSummaryFollowsRegeneration"}
```
