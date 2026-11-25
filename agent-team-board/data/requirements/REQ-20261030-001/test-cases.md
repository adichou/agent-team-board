# 测试用例 — REQ-20261030-001 任务模块定时任务能力：定时运行自动化测试并全局展示结果

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格与验收条件见同目录 README.md（本轮已重组为背景 → 痛点 → 规格，含界面设计与 ui-demo.html 演示），方案骨架见 design.md。

## 用例统计

本单登记 **23 个新行为红灯用例**，全部为浏览器黑盒用例，集中在 UI 分区（`scripts/tests/ui/tasks/`）三个文件；运行时行为 1 例兼验 SPEC-03/05，失败处理 1 例兼验 SPEC-06/09（跨组用例按主验证规格分组、统计只计一次）。没有占位、跳过或待办；护栏用例不登记。2026-11-25 已确认规格在本轮补齐10例并修订4例，全部引用现有具名测试方法。

### 规格分布与入口

| 规格维度 | 用例编号 | 数量 |
| --- | --- | --- |
| SPEC-01 定时任务管理 | SC-CT-01 / SC-CT-03 / SC-CT-04 / SC-CT-02 | 4 |
| SPEC-03 到期触发与账本 | SC-CR-01 / SC-CR-11 | 2 |
| SPEC-05 全局结果展示 | SC-GT-01 / SC-GT-02 / SC-GT-05 / SC-GT-04 | 4 |
| SPEC-06 失败归属过滤 | SC-GT-03 / SC-CR-12 / SC-CR-04 | 3 |
| SPEC-07 空闲启动与等待 | SC-CR-02 / SC-CR-03 / SC-CT-05 / SC-TP-01 | 4 |
| SPEC-08 人工终止 | SC-CR-07 | 1 |
| SPEC-09 自动提 Bug | SC-CR-05 / SC-CR-06 | 2 |
| SPEC-10 失败重跑 | SC-CR-08 / SC-CR-09 / SC-CR-10 | 3 |

SPEC-02（任务类型固定为 npm test）由 SC-CR-01 的 `argv deepEqual ['test']` 断言承载；SPEC-04（错过触发点跳过）未立直接用例，见「尚未覆盖的范围」。SPEC-10 由 SC-CR-08/09/10 直接验证，SC-CR-12 兼验零重跑。

### 装配与入口声明（ui 分区）

三个文件均为 ui 分区：经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）spawn `node scripts/atb.mjs serve`（uiTest.startup，端口动态预检）并导航首页 `http://127.0.0.1:<port>/?project=/mock/project`（uiTest.index `/`，带项目查询参数）；页面断言走 Playwright 期望与 `node:assert`。环境边界全部经 litenvi-node 门面控制，不替换业务逻辑：

- **npm 命令替身**：`mgr.t_defineUserCommand('npm', …)`（在 `i_openBoard` 的 `setup` 回调内装配——须晚于 lite-fs t_mock），经 `proc.stdout.write` 交付受控 TAP / lint 输出与退出码；`gate` 形态挂起子进程模拟长跑（SPEC-07/08 的运行中窗口）。
- **时钟边界**：`node:module register` 钩子向 `scripts/lib/cron-tasks.mjs`（本单实现侧到期检查的约定落点，见 README SPEC-03）注入 `litenvi-node/lite-timer.mjs` 遮蔽绑定，`liteTimer.t_mock/t_advanceMs` 确定性推进触发分钟——模块尚未创建时钩子静默不生效，不影响当前红灯形态；与 dispatch-world（scheduler.mjs）、覆盖率日期用例（case-coverage.mjs）同型装配。
- **到期节奏**：原生环境旋钮 `ATB_CRON_TICK_MS=100`（README SPEC-03 契约，缺省 30000），模块级设置、`after` 恢复原值。
- **创建入口**：`POST /api/cron-tasks?project=/mock/project`（README SPEC-03 公开接口契约），经 `fixture.environment.http.request` 直调。
- **播种**：任务配置 `runtime/cron/tasks.json`、执行账本 `runtime/cron/runs.json` 按README 字段契约播种（SPEC-05/06 展示面的输入数据，属正常装配）；条目与 holds 播种用 `i_boardData / i_item / i_seedHold` 现有 helper。

