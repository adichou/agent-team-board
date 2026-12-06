# BUG-20261203-010 用例文档

## 用例统计

本单按预期行为登记 2 组、16 条用例。EXPECT-01：SC-08（分析轮登记的既有用例）、SC-15 / SC-16 / SC-17（2026-12-04 QA 补充，提交 b74bc9a1 带入）、SC-18 至 SC-23（2026-12-06 QA 补充）；EXPECT-02：SC-40 / SC-42（分析轮登记的既有用例）、SC-43（2026-12-04 QA 补充）、SC-44（2026-12-06 QA 补充）。2026-12-06 之前的引用块原文与登记时一致；该轮 QA 只新增用例，未修改任何既有用例。

| 预期行为 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 全量测试失败禁止推送且失败原因列出失败用例 | SC-08 / SC-15 / SC-16 / SC-17 / SC-18 / SC-19 / SC-20 / SC-21 / SC-22 / SC-23 | 10 | `scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · `testMainTestFailureStopsPublish` / `testMultipleFailureNamesListed` / `testFailureNamesTruncatedAfterFive` / `testFailureWithoutListFallsBackToNpmReason`；`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testExactlyFiveFailureNamesAllListed` / `testFailureNameWithMarkupIsShownAsText` / `testOverlongFailureNamesAreTruncated` / `testFailureNamesFromStdoutAreListed` / `testBlankFailureNamesFallBackToNpmReason` / `testRetryAfterFailureSucceeds` |
| EXPECT-02 运行记录如实显示清理结果 | SC-40 / SC-42 / SC-43 / SC-44 | 4 | `scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testRunRecordsShowWorktreePathAndState` / `testMergeFailureConfirmAndContinueCompletesMerge` / `testMergeSuspensionShowsFailureNotMerged`；`scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs` · `testOpenRecordsPaneRefreshesWorktreeState` |

没有占位用例，不删除任何用例。2026-12-06 QA 补充用例放进本单专属的两个新文件（`publish-failure-names-bug-20261203-010.test.mjs`、`worktree-records-refresh-bug-20261203-010.test.mjs`），避免与其他条目在共享测试文件末尾追加造成合回冲突。

**用例影响与修订说明（2026-12-03，run-20261203-723 开发交回后复核）：**

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-08 main 全量测试失败后不推送 | `publish-push-req-20261201-010.test.mjs` · `testMainTestFailureStopsPublish` | 无变化（断言即本单 EXPECT-01） | 无 | 保留用例与断言不动；开发已修复 `scripts/lib/build-publish.mjs` `f_mainTestStep`（失败原因附失败用例名），本轮复跑 SC-08 绿灯 | `node --test --test-name-pattern="SC-08" scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` |
| SC-40 运行记录显示工作区路径与状态 | `worktree-records-req-20261125-005.test.mjs` · `testRunRecordsShowWorktreePathAndState` | EXPECT-02 修订：原断言「已合回，清理待处理」的前提（内存 Git 无法核对分支与删除）失效——开发实测模拟 Git 下清理完整成功（目录删除、`update-ref -d` 成功、工作区记录删除），显示「已合回并删除」是如实展示 | 断言目标从「清理待处理」改为「已合回并删除」；新增清理成功的独立事实核对（工作区目录与 `runtime/workspaces/<条目>.json` 记录确已删除） | 直接修改用例：注释与断言对齐修订后的 EXPECT-02，补两条 `existsSync` 独立核对；不改流程与入口 | `node --test scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` |
| SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 | 同上文件 · `testMergeFailureConfirmAndContinueCompletesMerge` | 同 SC-40（EXPECT-02 修订） | 同 SC-40；另因附带发现①（页签复用旧渲染、约 8 秒轮询才刷新），最终状态断言改用 `expect(...).toContainText(..., { timeout: 20000 })` 等待页面自身轮询刷新到账本终态，不用固定睡眠 | 直接修改用例：断言改「已合回并删除」+ 工作区记录删除核对 + 轮询等待；刷新滞后问题建议另单登记 | 同上 |

修订后实测（2026-12-03 refine 复核，run-20261203-232257-3013）：`node --test --test-name-pattern="SC-08" scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` 通过；`node --test scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` 3 条中 SC-40、SC-41 通过，SC-42 红灯（待实现行为，见下）；修订文件 `npx eslint … --max-warnings 0` 退出码 0。

**CLI 入口迁移（2026-12-03，run-20261203-232257-3013）：** dev 提交 26c602fe（REQ-20261201-012）移除批次机制后，`batch create` / `batch next` 命令已不存在，本单用例文件 `worktree-records-req-20261125-005.test.mjs` 的 helper `f_batchReserve`（SC-40/41/42 共用）因调用 `batch create` 直接退出 1——这是开发交回时 SC-40/41/42 准备阶段失败的根因，属该提交对存量用例的迁移缺口。修订：helper 改调 `loop next --by <owner> --json`（实时领取已计划队列队首，返回同样含 runId、itemId、worktree.path），去掉 `batch create` 前置与 `create` 参数；随后的 `claim`、`report`、`run receipt` 调用不变；文件内注释同步改述 loop 入口。不删用例、不改业务断言。

**SC-42 本轮红灯根因（待实现行为，须由开发修复业务源码）：** 用例流程本身已能走通（确认卡出现→核验→保持挂起→确认并继续→卡片消失→dev 出现提交→工作区与工作区记录删除，均通过），红在最终展示断言：确认并继续后运行记录的「工作区」一格 20 秒内始终显示「合回失败」。经真实链路复核：`runtime/dispatch/runs/<runId>/run.json` 的工作区状态已正确落账为 `merged`（临时探针实测），`/api/batch/records` 也按账本实时返回——问题在页面刷新链路：`scripts/web/actions/tasks.mjs` `f_refreshBatchData` 的渲染签名里记录行只含 `runId + result + attempt`（不含 `worktree.state`），确认并继续只改 `worktree.state` 时签名不变、抽屉不重绘；批次世界里批次状态变化会附带触发重绘掩盖了该缺口，REQ-20261201-012 改实时 loop 后不再有批次状态变化，记录格就此停在回执时的「合回失败」。这把 README「附带发现①」（约 8 秒轮询滞后）细化为确定性缺陷：不是滞后，而是签名剪枝遗漏 `worktree.state` 导致清理结果永不刷新。修复点在业务源码（把工作区状态纳入记录行签名，或确认并继续成功后主动刷新记录），SC-42 保持红灯作为本单待实现行为的验收。

其余 16 条失败（条目详情 5、设置 6、任务 5）**不在本单登记用例引用**：它们对应其他条目的既有规格，是否属于独立问题须由开发在本单复验（按 README「复现步骤」第 3 步），确认后另单追踪；登记时未定位统一根因，不凭现象猜断言。

**2026-12-05 开发轮实测（run-20261205-770，复工复验）：** 工作区基于最新 dev（已含上一轮修复 01d6ceed 与 QA 补充用例 b74bc9a1）。修复前复跑本单 7 条关联用例：SC-17 红灯（实际提示 `main 全量测试失败 0 个用例：npm error …`，臆造数量）、其余 6 条绿；修复 `scripts/lib/build-publish.mjs` `f_mainTestStep` 回退分支（清单为空时失败原因写「main 全量测试失败：<npm 错误摘要>」，不写臆造数量）后 7 条全绿。本轮无新增用例、无用例文件改动。SC-42 红灯根因（见上）已由上一轮修复（`worktree.state` 纳入 `f_refreshBatchData` / `f_refreshRefineData` 记录行签名，提交 01d6ceed），本轮复跑 SC-42 绿灯；上文两处「红灯 / 待实现」记录为历史留痕。

## 具体用例

### EXPECT-01 main 全量测试失败时发布停止，失败原因列出失败用例

#### 失败原因列出失败用例名的分支覆盖（2026-12-04 QA 补充）

##### SC-15 多个失败用例时失败原因逐个列出用例名

- 对应预期行为：EXPECT-01（多个失败用「、」连接的界面设计口径）。
- 前置数据：发布夹具项目带 test 脚本；模拟 npm / node 跑测试一律失败，stderr 含三条 `not ok`（示例用例甲/乙/丙）。
- 操作：发布页签点「发布」并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败提示逐个列出三个用例名并以「、」连接（匹配 `/示例用例甲、示例用例乙、示例用例丙/`）；步骤状态 main-test=failed、其余 pending、npm=skipped。
- 文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · `testMultipleFailureNamesListed`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs", "method": "testMultipleFailureNamesListed"}
```

