# 测试用例 — REQ-20261210-011 AI 测试功能下线

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。下文登记的 8 条用例实现前全部为红灯（红灯点见统计表），随本单实现逐例转绿。

## 用例统计

本单共登记 **8 个 TDD 红灯用例**（分析阶段登记、实现前必红的有效断言失败；全部为真实执行断言，无占位断言、无源码字符串检查、无业务函数替身），覆盖 README 规格 SC-1 至 SC-7 全部 7 项。新增用例 5 个：页面黑盒 3 个（`scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs`，OFFLINE-01/02/03）、命令黑盒 2 个（`scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs`，TEST-RETIRED-01/02）；修订既有用例 3 个（分布在 3 个既有文件，全部带新行为断言、登记时红灯）。**随规格取消删除**既有 AI 测试专属测试文件 21 个（约 5400 行）与共享装配 helper 1 个，另在一个既有文件内删除 1 个词条清单用例、在一个既有文件内移除 AI 测试半边用例 4 个（影响表见下）。既有用例是否受影响的判定依据：全仓检索 AI 测试面板元素（`data-bmode="test"`、`/api/test/*`、`#testStart/#testAbort/#testPrompt`、`testState` 徽标、`atb test` 命令、`AI 测试` 文案）后逐一核对命中行——cron 系列、build 系列（REQ-20261210-003「待测试中已合入」候选）、已合入徽标（REQ-20261210-002，`core.mjs` 的 `i_attachMergeStates`，不依赖 `test-store`）命中的只是同名子串（「定时测试」「待测试中」），不受本单影响。

| 规格 | 用例（注册名） | 文件 / 方法 | 红灯点（当前代码） |
| ---- | ---- | ---- | ---- |
| SC-1 | OFFLINE-01 任务页签收敛五个页签且零AI测试请求 | ui/tasks/ai-testing-offline-req-20261210-011.test.mjs / testOfflineTasksTabHasFiveModesAndZeroTestApiRequests | 页签 6≠5（「AI 测试」页签仍在） |
| SC-1 | SC-BATCH-COMMIT-01 任务模块无批量Commit面板与入口（修订） | ui/batch/batch-commit-retire.test.mjs / test_SC_BATCH_COMMIT_01_任务模块无批量Commit面板与入口 | 页签 6≠5（同上） |
| SC-2 | OFFLINE-02 待测试档无快捷入口无徽标且历史账本保留 | ui/tasks/ai-testing-offline-req-20261210-011.test.mjs / testOfflineAwaitingLaneHasNoQuickEntryAndNoBadges | 待测试档快捷入口可见（aria-label「AI 测试」） |
| SC-2 | SC-07 无候选时 AI 快捷入口禁用并保留原因说明、紧贴排序按钮上方（修订） | ui/requirements/rail-actions-paths-req-20261204-006.test.mjs / testQuickEntryDisabledWithReasonWhenNoCandidates | 待测试档入口可见 true≠false（隐藏断言） |
| SC-3 | TEST-RETIRED-01 atb test next给出下线说明且零副作用 | bin/commands/atb-test-retire-req-20261210-011.test.mjs / testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects | 退出码 0（领取仍成功执行） |
| SC-3 | TEST-RETIRED-02 全部子命令一致给出下线说明 | 同上 / testAllAtbTestSubcommandsPrintRetiredNotice | `atb test check` 退出码 0 |
| SC-3 | SC-02 说明段落全部消失，命令一条不少，共 107 行（修订） | bin/commands/help-no-item-ids-req-20261207-005.test.mjs / testProseRemovedAndCommandsIntact | 用法仍含 `atb test next`（117 行≠107） |
| SC-4 | OFFLINE-03 服务端AI测试五接口统一404 | ui/tasks/ai-testing-offline-req-20261210-011.test.mjs / testOfflineTestApiEndpointsReturn404 | `GET /api/test/current` 200≠404 |
| SC-5 | 复用 OFFLINE-02（账本字节保留）与 TEST-RETIRED-01（命令零副作用），主分组 SC-2 / SC-3 | 见上两行 | 同上 |
| SC-6 | 复用 OFFLINE-02（损坏 run.json 播种，页面照常加载、文件原样），主分组 SC-2 | 见 OFFLINE-02 行 | 同上 |
| SC-7 | 复用 TEST-RETIRED-01（旧调度提示词的领取命令即 `atb test next`），主分组 SC-3 | 见 TEST-RETIRED-01 行 | 同上 |