依赖：复用已安装 litenvi-node 0.1.0（`file:../litenvi-node`），本轮未新增依赖；cron-parser（MIT）由开发阶段按 SPEC-01 引入并维护条目 licenses.md。

### 用例影响与变更说明（先列明，再已完成修订）

**受影响并已直接修订的既有用例（1 例）：**

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BATCH-COMMIT-01 任务模块无批量Commit面板与入口 | `scripts/tests/ui/batch/batch-commit-retire.test.mjs` · `test_SC_BATCH_COMMIT_01_任务模块无批量Commit面板与入口` | SPEC-01 新增「定时任务」页签，任务模块模式页签集合从四枚变五枚 | 预期 1 的 `deepEqual` 页签精确集合（原为恰好 AI 分析/AI 开发/AI 总结/AI 翻译）在实现后必然失败 | 修改：页签集合改为无序比对并纳入「定时任务」——该用例守护的意图是「无批量 Commit 残留」，页签顺序与新增页签不在其意图内；修订后当前即红（页签未实现），随本单实现转绿 | `node --test --test-name-pattern "SC-BATCH-COMMIT-01" scripts/tests/ui/batch/batch-commit-retire.test.mjs` |

**核查后不受影响的关联用例（未修订）：** 同文件 SC-BATCH-COMMIT-02/03/04（断言 `.global-task` 行、筛选档、行内徽标，与新增「定时测试结果」区互不重叠）；`scripts/tests/ui/tasks/tasks.test.mjs` SC-TASK-06（全局面板任务行与筛选 chips 计数，不受结果区影响）；各 `data-bmode` 定向点击用例（refine-panel / refine-agent / tasks 等，按具体页签定位、不锁页签集合）；`dispatch-scheduling.test.mjs` 的 `ATB_TICK_MS` 旋钮与本单 `ATB_CRON_TICK_MS` 互不干扰（同名风格不同键）。

### 本轮用例影响（先登记后修订）

2026-11-25 人工确认后，SC-GT-02（cron-tasks-ui 文件、同名具名方法）从历史3行改为2行，最新只在摘要卡出现；SC-CR-04/06（cron-run-failure 文件、同名具名方法）保留原断言并补 Node 重跑装配与两轮次数断言；SC-CR-05 补零重跑、npm全量只执行一次断言。原输入与规格映射不变，失败输出按首轮/重跑分开应答。上述修改不是为了让用例通过，当前仍应因未实现行为跑红。

| 受影响用例 | 实际文件/方法 | 规格与输入、预期变化 |
| --- | --- | --- |
| SC-GT-02 摘要卡与历史列表展示 | `scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_GT_02_摘要卡与历史列表展示` | SPEC-05 历史仅列更早两次；种子仍三条 |
| SC-CR-04 失败归属排除并自动提Bug | `scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_04_失败归属排除并自动提Bug` | SPEC-10 重跑语义；保留原输入及业务断言，补重跑命令应答与轮次 |
| SC-CR-05 lint失败测试未运行并提Bug | `scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_05_lint失败测试未运行并提Bug` | SPEC-10 重跑语义；保留原输入及业务断言，补重跑命令应答与轮次 |
| SC-CR-06 同一用例再次失败追加不重复提单 | `scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_06_同一用例再次失败追加不重复提单` | SPEC-10 重跑语义；保留原输入及业务断言，补重跑命令应答与轮次 |

运行时文件的 CLI 路径装配修正为真实 `scripts/atb.mjs`，避免功能实现后领取链误入不存在的 scripts/scripts 路径；不改变 SC-CR-03/07 的业务断言。