##### SC-16 失败用例超过 5 个时列前 5 个并以「等 N 个」收尾

- 对应预期行为：EXPECT-01（失败原因可另单追踪，同时防刷屏）。
- 前置数据：模拟 npm / node 失败，stderr 含六条 `not ok`（用例一至用例六）。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败提示列前 5 个用例名并以「等 6 个」收尾（匹配 `/用例一、用例二、用例三、用例四、用例五 等 6 个/`），第 6 个用例名不逐个出现。
- 文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · `testFailureNamesTruncatedAfterFive`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs", "method": "testFailureNamesTruncatedAfterFive"}
```

##### SC-17 无可解析失败清单时回退 npm 错误摘要（2026-12-05 开发轮已修复转绿）

- 对应预期行为：EXPECT-01（失败原因必须给可追踪线索，不能只报数量）。
- 前置数据：模拟 npm test 失败但 stderr 没有 `not ok` 行（`npm error Lifecycle script \`test\` failed.` / `npm error errno 1`），即清单为空、走回退分支。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败原因回退带上 npm 错误摘要（匹配 `/errno 1/`），且不得显示臆造的「0 个用例」数量——用例失败总数未知，报 0 属臆造（与本单 SC-TR-01「记未知不臆造」同一口径）。
- 2026-12-04 QA 实测红灯：实际提示为 `main 全量测试失败 0 个用例：npm error …`——回退分支确实带了摘要，但仍显示「0 个用例」；修复点在 `scripts/lib/build-publish.mjs` `f_mainTestStep`（清单为空时数量应记未知或省略，不写 0）。
- 2026-12-05 开发轮（run-20261205-770）已修复转绿：清单为空时失败原因改为 `main 全量测试失败：<npm 错误摘要>`，不再写臆造数量；修复前复跑红灯、修复后复跑绿灯，用例与断言未改。
- 文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · `testFailureWithoutListFallsBackToNpmReason`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs", "method": "testFailureWithoutListFallsBackToNpmReason"}
```


#### 边界值、异常输入与重试分支（2026-12-06 QA 补充）

##### SC-18 失败用例恰好 5 个时逐个列全不加收尾

- 对应预期行为：EXPECT-01（「超过 5 个才以等 N 个收尾」的边界值）。
- 前置数据：发布夹具带 test 脚本；模拟 npm test 失败，stderr 含五条 `not ok`（甲一至甲五）。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送、步骤状态 main-test=failed；失败原因列全 5 个用例名，不出现「等 N 个」收尾。
- 2026-12-06 QA 实测：绿灯。
- 文件 / 方法：`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testExactlyFiveFailureNamesAllListed`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs", "method": "testExactlyFiveFailureNamesAllListed"}
```

