# 测试用例 — REQ-20261210-002 待测试条目区分已合入与未合入：已合入的条目不支持退回，并提供「取消合入」；未合入的条目支持退回重新分析和开发

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮共登记 **11 条 TDD 红灯用例**（分析阶段登记、实现前必红的有效断言失败，无 `assert.ok(false)` 占位），另修订 **2 条受本单规格影响的既有用例**（保持绿灯的装配口径调整，见下方影响表）。实现转绿后全量验证发现 **28 例既有夹具用例的构造口径与本单已确认规格冲突**（分析阶段影响清单漏列，REQ-20261125-005 交回分析），已在重新分析轮按下方影响表修订为等价构造并全量跑绿。各规格维度分布：

| 规格 | 用例编号 | 数量 | 测试文件与方法 |
| ---- | ---- | ---- | ---- |
| SC-1 已合入 / 未合入徽标 | SC-1-01 | 1 | ui/requirements/merge-state-req-20261210-002.test.mjs · testMergedBadgesShownOnCardAndDrawer |
| SC-2 已合入条目禁止退回 | SC-2-01、SC-2-02、SC-2-03 | 3 | 同上文件 · testMergedDrawerHidesReturnsShowsCancelMerge / testStatusApiRejectsReturnForMergedItem；bin/tasks/merge-state-cli-req-20261210-002.test.mjs · testCliRejectsReturnForMergedItem |
| SC-3 取消合入 | SC-3-01、SC-3-02、SC-3-03 | 3 | ui/requirements/merge-state-req-20261210-002.test.mjs · testCancelMergeModalShowsThreeReasonOptions / testCancelMergeCreatesRevertAndCopyItems / testCancelMergeDismissCreatesNothing |
| SC-4 取消「确认完成」入口 | SC-4-01、SC-4-02、SC-4-03、SC-REQ-FLOW-08（受影响修订，本轮重登记为红灯） | 4 | ui/requirements/merge-state-req-20261210-002.test.mjs · testTestingDrawerHasNoDoneButton / testStatusApiRejectsDoneForTestingItems；bin/tasks/merge-state-cli-req-20261210-002.test.mjs · testCliRejectsDoneForTestingItem；ui/requirements/requirements-transitions.test.mjs · test_SC_REQ_FLOW_08_待测试确认完成入口移除且接口拒绝完成 |
| SC-5 未合入条目退回保持 | 豁免专用用例（见该节） | 0 | — |

**环境边界**：页面用例走 lite 链（真实页面 + 生产前后端，`i_openReqBoard` 装配）；CLI 用例走 litenvi 内存世界虚拟子进程（零真实 OS 进程）。「已合入」现场按合回账本形状播种（`runtime/commits/runs/<runId>/run.json`，`phase=committed`，只写初始条件）；「未合入」= 已上报但无该留痕（合回失败 / 合回延后等价）。判定依据与「是否上报过」解耦（README 决定①）。新增界面文案的中英文同步由既有护栏 `ui/i18n/i18n-wiring.test.mjs` 在开发阶段承接，本轮不重复登记英文断言。

**执行命令**（红转绿后全量以 `npm test` 为准）：

```bash
node --test scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs
node --test scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs
node --test scripts/tests/ui/requirements/requirements-transitions.test.mjs
npx eslint scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs scripts/tests/ui/requirements/requirements-transitions.test.mjs --max-warnings 0
```

**受影响既有用例（REQ-20261201-003 要求的影响清单）**：本单 SC-4 取消「待测试 → 已完成」后，两条既有用例的旧预期不再成立，已按规格直接修订（不只写影响说明）：