新增10例的文件及方法逐例见下文。SC-CR-08/09/10/12 在 failure 文件；SC-CR-11、SC-CT-05、SC-TP-01 在 trigger 文件；SC-CT-04、SC-GT-04/05 在 UI 文件。没有删除、跳过或弱化用例。

### 执行命令与尚未覆盖范围

- 静态检查：`npm run lint`，以及 `npx eslint scripts/tests/ui/tasks/*req-20261030-001.test.mjs --max-warnings 0`，不修改检查配置。
- 关联用例：`node --test scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs`。
- 服务重启错过触发点、时区边界、同分钟双tick竞态、三类在途逐一路径、重跑启动失败和人工终止重跑尚未直接立例，不能视为已覆盖。SC-TP-01 尚未覆盖启动/复制提示追加文案；SC-GT-05 尚未直接断言说明与摘要的 DOM 顺序。现有覆盖不代表完整验收通过。
- 本轮测试实际结果写在 design.md（本次是分析任务，不写 test-report.md）。

## 具体用例

### SPEC-01 定时任务管理

#### 正常流程

##### SC-CT-01 定时任务页签创建任务并持久化重启恢复

- 对应规格：SPEC-01（创建流程 + 持久化 + 重启恢复）。
- 前置数据：空看板（无任务配置）。
- 入口操作：任务模块 → 「定时任务」页签 → 「新建定时任务」→ 填「夜间全量测试」+ `30 2 * * *` → 保存。
- 预期：页签存在；列表即时出现新任务；`runtime/cron/tasks.json` 含该任务（id / name / cron / enabled=true）；重新加载页面后任务与开关状态恢复。
- 独立观测：内存卷配置文件内容 + 页面可见行。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_CT_01_定时任务页签创建任务并持久化重启恢复`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_CT_01_定时任务页签创建任务并持久化重启恢复"}
```

- 当前红灯原因：任务模块无「定时任务」页签（`[data-bmode="cron"]` 数量 0 ≠ 1）。

##### SC-CT-03 启停切换即时生效删除需二次确认

- 对应规格：SPEC-01（启停切换留痕 / 删除二次确认 / 异常边界：重复操作以最后一次为准）。
- 前置数据：种子 tasks.json 两个任务（ct-seed-1 启用、ct-seed-2 停用）。
- 入口操作：切换 ct-seed-1 开关；删除 ct-seed-2 → 确认对话框点「删除」。
- 预期：开关初始态与配置一致；切换后配置 `enabled=false` 且 `updatedAt` 变化（留痕）；确认删除后列表与配置各余一项。
- 独立观测：配置文件前后快照 + 页面开关 aria-checked。
- 实际文件/方法：同上文件 · `test_SC_CT_03_启停切换即时生效删除需二次确认`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_CT_03_启停切换即时生效删除需二次确认"}
```

- 当前红灯原因：同 SC-CT-01，页签不存在。

##### SC-CT-04 页签任务列表标明所属项目

- 对应规格：SPEC-01。
- 前置数据与真实入口操作：空任务列表，当前项目 /mock/project；进入定时任务页签，新建「项目归属验证」，切换 AI 分析再返回。
- 预期及独立观测：列表上方始终显示「项目 /mock/project」，配置中任务名称正确，没有切换归属。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_CT_04_页签任务列表标明所属项目`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_CT_04_页签任务列表标明所属项目"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

#### 异常流程

##### SC-CT-02 非法cron保存被拒即时提示不落盘