##### SC-19 失败用例名含标记文本时按纯文本显示

- 对应预期行为：EXPECT-01（失败原因列出用例名原文）。
- 前置数据：模拟 npm test 失败，用例名是 `<img src=x onerror=1>标记用例`。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败提示原样显示用例名文本，提示区域内不生成 img 元素。
- 2026-12-06 QA 实测：绿灯。
- 文件 / 方法：`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testFailureNameWithMarkupIsShownAsText`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs", "method": "testFailureNameWithMarkupIsShownAsText"}
```

##### SC-20 失败用例名超长时截断并省略

- 对应预期行为：EXPECT-01；截断上限 300 字取自 design.md 方案第 1 点（防刷屏）。
- 前置数据：两条用例名各 150 字（合计 301 字），模拟 npm test 失败。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败原因保留「失败 2 个用例」，用例名列表以省略号收尾且总长不超过 300 字加省略号。
- 2026-12-06 QA 实测：绿灯。
- 文件 / 方法：`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testOverlongFailureNamesAreTruncated`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs", "method": "testOverlongFailureNamesAreTruncated"}
```

##### SC-21 失败用例名在标准输出时也能列出

- 对应预期行为：EXPECT-01。
- 前置数据：`not ok` 行只出现在 npm test 的标准输出，stderr 只有 npm 生命周期报错。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败原因列出标准输出里的用例名。
- 2026-12-06 QA 实测：绿灯。
- 文件 / 方法：`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testFailureNamesFromStdoutAreListed`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs", "method": "testFailureNamesFromStdoutAreListed"}
```

##### SC-22 失败清单有用例但名字为空时回退错误摘要

- 对应预期行为：EXPECT-01（失败原因必须给可追踪线索，不能只报数量；与 SC-17 同一口径）。
- 前置数据：模拟 npm test 失败，stderr 为 `not ok 1 - `（有用例、名字为空）加 npm 错误摘要。
- 操作：发布并确认，等发布动作结束。
- 预期：版本未发布、零推送；没有任何可列的用例名时失败原因回退 npm 错误摘要（含 `errno 1`），不得以空的用例列表收尾。
- 2026-12-06 QA 实测红灯：实际提示为 `main 全量测试失败 1 个用例：`——列表为空却只报数量，没有任何可追踪线索。修复点在 `scripts/lib/build-publish.mjs` `f_mainTestStep`：判断是否列出用例名应看「有没有非空用例名」，而不是「失败清单长度是否大于 0」。
- 2026-12-06 开发轮（run-20261206-818）已修复转绿：`f_mainTestStep` 改为先取 `f_failureNames` 结果，非空才走「失败 N 个用例：名单」分支、否则回退 npm 错误摘要；修复前复跑红灯（复现 QA 实测提示）、修复后本文件 6 条全绿，用例与断言未改。
- 文件 / 方法：`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testBlankFailureNamesFallBackToNpmReason`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs", "method": "testBlankFailureNamesFallBackToNpmReason"}
```

##### SC-23 测试失败后重试通过则发布完成