| 用例编号与名称 | 实际文件/方法 | 规格变化 | 影响与修订动作 | 本轮执行命令 |
| ---- | ---- | ---- | ---- | ---- |
| SC-REQ-FLOW-08 待测试确认完成入口移除且接口拒绝完成（原「待测试确认完成及撤销」） | ui/requirements/requirements-transitions.test.mjs · test_SC_REQ_FLOW_08_待测试确认完成入口移除且接口拒绝完成 | SC-4：待测试条目不再人工确认完成（决定⑤⑥），原「点完成落盘 done + toast 撤销」路径取消 | 重写预期：断言详情无完成按钮、状态接口拒绝 done、状态与 history 零变化；随完成入口取消，撤销断言一并移除。修订原因：原断言与本单新拦截直接冲突，保留会在实现后转红。登记为本轮红灯用例（见 SC-4 组） | 见上方命令第 3 行 |
| SC-REQ-FLOW-14 确认完成释放认领锁 | ui/requirements/requirements-transitions.test.mjs · test_SC_REQ_FLOW_14_确认完成释放认领锁 | 同上（SC-4）：原夹具用已上报条目点完成 | 夹具改为**未上报**的开发中条目（档位同步改 developing）——完成释放认领锁的行为本身未被本单取消，只是待测试形态不再可达该入口；保持绿灯，预期不变 | 同上 |
| SC-24 确认完成后被驳回，从 dev 最新提交重新创建工作区 | bin/agent/worktree-lifecycle-req-20261125-005.test.mjs · testRejectedAfterDoneRebuildsFromDev | 同上（SC-4）：人工确认完成前的条目处于待测试（已上报） | 装配口径调整：上报收口后先清除上报标记（模拟条目离开待测试后再完成）再执行 `atb status done`；被验证的「驳回后从 dev 重建工作区」流程与断言不变；保持绿灯 | `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`（修订后 69/69 通过） |
| BUG-20261205-001 重建认领基线校正 SC-01～SC-03（3 例） | bin/agent/baseline-rebuild-bug-20261205-001.test.mjs · testRebuildClaimRefreshesRequeuedBaseline / testRebuildClaimRemovesTargetDeletedBaselineEntry / testRebuildRefreshDoesNotShieldOwnCaseChange | SC-2（决定①）：夹具先 report（真实合回 dev、留下 phase=committed 合回账本）再用人工 `atb status <ID> planned` 退回已计划构造重排轮——已合入条目的人工退回被拦截，拦截发生在落盘之前 | 夹具前置构造调整（被测的重建认领基线校正行为不变）：`f_roundOneAndReopen` 里的人工退回改调 `f_seedPlannedForReclaim()`——夹具按人工退回的清理口径直接构造已计划现场（补状态流转留痕、清空认领人与上报标记、删认领锁）；report 收口合回与其「工作区目录 / 工作分支已清理」断言保留；其余断言不变；保持绿灯 | `node --test scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs`（修订后 3/3 通过） |
| BUG-20261205-001 重建认领路径分支 SC-04～SC-08（5 例） | bin/agent/baseline-rebuild-paths-bug-20261205-001.test.mjs · testRebuildClaimWithResidualBranchCorrectsBaseline / testRebuildClaimMixedDevChangesAndOwnChange / testRebuildClaimOwnChangeOnDevChangedFileIsCaught / testRebuildClaimAcrossRepeatedCyclesKeepsCorrecting / testRebuildClaimThenReclaimKeepsCorrectedBaseline | 同上（SC-2，决定①）：同款「report 合回后人工退回已计划」构造被拦截 | 夹具前置构造调整（被测的重建认领校正行为不变）：`f_roundAndReopen` 同款改调 `f_seedPlannedForReclaim()`；SC-07 连续两轮的第二轮现场改由 `f_seedPlannedForReclaim()` + `f_clearWorktreeScene()`（删工作区目录、按产品同款 `update-ref -d` 幂等删工作分支、删工作区记录）构造，两次上报成功断言保留；其余断言不变；保持绿灯 | `node --test scripts/tests/bin/agent/baseline-rebuild-paths-bug-20261205-001.test.mjs`（修订后 5/5 通过） |
| BUG-20261204-004 解除清理记录 SC-01～SC-09、SC-15～SC-20、SC-22（16 例）与 SC-24（改写） | bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs · testReleaseKeepsWorktreeAndRecordsTrace 等（见文件内各 test 注册） | SC-2 / SC-4（决定①⑤⑥）：`f_reachDeadlock` 先 report（合回成功、复验失败留 cleanup-pending 记录）再用人工退回已计划 / 已接受构造「条目已计划」——已合入条目的人工退回被拦截；SC-24 的被测入口（人工退回已接受）本身被取消 | 16 例夹具前置构造调整（被验证的解除、复验、守卫与认领行为不变）：`f_reachDeadlock` 的 toPlanned 改调 `f_seedPlannedForReclaim()`（含等待中提交挂起按 BUG-20261128-006 退回作废口径作废），条目状态断言 planned 继续成立；SC-06 尾段同款替换；SC-24 改写为「人工退回已接受被新规格拒绝 + 条目状态文件与已合回工作区现场零变化（含不停放）」，与拦截原子性一致；保持绿灯 | `node --test scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`（修订后 20/20 通过） |
| BUG-20261129-008 合回后重新复验 SC-06、SC-07（2 例） | bin/agent/worktree-reverify-bug-20261129-008.test.mjs · testClaimBlockedPointsToReverifyEntry / testClaimWorksAfterReverifyCleanup | SC-2（决定①）：同款「report 合回（复验失败）后人工退回已计划」构造被拦截 | 夹具前置构造调整（被验证的复验、清理与认领守卫行为不变）：人工退回改调 `f_seedPlannedForReclaim()`（含等待中提交挂起作废——否则认领先被「待人工确认提交」挡住，走不到被验证的清理记录守卫）；其余断言不变；保持绿灯 | `node --test scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs`（修订后 7/7 通过） |
| REQ-20261126-005 删除清理工作区 SC-06（1 例） | bin/agent/delete-worktree-req-20261126-005.test.mjs · testCleanupPendingLeftoverRemovedWithItem | SC-2 / SC-4（决定①⑤⑥）：原构造为上报（合回成功、cleanup-pending 遗留）后人工依次流转 done → in-progress → planned → accepted → submitted——人工确认完成被 SC-4 拦截、后续人工退回被 SC-2 拦截 | 夹具前置构造调整（被验证的「删除条目时清理遗留记录与工作分支」行为不变）：人工依次流转改调 `f_seedSubmitted()`——夹具按人工流转后的清理口径直接构造待接受现场（补流转留痕、清认领人 / 上报标记 / 上次上报摘要、删认领锁）；删除与清理断言不变；保持绿灯 | `node --test scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs`（修订后 8/8 通过） |