- 对应规格：SPEC-01 异常（cron 非法拒绝 + 即时提示 + 不落盘）。
- 前置数据：空看板。
- 入口操作：新建表单填名称「非法任务」+ cron「not-a-cron」→ 保存。
- 预期：表单提示含「cron 表达式无效」；列表无该任务；tasks.json 不存在或不含该任务。
- 独立观测：页面提示文本 + 配置文件内容。
- 实际文件/方法：同上文件 · `test_SC_CT_02_非法cron保存被拒即时提示不落盘`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_CT_02_非法cron保存被拒即时提示不落盘"}
```

- 当前红灯原因：同 SC-CT-01，页签不存在（数量断言失败）。

### SPEC-03 到期触发与账本

#### 正常流程

##### SC-CR-01 空闲时到期触发执行npm test并落账本

- 对应规格：SPEC-03 主行为；兼验 SPEC-02（argv 仅 `['test']`）与 SPEC-05（全局摘要更新）。
- 前置数据：npm 替身（退出码 0、TAP 3 通过）；虚拟时钟纪元 `2026-11-25T10:00:30Z`（创建分钟不回溯触发）。
- 入口操作：`POST /api/cron-tasks` 创建每分钟任务 → `t_advanceMs(61s)` 推进到下一触发分钟。
- 预期：npm 恰一次 `['test']`；`runtime/cron/runs.json` 一条 `ok` 记录（退出码 0、耗时、起止时间、`test.pass=3/fail=0`、输出摘要含 TAP、任务关联）；`tasks.json` 更新 `lastHandledAt`；全局面板摘要显示「3 通过 / 0 失败」。
- 独立观测：命令调用账本 + 账本文件 + 页面结果区。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_CR_01_空闲时到期触发执行npm_test并落账本`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_CR_01_空闲时到期触发执行npm_test并落账本"}
```

- 当前红灯原因：`POST /api/cron-tasks` 返回 404「未知接口」，创建状态码断言失败。

##### SC-CR-11 账本超出保留上限时裁最旧并留痕

- 对应规格：SPEC-03。
- 前置数据与真实入口操作：播种50条运行、100条延后与既有裁剪累计数，以及在途 hold；创建每分钟任务，到点延后，解除hold后再推进一小时。
- 预期及独立观测：延后仍100条、最旧被裁，累计3→4；运行仍50条、最旧被裁，累计2→3；新运行完成且最近裁剪时间更新。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_CR_11_账本超出保留上限时裁最旧并留痕`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_CR_11_账本超出保留上限时裁最旧并留痕"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

### SPEC-05 全局结果展示

#### 正常流程

##### SC-GT-01 定时测试结果区存在且空态可见

- 对应规格：SPEC-05（区域存在 + 空态）。
- 前置数据：种子 tasks.json 一个任务、无 runs.json。
- 入口操作：顶栏「全局」打开面板。
- 预期：面板出现 `[aria-label="定时测试结果"]` 区，区内有「暂无运行记录」空态文案。
- 独立观测：页面区域计数与空态文本。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_GT_01_定时测试结果区存在且空态可见`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_GT_01_定时测试结果区存在且空态可见"}
```

- 当前红灯原因：全局面板无「定时测试结果」区（区域数量 0 ≠ 1）。

##### SC-GT-02 摘要卡与历史列表展示

- 对应规格：SPEC-05（摘要卡 + 历史倒序 + 查看输出）。
- 前置数据：种子 tasks.json + runs.json 三条运行（最近 ok / 中间 failed / 最早 aborted）。
- 入口操作：打开全局面板查看结果区，点历史行 cr-002「查看输出」。
- 预期：摘要卡显示任务名与「312 通过 / 0 失败」；历史 2 行（cr-002、cr-001）倒序，cr-003 只在摘要卡显示（最早行「已人工终止」）；展开可见输出摘要「not ok - 失败用例」。
- 独立观测：页面行数、徽标文本与展开内容。
- 实际文件/方法：同上文件 · `test_SC_GT_02_摘要卡与历史列表展示`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_GT_02_摘要卡与历史列表展示"}
```

- 当前红灯原因：同 SC-GT-01，区域不存在。

##### SC-GT-05 到点被延后时结果区的说明

- 对应规格：SPEC-05。
- 前置数据与真实入口操作：播种两次已完成运行和最新一次延后记录（REQ-20261101-003，下一次03:30）；打开全局结果并复制。
- 预期及独立观测：说明到点未启动、原因及下次尝试；摘要仍为上次完成的3通过0失败，历史只列更早一条；复制含原因、下次时间和上次输出。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_GT_05_到点被延后时结果区的说明`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_GT_05_到点被延后时结果区的说明"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