**文件分区与入口**：三个页面用例文件属 `ui/` 分区——启动命令 `atb serve`（入口 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBoard` / `i_runPollCycle`（scripts/tests/lib/lite-board.mjs）、`i_openDevelop`（scripts/tests/lib/batch-util.mjs）、`i_lane` / `i_row` / `i_openItem` / `i_SEL`（scripts/tests/lib/req-selectors.mjs）→ litenvi-node lite 链（内存卷 + lite-server + lite-http + lite-browser，项目依赖 litenvi-node 1.1.0）。两个命令用例文件属 `bin/` 分区——经 package.json `bin` 声明的 `atb` 命令（mock-agent 虚拟子进程完整执行 CLI），helper 链：`i_resetHookWorld` / `i_createMockAgent`（scripts/tests/lib/mock-agent.mjs）→ litenvi-node lite-os / lite-process / lite-fs。历史运行账本由用例播种到 `<看板目录>/runtime/test/runs/<runId>/run.json`（生产读取侧字段形状），页面与命令断言一律走真实入口；不 Mock 业务函数、不预置业务结果。

### 用例影响与修订（AI 测试入口 / 徽标 / 用法连带影响的既有用例，已按修订依据直接修改）

| 用例编号与名称 | 实际文件/方法 | 影响与修订动作 | 本轮执行结果 |
| ---- | ---- | ---- | ---- |
| SC-BATCH-COMMIT-01 任务模块无批量Commit面板与入口 | ui/batch/batch-commit-retire.test.mjs / test_SC_BATCH_COMMIT_01_任务模块无批量Commit面板与入口 | SC-1 使二级页签 6→5：**修订**——页签集合断言去掉「AI 测试」，新增无 `[data-bmode="test"]` 按钮断言；原「无 commit 残留」主链保留 | 红灯：6≠5 |
| SC-02 说明段落全部消失，命令一条不少（REQ-20261207-005） | bin/commands/help-no-item-ids-req-20261207-005.test.mjs / testProseRemovedAndCommandsIntact | SC-3 使用法整组移除 atb test（9 行命令 + 1 行组间空行）：**修订**——`atb test next` 从「应在清单」移入「不再出现清单」，行数断言 117→107，其余说明段与命令清单断言保留 | 红灯：用法仍含 `atb test next` |
| SC-07 无候选时 AI 快捷入口禁用并保留原因说明（REQ-20261204-006） | ui/requirements/rail-actions-paths-req-20261204-006.test.mjs / testQuickEntryDisabledWithReasonWhenNoCandidates | SC-2 使待测试档从入口档变为非入口档：**修订**——入口档循环删去 confirming 行（「暂无待测试条目」悬浮说明随入口取消），新增「待测试档入口隐藏」断言（与开发中档同口径）；已接受 / 已计划档的禁用、说明、紧贴排序按钮断言保留 | 红灯：入口可见 true≠false |
| SC-01/SC-02 AI 快捷入口图标（BUG-20261209-004） | ui/requirements/rail-icons-bug-20261209-004.test.mjs / testLaneQuickEntryIconSwitchesPerLane、testRailIconsShareUnifiedOutlineSpec | SC-2：**修订**——两例的三档循环删去 confirming 档（「清单 + 勾」图例随入口取消），fingerprint 断言 3→2；其余图标规格断言保留 | 绿（移除被取消断言后通过） |
| SC-01 AI 快捷入口按档图标化（BUG-20261206-001） | ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs / testAiQuickEntryIsIconOnlyWithAriaLabelPerLane | SC-2：**修订**——三档循环删去 confirming 档，注释写明该档隐藏断言由 rail-actions SC-07 与本单新用例承接；其余两档图标化断言保留 | 绿 |
| BUG-20261206-002 AI 开发繁忙轮拷贝（SC-01~SC-04） | ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs / testSC01~SC04 | 同一 Bug 同批登记的 AI 测试面 SC-05~SC-08 随功能下线取消：**修订**——整段移除 AI 测试半边（分区启动、按条目发起、队列空拒、复制失败四个用例与专属 helper、常量），文件头注明取消依据；AI 开发半边逐字保留 | 绿（4/4 通过） |
| i18n 词典登记完整性（AI 测试分区词条清单）（迁自 REQ-20260908-024 8.8 预期 5） | ui/site/i18n-dict-node-req-20261208-005.test.mjs / test_i18n_词典登记完整性_AI_测试分区词条清单 | SC-1 使页面不再出现 AI 测试文案，词条清单审计对象随实现移除词条后失效：**删除该用例**（非为凑通过——替代验证：OFFLINE-01 的中英文「无 AI 测试文案」断言承接「页面无该文案」；词条是否删除属开发自由度，见 README「待确认」3）；同文件其余 3 个引擎往返用例保留 | 绿（删除后其余 3/3 通过） |

### 按规格取消删除的既有 AI 测试专属用例（验证对象随功能下线被本单规格取消，非为凑通过而删；替代验证见各行）

| 删除的用例 | 原文件 | 取消依据与替代验证 |
| ---- | ---- | ---- |
| atb test 命令组 9 个测试文件（test-next / test-done / test-receipt / test-prompt / test-next-lock / test-concurrency / test-concurrency-branches / test-next-specified / test-next-specified-branches，REQ-20260908-024 / REQ-20261204-007 / REQ-20261204-004） | scripts/tests/bin/test/（整目录） | SC-3 取消 atb test 全部子命令：领取、回执、提示词、终止、并行上限、指定条目轮的可观测对象随命令注销不存在；替代：TEST-RETIRED-01/02（下线说明、退出码、零副作用）、help SC-02（用法移除） |
| qa-loop-world.mjs 共享装配（AI 测试 loop 的内存世界：虚拟 ESLint / node --test / npm） | scripts/tests/lib/qa-loop-world.mjs | 随上述 9 个文件删除失去全部调用方（全仓检索确认），装配退役 |
| test-loop-defer（定时测试运行中领取暂缓与延后合回补做） | ui/tasks/test-loop-defer-req-20260908-024.test.mjs | SC-5：AI 测试与定时测试的互斥联动随功能下线取消（定时测试自身的收口互斥保留，由 cron 系列既有用例守护）；下线后的命令行为由 TEST-RETIRED-01/02 承接 |
| test-loop-panel（AI 测试面板：启动 / 队列 / 运行记录 / 终止 / 词条 8.8） | ui/tasks/test-loop-panel-req-20260908-024.test.mjs | SC-1 取消分区存在：面板全部断言对象随分区移除；替代：OFFLINE-01（五页签、零请求、无文案）、OFFLINE-03（接口 404） |
| test-parallel-runs / test-parallel-runs-i18n（并行上限 10 与其文案，REQ-20261204-007） | ui/tasks/ 两文件 | SC-1/SC-4：并行运行展示与「当前运行」区块随分区与 `/api/test/current` 取消；替代：OFFLINE-01（零请求）、OFFLINE-03（404） |
| test-per-item-entry / test-per-item-reject / test-per-item-round（按条目发起指定轮，REQ-20261204-004） | ui/tasks/ 三文件 | SC-1/SC-3：「按条目发起」入口与指定轮随分区、`/api/test/create`、CLI 取消；替代：OFFLINE-01（无入口）、TEST-RETIRED-02（子命令停用） |
| test-state-filter（AI 测试队列过滤，REQ-20261204-008） | ui/tasks/test-state-filter-req-20261204-008.test.mjs | SC-2：队列与不可领计数过滤随面板取消；待测试档本身的档位过滤保留（既有看板用例守护） |
| copy-test-prompt（BUG-20261206-003 复制调度提示词回归） | ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs | 该 Bug 的缺陷载体（分区复制通道 `/api/test/prompt`）随功能下线取消，无可观测对象；任务页其余复制通道由 busy-round SC-01~04（AI 开发）继续覆盖 |
| test-state-board / test-state-branches（AI 测试状态徽标，REQ-20261204-008） | ui/requirements/ 两文件 | SC-2 取消徽标展示：testing / tested 徽标、详情三态提示条、中英文悬停文案随装配链移除；替代：OFFLINE-02（历史账本存在时也无徽标、统一「待测试」标记） |

其余既有用例核查：全仓检索 `data-bmode="test"`、`/api/test/`、`testState`、`atb test`、`按条目发起`、`测试中 / 已测试` 徽标文案，除上表外无其他用例引用 AI 测试面板；cron 系列（定时测试阶段名「测试」）、build 系列（REQ-20261210-003「待测试中已合入」候选口径，读 `core.mjs` 合回账本而非 `test-store`）、`mock-agent` / `lite-board` 等共享 helper 均不受影响，保持原样。

### 红灯与执行事实

- 8 条登记用例均已实际运行确认为**有效断言红灯**（失败类型全部是断言失败 `ERR_ASSERTION` / `ERR_TEST_FAILURE`，红灯点落在「AI 测试入口仍在 / 接口仍 200 / 命令仍成功 / 用法仍含 atb test」上，非 lint 失败、非装配错误）：
  - 新文件 5/5 红：`atb-test-retire` 2/2（TEST-RETIRED-01 领取退出码 0≠非 0、TEST-RETIRED-02 check 退出码 0≠非 0）；`ai-testing-offline` 3/3（OFFLINE-01 页签实得 6 个含「AI 测试」、OFFLINE-02 快捷入口 visible、OFFLINE-03 接口 200≠404）。
  - 修订用例 3/3 红：SC-BATCH-COMMIT-01（页签 6≠5）、help SC-02（用法仍含 `atb test next`）、rail-actions SC-07（待测试档入口 visible true≠false）。
- 未实现占位 0；护栏用例 0（本单全部为下线后的新行为 / 修订预期，登记时必红）。
- 未覆盖范围（如实说明）：SC-1 的「残留 `test` 页签模式回落 AI 开发」为会话内存态推导细节，下线后页面无入口可自然进入该模式，无独立可观测入口，随实现走既有模式归一分支，不设专用断言；SC-5 的「其余分区行为不变」不新增重复护栏，由既有各分区用例（AI 分析 / AI 开发 / 定时任务等，本轮全部保留）继续守护；SC-5 的「i_retryDeferredTestMerge 联动取消」在运行账本层（`cron-tasks.mjs` 空闲补做），黑盒页面 / 命令面无可观测入口，随实现删除，由 TEST-RETIRED-01 的账本字节保留断言侧证下线命令不产生待补做标记。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。

### 运行命令

```bash
# 本单新增 5 条用例（两个文件）
node --test scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs
node --test scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs
# 修订涉及的既有文件（各自整文件回归；删除文件不再执行）
node --test scripts/tests/ui/batch/batch-commit-retire.test.mjs
node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
node --test scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs
node --test scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs
node --test scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs
node --test scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs
node --test scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### SC-1 任务页签收敛为五个二级页签，无「AI 测试」分区（中英文）

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-1 任务页签收敛为五个二级页签，无「AI 测试」分区（中英文）**：任务模块二级页签恰为 AI 分析 / AI 开发 / AI 总结 / AI 翻译 / 定时任务（英文 AI analysis / AI development / AI summary / AI translation / Scheduled tests），不再有「AI 测试」页签按钮；页面任何位置不出现「AI 测试」分区文案——无启动区与「开始」按钮、无队列预览与「按条目发起」、无「复制调度提示词」、无「当前运行」区块、无运行记录、无「终止本轮」按钮、无「AI 测试只补用例…」口径说明。打开、切换、停留在任务页签期间对 `/api/test/*` 五个接口零请求（独立轮询随分区移除）。其余五个分区的渲染、切换、轮询行为与现状一致；页签选择是会话内存态，残留的 `'test'` 模式按既有归一口径回落 AI 开发【推导】。