**漏列说明与共同修订口径（重新分析轮补充）**：上表后 5 行是全量验证时发现的分析阶段漏列项——这些夹具的共同构造形态是「先 report（系统真实合回 dev、写入 `phase=committed` 合回账本）→ 再用人工 `atb status` 退回 / 置 done 继续流转」，在本单已确认规格（README 决定①⑤⑥）下这些人工流转必须被拦截，故用例红。按 REQ-20261204-005 与 REQ-20261125-005 的交回分析规范修订：被验证的业务行为（重建认领基线校正、解除清理记录、复验、认领守卫、删除清理）都不是这次人工流转本身，改由夹具按人工流转的清理口径直接构造目标状态——补一条状态流转留痕、清空认领人与上报标记（回待接受时另清上次上报摘要）、删除认领锁、等待中的「待人工确认提交」按 BUG-20261128-006 的退回作废口径一并作废；不修改业务源码、不删减或放宽任何断言。例外是 cleanup-release 的 SC-24：它的被测入口（人工退回已接受）被本单直接取消，改测拦截本身与现场零变化（对应 SC-2 与异常流程「拦截的原子性」）。

其余命中检索（`agentCompletedAt` × `done`、退回入口用例）逐文件核对后确认不受影响：相关用例的条目均无合回账本（未合入）或不在待测试形态点完成（如 AI 测试账本 `phase:'done'` 属测试运行账本，与条目状态机无关；`drawer-accepted-return-req-20261204-005` 各例的条目未合入，退回行为保持）。