- 对应预期行为：EXPECT-01（界面设计：其余步骤状态、重试入口不变）。
- 前置数据：发布夹具带 test 脚本；首次 npm test 失败（`not ok 1 - 待修用例`），之后改为通过。
- 操作：发布并确认 → 失败后点「重试」并再次确认，等发布动作结束。
- 预期：重试重新执行 main 全量测试；通过后按顺序推送 main、dev，版本置为已发布；旧失败提示消失；步骤状态全部 done、npm=skipped。
- 2026-12-06 QA 实测：绿灯。
- 文件 / 方法：`scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · `testRetryAfterFailureSucceeds`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs", "method": "testRetryAfterFailureSucceeds"}
```

#### 正常流程中的缺陷行为（开发已修复）

##### SC-08 main 全量测试失败后不推送

- 对应预期行为：EXPECT-01。
- 前置数据：发布夹具项目带 test 脚本；模拟 npm（argv 含 test）与 node（argv 含 --test）一律失败，stderr 为 `not ok 1 - 示例用例`。
- 操作：发布页签点「发布」并确认，等发布动作结束。
- 预期：版本未发布、零推送；失败提示 `[data-rel-ver] [role="alert"]` 匹配 `/示例用例/`。开发已在 `scripts/lib/build-publish.mjs` `f_mainTestStep` 修复（失败原因附失败用例名），本轮复跑绿灯。
- 文件 / 方法：`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · `testMainTestFailureStopsPublish`

```code-ref-js
{"path": "scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs", "method": "testMainTestFailureStopsPublish"}
```

### EXPECT-02 运行记录如实显示清理结果（2026-12-03 修订）

#### 挂起期间如实展示（2026-12-04 QA 补充）

##### SC-43 合回失败挂起时运行记录如实显示合回失败

- 对应预期行为：EXPECT-02 不变量——清理结果未确认完成前不得宣称「已合回并删除」。
- 前置数据：loop 领取并认领，工作区写实现并上报；回执前把看板目录切到别的分支（合回失败挂起，工作区目录与工作区记录此时都还在）。
- 操作：打开任务页「运行记录」页签，读该条运行的工作区一格。
- 预期：工作区一格如实显示「合回失败」，不出现「已合回并删除」；悬停 `title` 保留完整工作区路径。
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testMergeSuspensionShowsFailureNotMerged`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs", "method": "testMergeSuspensionShowsFailureNotMerged"}
```


#### 页签已打开后的状态刷新（2026-12-06 QA 补充）

##### SC-44 运行记录页签已打开时合回失败状态随账本刷新

- 对应预期行为：EXPECT-02（工作区一格按实际清理结果如实切换；本单根因是记录行渲染签名不含工作区状态）。
- 前置数据：loop 领取并认领，工作区写实现并上报；合回前先打开「运行记录」页签（此时还没有工作区一格）；再把看板目录切到别的分支后交回执（合回失败挂起）。
- 操作：保持页签打开不重开，等页面自身轮询。
- 预期：工作区一格出现并显示「合回失败」，不出现「已合回并删除」；悬停 `title` 是完整工作区路径；工作区记录仍在。
- 2026-12-06 QA 实测：绿灯。
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs` · `testOpenRecordsPaneRefreshesWorktreeState`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs", "method": "testOpenRecordsPaneRefreshesWorktreeState"}
```

#### 正常流程（合回成功，清理完整成功）

##### SC-40 运行记录显示工作区路径与状态

- 对应预期行为：EXPECT-02。
- 前置数据：批量开发两个条目，甲上报收口合回、乙受阻停放。
- 操作：打开任务页「运行记录」页签读甲那行。
- 预期：合回成功且清理完整成功时，甲那行工作区一格如实显示「已合回并删除」，悬停 `title` 是工作区路径；独立事实：工作区目录与 `runtime/workspaces/<条目>.json` 记录均已删除。
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testRunRecordsShowWorktreePathAndState`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs", "method": "testRunRecordsShowWorktreePathAndState"}
```

#### 异常流程（合回失败经人工确认恢复）

##### SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回

- 对应预期行为：EXPECT-02。
- 前置数据：批量领取并认领，工作区写实现并上报；回执前把看板目录切到别的分支（合回失败挂起）；人工切回 dev 后在确认面板核验、保持挂起。
- 操作：点「确认并继续」，等确认卡消失后打开「运行记录」页签，等页面轮询刷新到账本终态。
- 预期：dev 出现本单提交、工作区目录与工作区记录删除；运行记录如实显示「已合回并删除」。清理结果未确认完成（`cleanup-pending` 且工作区记录仍在）时才显示「已合回，清理待处理」——该不变量保留，不在本用例伪造。
- 文件 / 方法：`scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · `testMergeFailureConfirmAndContinueCompletesMerge`

```code-ref-js
{"path": "scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs", "method": "testMergeFailureConfirmAndContinueCompletesMerge"}
```