#### 正常流程

##### SC-1 任务页签五页签且任务页签全程零 /api/test/* 请求（中英文）

对应规格：SC-1（五页签、无页签按钮、无分区文案、零 `/api/test/*` 请求、英文无 AI testing）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs",
  "method": "testOfflineTasksTabHasFiveModesAndZeroTestApiRequests"
}
```

##### SC-1 任务模块页签集合不含已下线的 AI 测试（修订既有用例）

对应规格：SC-1（页签集合恰五个；修订点：页签断言去「AI 测试」、新增无页签按钮断言；原「无 commit 残留」主链保留）。

```code-ref-js
{
  "path": "scripts/tests/ui/batch/batch-commit-retire.test.mjs",
  "method": "test_SC_BATCH_COMMIT_01_任务模块无批量Commit面板与入口"
}
```

### SC-2 待测试档无「AI 测试」快捷入口，条目展示回到统一「待测试」标记（中英文）

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-2 待测试档无「AI 测试」快捷入口，条目展示回到统一「待测试」标记（中英文）**：待测试档筛选栏不再渲染 AI 快捷入口按钮（整体隐藏，不留灰置占位；`laneQuickModel` 的 confirming 分支随下线取消）；已接受 / 已计划档的快捷入口（图标、读屏名称、悬浮说明、禁用与空态原因说明、紧贴排序按钮的位置约束）保持现状。列表卡片、详情头部、下属 Bug 行不再出现「测试中 / 已测试」徽标——**即便 `runtime/test/runs/` 里存在该条目的历史运行记录**（数据保留）也按无 AI 标记呈现，详情头部与提示条回到统一「待测试」标记与既有上报文案；看板列表与详情加载不因历史账本存在而报错。英文界面同步无「AI testing」文案。

#### 正常流程

##### SC-2 待测试档无快捷入口、历史账本存在也无徽标且账本保留

对应规格：SC-2（无快捷入口、无「测试中 / 已测试」徽标、详情统一「待测试」标记）兼 SC-5（账本字节保留）与 SC-6（损坏 run.json 播种下页面照常加载、文件原样）。前置：播种两条历史运行记录（reserved / done+committed）与一条损坏 run.json；真实入口：看板待测试档切档、打开条目详情。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs",
  "method": "testOfflineAwaitingLaneHasNoQuickEntryAndNoBadges"
}
```