**全量验证结果（重新分析轮）**：修订后工作区全量 `npm test` 通过 2089/2089（第一轮曾出现 1 例范围外偶发失败 `ui/requirements/drawer-tabs-row.test.mjs` SC-REQ-TABSROW-05、第二轮 `ui/build/build-local-deps-req-20261116-003.test.mjs`「dependencies 引入 file: 依赖时合并被拒」，两例与本单规格无关联、单跑均绿、第三轮全量已全绿，判定为全量负载下的时序不稳定，如实记录）。5 个修订文件的 eslint 检查 0 错 0 警（`npx eslint <文件> --max-warnings 0`）。

## 具体用例

### SC-1 已合入 / 未合入徽标

#### 正常流程

##### SC-1-01 待测试条目在列表卡片与详情抽屉显示已合入 / 未合入徽标

对应规格：SC-1（判定以真实合回事实为准；已合入 = 有合回账本 phase=committed 留痕，未合入 = 已上报无留痕）。
准备：两条待测试条目，甲带合回账本、乙无账本；操作：确认档列表与两个详情抽屉；预期：甲显示「已合入」徽标（`data-merge-state="merged"`），乙显示「未合入」徽标（`data-merge-state="unmerged"`），列表与详情一致。
红灯原因：徽标渲染尚未实现，列表与抽屉中定位不到徽标元素，存在性断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testMergedBadgesShownOnCardAndDrawer"
}
```

### SC-2 已合入条目禁止退回

#### 正常流程

##### SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入

对应规格：SC-2 界面侧（三个退回入口逐一收口的第一层：按钮不渲染）与 SC-3 入口存在性。
准备：已合入待测试条目；操作：打开详情抽屉；预期：「↩ 退回已计划」「↩ 退回已接受（交回分析）」都不渲染，操作区有「取消合入」按钮。
红灯原因：当前实现仍为所有待测试条目渲染退回按钮，按钮数为 1 而非 0，否定断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testMergedDrawerHidesReturnsShowsCancelMerge"
}
```

#### 异常流程

##### SC-2-02 看板状态接口拒绝已合入条目退回

对应规格：SC-2 接口侧（按钮隐藏只是拦截的一部分，状态接口同口径拒绝）。
准备：已合入待测试条目；操作：POST /api/item/<ID>/status 提交 to=planned 与 to=accepted；预期：两次都非 200，错误说明「已合入」并指引「取消合入」，条目状态、上报标记、认领者原样。
红灯原因：当前接口放行流转（返回 200 且状态文件落盘 planned），拒绝断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testStatusApiRejectsReturnForMergedItem"
}
```

##### SC-2-03 终端拒绝已合入条目退回

对应规格：SC-2 终端侧（`atb status <ID> planned|accepted` 与看板同口径）。
准备：待测试且已合入条目（播种合回账本）；操作：人工执行两条退回命令；预期：均非 0 退出，错误说明「已合入」并指引「取消合入」，状态、上报标记、认领者、认领锁原样。
红灯原因：当前 CLI 放行退回（退出码 0），非 0 断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs",
  "method": "testCliRejectsReturnForMergedItem"
}
```

### SC-3 已合入条目提供「取消合入」

#### 正常流程

##### SC-3-01 取消合入弹窗展示三个原因选项

对应规格：SC-3 第一步（点击按钮弹窗、原因固定三项：需求不合理 / 实现不合理 / 质量不过关）。
准备：已合入待测试条目；操作：详情点「取消合入」；预期：弹窗可见，原因单选恰好三项且文案固定。
红灯原因：「取消合入」按钮尚未实现，守卫的存在性断言失败（ERR_ASSERTION），后续弹窗交互未达。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testCancelMergeModalShowsThreeReasonOptions"
}
```

##### SC-3-02 确认取消合入创建回退单与复制单

对应规格：SC-3 第二步（决定③的两件事：新提回退单回退全部提交 + 复制单复制原条目内容并写明回退原因，均为待接受需求单）。
准备：已合入待测试条目（基线看板恰好两条）；操作：弹窗选「质量不过关」并确认；预期：恰好新增两个 submitted 需求单（runtime/status 独立观测）；回退单内容含原条目编号、「回退」与所选原因；复制单内容含原条目描述与所选原因（条目 README 独立观测）。
红灯原因：「取消合入」入口未实现，守卫断言失败（ERR_ASSERTION），创建流程未达。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testCancelMergeCreatesRevertAndCopyItems"
}
```

