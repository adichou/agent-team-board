# 测试用例 — BUG-20261129-006 上报测试报告时不再要求 Agent 填写覆盖率

本文件说明本单验证什么、怎么验证、现在是什么结果。对应的行为说明见 [README.md](./README.md) 的「预期行为」。

## 用例统计

**总数：8 条红灯用例（SC-01～SC-08），另有 1 条护栏用例不登记。** 8 条红灯用例本轮全部实际运行，均为「断言失败」的有效红灯（功能未实现）；lint 0 错误 0 警告。

**交回分析后的修订（2026-11-29，refine-22）**：开发反馈 SC-01 的红灯来自用例自身——它对 `atb show` 的整段输出断言「不含『覆盖率』」，而输出的第一行是条目标题，夹具标题「旧版本带覆盖率上报」正好含这个词，所以无论实现对不对都会失败。核实成立（实际运行：失败信息里只有标题那一行）。修订：把该断言收窄到「最近报告」一行（与 SC-02 同口径），并明确该行不得出现任何百分比。断言没有放宽——修复前该行会输出「覆盖率 0%」，仍会失败；只是不再被与预期无关的标题文字误伤。

| 预期行为 | 用例 | 数量 | 测试文件 |
| --- | --- | --- | --- |
| EXPECT-01 上报不再记入自报覆盖率 | SC-01 | 1 | `scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs` |
| EXPECT-02 命令说明与提示词不再引导填覆盖率 | SC-03、SC-06、SC-07、SC-08（SC-02 关联） | 4（+1 关联） | bin/agent、ui/tasks 下的本单测试文件 |
| EXPECT-03 基本信息页不再展示自报覆盖率 | SC-04、SC-05 | 2 | `scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs` |
| EXPECT-04 异常与兼容 | SC-02（存量旧数据在 `atb show` 不再输出）、SC-01（旧参数被忽略，归 EXPECT-01） | 关联 | bin/agent 下的本单测试文件 |

**测试入口与分区**（项目启用 `atb/no-undeclared-entry-in-test`）：

- `scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs`：bin 分区。经 `litenvi-node/lite-child_process.mjs` 启动真实 `atb` 命令（`atb` 由 `package.json.bin` 声明，经 `i_installedAtbEnv` 标准安装到内存卷），执行 `report`、`show`、`--help`。
- `scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs`：ui 分区。`i_openBoard` 执行启动命令 `atb serve` 并导航到首页 `http://127.0.0.1:{port}/?project=…`；在真实页面切「待测试」档、打开详情抽屉。
- `scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs`：ui 分区。同一启动与首页；任务页启动开发批次、自动派发视图开启派发、`POST /api/batch/continue`。
- 调用的 helper 链：`lite-board.mjs`（`i_openBoard` / `i_openReqBoard` / `i_boardData` / `i_item`）、`req-selectors.mjs`（`i_lane` / `i_openItem` / `i_SEL`）、`dispatch-world.mjs`（`i_installDispatchHook` / `i_newDispatchRoot` / `i_seedLedgerItem` / `i_seedDispatchSettings` / `i_defineWorker` / `i_releaseHangs`）、`installed-atb.mjs`（`i_installedAtbEnv`）。

**环境边界**：文件、进程、Git、HTTP 均经 litenvi-node 门面（`lite-fs`、`lite-child_process`、`lite-cmd-*`）；worker 为命令边界上的假 CLI（`i_defineWorker`），其认领与上报仍执行真实 `atb` 命令。没有替换任何自研业务函数，没有预置上报结果。未发现 litenvi 能力缺口。