##### SC-2 待测试档入口随下线取消后按非入口档隐藏（修订既有用例）

对应规格：SC-2（待测试档不再渲染快捷入口；修订点：入口档循环删 confirming 行、新增待测试档隐藏断言；已接受 / 已计划档禁用、说明、紧贴排序按钮断言保留）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs",
  "method": "testQuickEntryDisabledWithReasonWhenNoCandidates"
}
```

### SC-3 CLI `atb test` 整组下线，执行给出下线说明

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-3 CLI `atb test` 整组下线，执行给出下线说明**：执行任意 `atb test <子命令>`（next / check / prompt / abort / done / fail / release 及未知子命令）输出「AI 测试功能已下线」说明与迁移提示——待测试条目由人工测试并确认完成；存量运行记录（`runtime/test/`）原样保留只读【推导，沿用 `atb batch` 退役的迁移提示先例（REQ-20261201-012）】；退出码非 0。执行不产生认领锁、不创建 / 修改运行账本、不创建工作区、不改任何条目状态（含在途未回执运行记录原样不动）。`atb --help` 用法不再包含 `atb test` 命令组（整组移除后组间保持恰好一个空行）。

#### 正常流程

##### SC-3 / SC-7 旧调度领取命令执行给出下线说明且零副作用

对应规格：SC-3（下线说明、退出码非 0、不建锁 / 不写账本 / 不改状态）兼 SC-7（已分发在外的旧调度提示词其领取命令即本命令，执行得到可解释失败）。前置：播种一条待测试条目与一条历史运行记录、loop 状态文件；真实入口：Agent 终端执行 `atb test next --by qa-1`。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs",
  "method": "testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects"
}
```