#### 异常流程

##### SC-3-03 关闭取消合入弹窗不创建条目

对应规格：SC-3 异常流程（放弃操作无副作用；未选原因时确认禁用由弹窗交互承接）。
准备：已合入待测试条目（基线条目编号集合）；操作：打开弹窗后点「关闭」；预期：弹窗收起，不新增任何条目，原条目保持已合入待测试原状。
红灯原因：「取消合入」入口未实现，守卫断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testCancelMergeDismissCreatesNothing"
}
```

### SC-4 待测试条目取消「确认完成」入口

#### 正常流程

##### SC-4-01 待测试条目详情不渲染确认完成按钮

对应规格：SC-4 界面侧（决定⑤⑦：已合入与未合入都算，完成入口整体移除）。
准备：已合入与未合入各一条待测试条目；操作：分别打开详情抽屉；预期：两个抽屉都没有 data-act="done" 按钮；未合入条目仍保留两个退回按钮（SC-5 护栏）。
红灯原因：当前实现仍渲染「✓ 确认完成」，按钮数为 1 而非 0，否定断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testTestingDrawerHasNoDoneButton"
}
```

#### 异常流程

##### SC-4-02 看板状态接口拒绝待测试条目完成

对应规格：SC-4 接口侧（决定⑥：看板状态接口一并拦截）。
准备：已合入与未合入各一条待测试条目；操作：POST /api/item/<ID>/status 提交 to=done；预期：两次都非 200，错误说明不再人工确认完成、由发布流程自动处理，条目保持待测试。
红灯原因：当前接口放行完成（返回 200 且状态落盘 done），拒绝断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testStatusApiRejectsDoneForTestingItems"
}
```

##### SC-4-03 终端拒绝待测试条目手工完成

对应规格：SC-4 终端侧（决定⑥：`atb status <ID> done` 一并拦截；未合入现场已覆盖拦截规则，已合入与未合入共用同一口径）。
准备：待测试且未合入条目；操作：人工执行 `atb status <ID> done`；预期：非 0 退出，错误说明不再人工确认完成、由发布流程自动处理，条目原状。
红灯原因：当前 CLI 放行完成（退出码 0，回显已置 done），非 0 断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs",
  "method": "testCliRejectsDoneForTestingItem"
}
```

##### SC-REQ-FLOW-08 待测试确认完成入口移除且接口拒绝完成（受影响既有用例修订）

对应规格：SC-4（本单重写原「待测试确认完成及撤销」：完成入口移除、接口拒绝，撤销入口随完成入口一并取消）。
准备：一条待测试条目（已上报形态）；操作：打开详情后查完成按钮，再经状态接口直接提交 to=done；预期：按钮数为 0，接口非 200，状态保持开发中、history 零新增。
红灯原因：当前实现仍渲染完成按钮（按钮数 1），否定断言失败（ERR_ASSERTION）；接口也仍放行。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/requirements-transitions.test.mjs",
  "method": "test_SC_REQ_FLOW_08_待测试确认完成入口移除且接口拒绝完成"
}
```

### SC-5 未合入条目退回能力保持

对应规格：SC-5（未合入条目仍可退回已计划 / 退回已接受（交回分析），清理口径与 REQ-20261204-005 现状一致）。下方引用块是本轮已登记红灯用例内的护栏断言（未合入条目保留两个退回按钮），随 SC-4-01 一并执行、统计只计一次；红转绿后即同时证明未合入条目的退回入口未被本单误删。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs",
  "method": "testTestingDrawerHasNoDoneButton"
}
```

豁免专用用例：未合入条目的退回行为是 REQ-20261204-005 已交付的现状能力（退回已计划 / 退回已接受（交回分析）及其清理口径均有既有用例覆盖），本单只新增「已合入」的拦截、不改动未合入路径，无新行为可登记红灯；关键约束「合回失败 / 合回延后的已上报条目仍可退回」由 SC-2 / SC-4 用例的未合入现场与判定口径共同保证——判定只拦有合回账本留痕的条目。