**实际运行命令与当前结果**（在条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs
node --test scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs
node --test scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs
node --test --test-name-pattern="SC-REQ-TABSROW-07" scripts/tests/ui/requirements/drawer-tabs-row.test.mjs
node --test --test-name-pattern="SC-REQ-ASSOC-01" scripts/tests/ui/requirements/requirements-associations.test.mjs
npx eslint <上述文件> --max-warnings 0
```

- 首轮分析（refine-19，停放工作区里还没有实现时）：三个本单测试文件 9 条中 8 条红灯（SC-01～SC-08），1 条护栏绿灯；lint 通过。
- 交回分析后（refine-22，工作区里已有开发的实现）：三个本单测试文件 9 条全部绿灯（SC-01 修订断言后转绿）；两条被修订的既有用例 SC-REQ-TABSROW-07、SC-REQ-ASSOC-01 也绿灯；5 个文件 lint 0 错误 0 警告。这些绿灯是对照开发现场实现的结果，不代表人工验收通过。

- 再次领取复核（2026-11-29，refine-26）：领取原因「涉及 UI 需界面展示」是批次创建时的旧标记，`ui-demo.html` 已存在且 README 已链接，不需要补。本轮没有新增或修订引用块；重跑三个本单测试文件 9 条全部绿灯（工作区里留着开发现场实现，绿灯不代表人工验收通过），lint 0 错误 0 警告。`--coverage` 非法值口径仍没有任何人工作答，继续列为待确认。

**用例影响（既有用例核查）**

核查范围：`scripts/tests` 下所有提到 `coverage`、`lastReport`、`--coverage`、`覆盖率 N%` 的用例，逐条读断言后判定。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-ASSOC-01 待测试报告元信息与无提交标记 | `scripts/tests/ui/requirements/requirements-associations.test.mjs` / `test_SC_REQ_ASSOC_01_待测试报告元信息与无提交标记` | EXPECT-03 第 1 点：最近报告不再显示自报覆盖率 | 输入不变（存量数据 `lastReport.coverage = 85`）；原预期「详情含 85%」改为「最近报告一行只有时间、详情不含 85%」；「请人工测试」「未提交」预期不变 | **修改**：原断言把缺陷现象（显示 85%）当正确结果，按新预期改写 | `node --test --test-name-pattern="SC-REQ-ASSOC-01" scripts/tests/ui/requirements/requirements-associations.test.mjs` |
| SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵 | `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` / `test_SC_REQ_TABSROW_07_f_renderDrawer_全形态渲染矩阵` | EXPECT-03 第 2 点：上报通知不再带覆盖率 | 输入不变（`bugChild` 的 `lastReport.coverage = 85`）；原预期「通知含 覆盖率 85%」改为「通知含 Agent 已上报完成、不含 覆盖率」；矩阵其余断言不变 | **修改**：同上，按新预期改写 | `node --test --test-name-pattern="SC-REQ-TABSROW-07" scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` |
| SC-AGENT-04 例外收尾：report 落账… | `scripts/tests/bin/agent/dev-closeout.test.mjs` / `test_SC_AGENT_04_…` | EXPECT-01 第 3 点（不能改变的行为） | 无：它断言不带 `--coverage` 上报后 `lastReport.coverage === null`，与新预期一致 | **保留** | 本轮未重跑（不涉及改动） |
| SC-REQ-FLOW-07 / 08 / 14、SC-REQ-TABSROW-07 其余部分 | `requirements-transitions.test.mjs`、`drawer-tabs-row.test.mjs` | 无 | 只把 `lastReport.coverage` 当播种数据，不断言覆盖率展示 | **保留** | 本轮未重跑 |
| 「代码检视」页相关用例（req-detail-testcase、case-count-consistency、uncovered-source 等） | `scripts/tests/ui/requirements/` 下多文件 | 无（EXPECT-03 第 4 点：实测覆盖率保持不变） | 验证的是代码检视页的实测报告，与自报数字无关 | **保留** | 本轮未重跑 |

没有用例因为「难通过」被删除或放宽；两条修订都是把「显示自报覆盖率」的旧预期换成新预期，其余断言数量不减。

## 具体用例

### EXPECT-01 上报不再要求也不能记入自报覆盖率

#### 正常流程

护栏（不登记、不计入统计）：`report-coverage-bug-20261129-006.test.mjs` 里的「护栏：不带覆盖率上报成功且报告与账本没有覆盖率数字」——不带 `--coverage` 上报。当前实现已满足（报告写「未统计」、账本无数字），本轮绿灯；它防止修复时把正常上报弄坏。

##### SC-01 带 --coverage 0 上报被忽略且不报错

- 对应预期：EXPECT-01 第 2 点；关联 EXPECT-02 第 3 点、EXPECT-04 第 1 点。
- 前置数据：in-progress 的 Bug 条目（内存卷播种）。
- 入口操作：真实 `atb report BUG-20261129-006 --coverage 0 --summary "未测量覆盖率" --by fixture-dev`，随后 `atb show BUG-20261129-006`。
- 预期：退出码 0；回显不含「覆盖率 0%」；`lastReport.coverage` 不是数字；最后一条历史记录不含「覆盖率」；test-report.md 不含「覆盖率：0%」；`show` 输出含「最近报告：」行，且**该行**不含任何百分比（只核对这一行，不核对含标题的整段输出——交回分析后修订）。
- 独立观测：状态文件 `runtime/status/<ID>.json`、条目目录 `test-report.md`、命令标准输出。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs","method":"testLegacyCoverageFlagIsIgnored"}
```

#### 异常流程

##### SC-02 存量旧覆盖率数据不再输出

- 对应预期：EXPECT-03 第 3 点的命令行侧（存量数据不迁移、不展示）；关联 EXPECT-02 第 3 点。
- 前置数据：in-progress 条目，状态文件里已存 `lastReport.coverage = 0`、`framework = 'node:test'`，历史记录含「（覆盖率 0%）」。
- 入口操作：真实 `atb show BUG-20261129-006`。
- 预期：「最近报告」行保留上报时间与框架名，不含「覆盖率」「0%」。
- 独立观测：命令标准输出。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs","method":"testLegacyStoredCoverageIsNotShown"}
```

### EXPECT-02 命令说明与提示词不再引导填写覆盖率

#### 正常流程

##### SC-03 帮助与用法说明不再列出 --coverage

- 对应预期：EXPECT-02 第 1 点。
- 前置数据：任意已初始化看板。
- 入口操作：真实 `atb --help`；真实 `atb report`（缺编号）。
- 预期：帮助里 `report` 一行不含 `--coverage`，仍含 `--framework`、`--summary`；缺编号时非零退出、输出含 `atb report <ID>`、不含 `--coverage`。
- 独立观测：命令标准输出与退出码。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs","method":"testHelpAndUsageOmitCoverageFlag"}
```

##### SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage

- 对应预期：EXPECT-02 第 2 点（执行规范快照与主调度提示词）。
- 前置数据：一条已计划需求；内存 Git 仓库（main + dev）。
- 入口操作：任务页「AI 开发」模式点「启动任务」，打开「提示词」分区读取主调度提示词。
- 预期：主调度提示词引用 `worker-spec.md` 且不含 `--coverage`；系统新复制到 `runtime/dispatch/worker-spec.md` 的执行规范里，上报步骤保留 `--summary` 与 `--run <runId>`，不含 `--coverage`。
- 独立观测：页面 `#batchPrompt` 文本、数据目录里的 `worker-spec.md` 文件内容（命令写出的产物）。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs","method":"testManualBatchPromptAndSpecOmitCoverageFlag"}
```

##### SC-07 自动派发的执行者提示词不再要求填写覆盖率

- 对应预期：EXPECT-02 第 2 点（自动派发提示词）。
- 前置数据：独立项目根内一条已计划 Bug、派发设置指向 worker 假 CLI。
- 入口操作：派发视图开启开关；worker（命令边界假 CLI）认领并用真实 `atb report` 上报。
- 预期：运行到达 `reported`；`runs/<runId>/prompt.md` 的上报步骤含 `--framework`、`--summary`、`--run <本次 runId>`，整份提示词不含 `--coverage`。
- 独立观测：运行账本 `runs/<runId>/run.json`、调度器写出的 `prompt.md`。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs","method":"testDispatchWorkerPromptOmitsCoverageFlag"}
```

##### SC-08 受阻续接提示词不再要求填写覆盖率

- 对应预期：EXPECT-02 第 2 点（续接提示词）。
- 前置数据：已结束的批次、原代理持有的 in-progress 条目、一条 `blocked` 运行记录。
- 入口操作：`POST /api/batch/continue`，请求体 `{ runId }`。
- 预期：返回 200、`ok: true`；提示词沿用「原认领身份 原代理」；上报步骤含 `--summary`，整份提示词不含 `--coverage`。
- 独立观测：接口响应里的 `prompt`。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs","method":"testContinuePromptOmitsCoverageFlag"}
```

#### 异常流程

本组无适用的异常分支：命令说明与提示词是纯文本生成，不涉及失败、取消、超时或竞态。

### EXPECT-03 基本信息页不再展示自报覆盖率

#### 正常流程

##### SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留

- 对应预期：EXPECT-03 第 1～3 点。
- 前置数据：in-progress 条目，`lastReport = { coverage: 0, framework: 'node:test', at: 2026-11-29T06:39:00Z }`。
- 入口操作：「需求」页切「待测试」档，点开条目详情。
- 预期：「最近报告」一行显示上报时间（浏览器本地「月-日 时:分」）与 `node:test`，不含 `%`；绿色通知含「Agent 已上报完成」「请人工测试」，不含「覆盖率」和 `%`。
- 独立观测：真实页面文本。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs","method":"testLegacyZeroCoverageHiddenWithFrameworkKept"}
```

##### SC-05 存量旧覆盖率 85 不再显示且无框架时只显示时间

- 对应预期：EXPECT-03 第 1～2 点。
- 前置数据：in-progress 条目，`lastReport = { coverage: 85, framework: '' }`。
- 入口操作：同 SC-04。
- 预期：「最近报告」一行整行匹配「最近报告 + 月-日 时:分」，没有百分比和多余分隔符；通知为「Agent 已上报完成，请人工测试」；详情仍显示认领者。
- 独立观测：真实页面文本。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs","method":"testLegacyNonZeroCoverageHiddenWithoutFramework"}
```

#### 异常流程

本组无适用的异常分支：文字随条目详情一次返回，没有独立的加载态或失败态。英文界面的同步清理（EXPECT-03 第 5 点）由既有 i18n 用例守护，本单未新增英文界面用例。

## 未覆盖范围

- EXPECT-04 第 2 点（`--coverage` 越界或非数字值的处理）：待人工确认口径后再补用例。
- EXPECT-02 第 2 点的技能文档本身（`skills/agent-team-board/SKILL.md`、`dev-closeout.md` 的文字）：SC-06 覆盖了被复制进项目的 `worker-spec.md`，其余两份文档没有可执行入口，靠人工评审核对。
- 旧项目里已存在的 `worker-spec.md` 快照是否刷新：待确认（见 README 待确认事项）。
- `cli-registry.mjs` 的选项说明文案与 `i18n.js` 的英文词条：由既有 i18n / 命令面板用例守护，本单未新增。