#### 异常流程

##### SC-GT-04 复制结果与输出

- 对应规格：SPEC-05。
- 前置数据与真实入口操作：播种新旧两次运行且输出不同；标题栏复制、历史行复制；仅对浏览器剪贴板边界注入拒绝后再次复制。
- 预期及独立观测：剪贴板分别含 NEW_OUTPUT_25 / OLD_OUTPUT_24 且不混入另一条；成功反馈已复制；拒绝时手动框含完整最新文本且全选，可关闭。空态无复制按钮由 SC-GT-01 同组验证。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_GT_04_复制结果与输出`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_GT_04_复制结果与输出"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

### SPEC-06 失败归属过滤

#### 正常流程

##### SC-GT-03 失败归属过滤展示与排除计数

- 对应规格：SPEC-06 展示面（排除后计数口径 + 排除汇总 + 被排除不展示）。
- 前置数据：种子 tasks.json + runs.json 一条失败运行（failures：SC-A-01 归属已计划条目已排除；SC-B-01 无法归属保留；excludedCount=1；原始计数 310/2）。
- 入口操作：打开全局面板。
- 预期：显示「310 通过 / 1 失败」（排除后口径）与「已排除 1 条」；SC-B-01 可见；SC-A-01 计数为 0。
- 独立观测：页面文本与计数。
- 实际文件/方法：同上文件 · `test_SC_GT_03_失败归属过滤展示与排除计数`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs","method":"test_SC_GT_03_失败归属过滤展示与排除计数"}
```

- 当前红灯原因：同 SC-GT-01，区域不存在。

##### SC-CR-12 失败用例全是预期红灯时算通过