##### SC-3 全部子命令一致停用

对应规格：SC-3（check / prompt / abort / release / done / fail / 未知子命令一律失败退出并给下线说明，回执类子命令不改历史账本与条目状态）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs",
  "method": "testAllAtbTestSubcommandsPrintRetiredNotice"
}
```

##### SC-3 用法不再包含 atb test 命令组（修订既有用例）

对应规格：SC-3（`atb --help` 用法整组移除 atb test、组间恰好一个空行；修订点：`atb test next` 移入「不再出现」清单、行数 117→107；原 REQ-20261207-005 无编号与说明段断言保留）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testProseRemovedAndCommandsIntact"
}
```

### SC-4 服务端 AI 测试接口下线

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-4 服务端 AI 测试接口下线**：`POST /api/test/create`、`POST /api/test/abort`、`GET /api/test/prompt`、`GET /api/test/current`、`GET /api/test/records` 五个端点不再注册，请求落入未知接口统一 404（`未知接口：<METHOD> <path>`，沿用 REQ-20260926-002 端点下线先例）；看板其余接口行为不变。

#### 正常流程

##### SC-4 五个端点统一 404 且既有接口照常

对应规格：SC-4（五端点 404 + 未知接口口径错误体；对照基线 `/api/board` 仍 200）。真实入口：对 lite-server 真实生产服务直发五个请求与一个既有接口请求。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs",
  "method": "testOfflineTestApiEndpointsReturn404"
}
```

### SC-5 历史数据保留与其余功能互不拖累

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-5 历史数据保留与其余功能互不拖累**：`runtime/test/`（runs/、baseline/、loop.json）原样保留——打开看板、切换档位与页签、执行 `atb test`、任意看板操作都不修改 / 删除 / 清空该目录（文件字节级不变）。AI 分析 / AI 开发 / AI 总结 / AI 翻译 / 定时任务分区行为不变；「待测试」状态机与人工确认完成流程不变；定时测试（cron）运行期间人工开发收口合回延后的既有互斥联动不变【推导，该联动属定时测试与人工收口，非 AI 测试专属】。

#### 正常流程

##### SC-5 下线相关操作不修改历史账本（与 SC-2 / SC-3 共用用例）

对应规格：SC-5 的「历史数据字节级保留」：OFFLINE-02 断言看板切档、开详情全程两条 run.json 与损坏文件字节不变、无新增运行目录；TEST-RETIRED-01 断言执行下线命令后状态文件、运行记录、loop 状态字节不变、无新增目录与认领锁（主分组分别为 SC-2 / SC-3，统计只计一次）。「其余功能不变」未新增重复护栏：AI 分析 / AI 开发 / AI 总结 / AI 翻译 / 定时任务与人工确认流程由本轮全部保留的既有用例继续守护。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs",
  "method": "testOfflineAwaitingLaneHasNoQuickEntryAndNoBadges"
}
```