- 对应规格：SPEC-06、SPEC-10。
- 前置数据与真实入口操作：首轮仅一条归属计划内条目的失败；创建任务、到点执行并打开全局结果。
- 预期及独立观测：最终 ok、保留首轮退出码1，排除计数1、重跑0、无 Bug；页面徽标通过并显示排除汇总。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_12_失败用例全是预期红灯时算通过`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_12_失败用例全是预期红灯时算通过"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

#### 异常流程

##### SC-CR-04 失败归属排除并自动提Bug

- 对应规格：SPEC-06 运行处理面（文件名单号归属 + 计划内排除 + 无法归属保留）；兼验 SPEC-09（自动提 Bug + 创建留痕提交）。
- 前置数据：种子已计划条目 REQ-20261101-003；npm 替身退出码 1、混合 TAP（一条失败栈在 `req-20261101-003.test.mjs`，一条在无单号文件）。
- 入口操作：创建任务 → 时钟推进触发。
- 预期：账本 `failed`、failures 两条（SC-A-01 `excluded=true` 且 itemId/itemStatus 正确；SC-B-01 `excluded=false` itemId 为空）；`excludedCount=1`；`data/bugs/` 恰新增 1 条待接受 Bug，README 记录用例名 / 文件 / 错误 / 「未定位」且不含被排除用例；git 最新提交主题含 Bug 单号；账本 `bugIds` 关联。
- 独立观测：账本文件 + Bug 目录与状态文件 + git 提交账本。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_04_失败归属排除并自动提Bug`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_04_失败归属排除并自动提Bug"}
```

- 当前红灯原因：`POST /api/cron-tasks` 404，创建断言失败。

### SPEC-07 空闲启动与等待

#### 正常流程

##### SC-CR-02 在途时按小时延后留痕解除后触发

- 对应规格：SPEC-07（在途判定 → 每小时延后逐次留痕 → 解除后启动）。
- 前置数据：种子条目 REQ-20261001-001 + holds.json（holding）；npm 替身成功；虚拟时钟。
- 入口操作：创建任务 → 推进 1 分钟（首次到点）→ 1 小时（二次到点）→ 改写 hold 为 resumed → 再推进 1 小时（第三次到点）。
- 预期：前两次到点零运行、零 npm 调用，`deferrals` 逐条留痕（reason 含在途来源、nextAttemptAt = 触发分钟 + N 小时精确时刻）；解除后到点运行成功且恰一次 npm。
- 独立观测：账本 deferrals 与 runs + npm 调用计数。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_CR_02_在途时按小时延后留痕解除后触发`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_CR_02_在途时按小时延后留痕解除后触发"}
```

- 当前红灯原因：`POST /api/cron-tasks` 404，创建断言失败。

##### SC-CR-03 定时运行期间领取等待跑完恢复

- 对应规格：SPEC-07 反向互斥（运行中领取不派发 + 明确等待提示 + 跑完恢复）。
- 前置数据：种子已计划条目；npm 替身挂起闸门。
- 入口操作：时钟推进启动运行（挂起中）→ 经真实 CLI `node scripts/atb.mjs claim REQ-20261001-001 --by tester` → 释放闸门 → 再次 claim。
- 预期：挂起期间账本 `running`；claim1 非零退出、stdout 含「定时测试运行中」与「重试」指引、条目保持 planned 无认领锁；跑完后 claim2 退出 0、条目 in-progress 且有 owner。
- 独立观测：CLI 进程退出码与 stdout + 条目状态文件 + 账本。
- 实际文件/方法：同上文件 · `test_SC_CR_03_定时运行期间领取等待跑完恢复`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_CR_03_定时运行期间领取等待跑完恢复"}
```

- 当前红灯原因：`POST /api/cron-tasks` 404，创建断言失败。

##### SC-CT-05 到点被延后时的任务行

- 对应规格：SPEC-03、SPEC-07。
- 前置数据与真实入口操作：播种等待人工决策条目；创建每分钟任务，推进到点、再推进一小时，最后关闭启停开关并推进一小时。
- 预期及独立观测：行显示已延后、在途单号、下次尝试与累计2次，无终止按钮；停用持久化、移除重试说明，不再执行或追加延后。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_CT_05_到点被延后时的任务行`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_CT_05_到点被延后时的任务行"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

##### SC-TP-01 定时测试运行期间AI面板的提示

- 对应规格：SPEC-07。
- 前置数据与真实入口操作：npm 闸门挂起长跑，任务页依次切换 AI 分析和 AI 开发，点终止测试再取消；释放闸门结束。
- 预期及独立观测：两个面板都有定时测试运行中与等待提示；终止需确认，取消不终止；结束后两面板移除等待与终止入口。启动/复制成功提示追加文案尚未直接覆盖。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_TP_01_定时测试运行期间AI面板的提示`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_TP_01_定时测试运行期间AI面板的提示"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

### SPEC-08 人工终止

#### 正常流程

##### SC-CR-07 运行中人工终止后等待任务可开始