```code-ref-js
{
  "path": "scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs",
  "method": "testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects"
}
```

### SC-6 历史账本异常形态不拖累看板

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-6 历史账本异常形态不拖累看板**：`runtime/test/runs/` 下运行目录缺失或 run.json 损坏时（既有降级口径），看板列表与详情照常加载、无报错、无 AI 徽标；损坏文件原样保留（下线后装配链路移除，页面不得因账本存在产生新报错路径）。

#### 异常流程

##### SC-6 损坏 run.json 下看板照常加载且文件原样（与 SC-2 共用用例）

对应规格：SC-6（损坏账本降级、页面零报错、文件原样；主分组 SC-2，统计只计一次）。前置含一条损坏 run.json 播种，OFFLINE-02 的基线断言（条目行可见）与字节保留断言即本规格的判定。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs",
  "method": "testOfflineAwaitingLaneHasNoQuickEntryAndNoBadges"
}
```

### SC-7 已分发在外的旧调度提示词执行结果可解释

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-7 已分发在外的旧调度提示词执行结果可解释**：拿着旧版「AI 测试调度提示词」到新版执行（其领取命令即 `atb test next …`）时，得到 SC-3 的下线说明并失败退出——不静默成功、不产生半状态，主会话可据此停止派发、改走人工测试。

#### 异常流程

##### SC-7 旧提示词领取命令得到下线说明并失败退出（与 SC-3 共用用例）

对应规格：SC-7（不静默成功、零半状态；主分组 SC-3，统计只计一次）。TEST-RETIRED-01 的输入正是旧调度提示词里的领取命令，其退出码、说明与零副作用断言即本规格的判定。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs",
  "method": "testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects"
}
```