- 对应规格：SPEC-08（终止入口 + 二次确认 + 留痕不记通过 + 终止后领取恢复）。
- 前置数据：种子已计划条目；npm 替身挂起闸门。
- 入口操作：时钟推进启动运行 → 任务模块「定时任务」页签看到「运行中」→ 点「终止」→ 对话框确认「终止」→ CLI claim。
- 预期：账本终态 `aborted` 且含「已人工终止」标注；终止后 claim 退出 0、条目 in-progress。
- 独立观测：账本文件 + CLI 退出码 + 条目状态文件。
- 实际文件/方法：同上文件 · `test_SC_CR_07_运行中人工终止后等待任务可开始`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"test_SC_CR_07_运行中人工终止后等待任务可开始"}
```

- 当前红灯原因：`POST /api/cron-tasks` 404，创建断言失败。

### SPEC-09 自动提 Bug

#### 异常流程

##### SC-CR-05 lint失败测试未运行并提Bug

- 对应规格：SPEC-09（lint 失败按失败处理 + 「测试未运行」标注 + 提 Bug；归属排除不适用于 lint）。
- 前置数据：npm 替身退出码 1、ESLint 风格输出（无 TAP 汇总）。
- 入口操作：创建任务 → 时钟推进触发。
- 预期：账本 `failed`、`lint.ok=false`、`lint.error` 含 no-unused-vars、`test.ran=false`、结果含「测试未运行」；恰创建 1 条 Bug 记录 lint 原因与测试未运行事实。
- 独立观测：账本文件 + Bug 目录内容。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_05_lint失败测试未运行并提Bug`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_05_lint失败测试未运行并提Bug"}
```

- 当前红灯原因：`POST /api/cron-tasks` 404，创建断言失败。

##### SC-CR-06 同一用例再次失败追加不重复提单

- 对应规格：SPEC-09 去重（同用例再失败追加到未完成 Bug、不重复提单）。
- 前置数据：npm 替身按调用轮次返回不同错误信息的失败 TAP（同一条无法归属用例 SC-B-01）。
- 入口操作：创建任务 → 推进 1 分钟（第一轮）→ 再推进 1 分钟（第二轮）。
- 预期：第一轮提 1 条 Bug（未 done）；两轮后 Bug 目录仍 1 条；第二轮账本 `bugIds` 同单号；Bug 文档同时含两轮错误记录。
- 独立观测：Bug 目录清单 + 两轮账本 + Bug 文档内容。
- 实际文件/方法：同上文件 · `test_SC_CR_06_同一用例再次失败追加不重复提单`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_06_同一用例再次失败追加不重复提单"}
```

- 当前红灯原因：`POST /api/cron-tasks` 404，创建断言失败。

### SPEC-10 失败重跑

#### 正常流程

##### SC-CR-08 首轮失败重跑后通过算通过

- 对应规格：SPEC-10。
- 前置数据与真实入口操作：npm 首轮只有 SC-B-01 失败；Node 重跑边界返回同用例通过；创建任务并推进一分钟。
- 预期及独立观测：同一次运行 ok，保留首轮退出码1，重跑1次、无最终失败无 Bug；passedOnRerun 记录用例、首轮错误与第1轮，通过数折算为1；npm全量恰一次，重跑限定失败文件与名称。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_08_首轮失败重跑后通过算通过`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_08_首轮失败重跑后通过算通过"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

#### 异常流程

##### SC-CR-09 重跑两次仍失败才算失败

- 对应规格：SPEC-10。
- 前置数据与真实入口操作：npm 首轮失败，Node 两轮均失败且最后错误不同；创建任务并推进一分钟。
- 预期及独立观测：重跑恰两轮后 failed，最终错误取末轮，rerunRounds=2；只有一条运行、一个自动 Bug，没有转通过。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_09_重跑两次仍失败才算失败`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_09_重跑两次仍失败才算失败"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

##### SC-CR-10 预期红灯不重跑

- 对应规格：SPEC-10、SPEC-06。
- 前置数据与真实入口操作：播种计划内归属条目；首轮混合预期红灯和未知失败，重跑未知失败仍失败。
- 预期及独立观测：重跑只含 orphan-case 文件，不含计划内文件；两轮后仅未知失败提一单，预期红灯 rerunRounds=0 且排除计数1。 对写入同时检查内存卷账本/配置，界面断言通过真实页面；命令仅控制环境边界。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_10_预期红灯不重跑`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"test_SC_CR_10_预期红灯不重跑"}
```

- 预期红灯：页签或结果区尚不存在，或者创建接口404导致断言失败；加载与装配错误不计红灯。

