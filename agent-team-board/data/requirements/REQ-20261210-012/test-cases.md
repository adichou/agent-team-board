# 测试用例 — REQ-20261210-012 已完成的条目不允许驳回完成，改为提供“取消发布”按钮，逻辑和待测试的「取消合入」功能一样

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。下文引用块里的用例实现前全部为红灯，随本单实现逐例转绿；SC-4-01 的观察面修订见「重新分析轮修订」。

## 用例统计

本单共登记 **8 个 TDD 红灯用例**（分析阶段登记、实现前必红的有效断言失败，无占位断言、无源码字符串检查），覆盖 README 规格 SC-1 至 SC-8 全部 8 项，每项规格 1 例；其中看板页面用例 7 个（`scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs`），命令行用例 1 个（`scripts/tests/bin/tasks/status-done-reject-req-20261210-012.test.mjs`）。登记时全部为红灯（红灯原因见下表「红灯原因（当前代码）」列）；开发轮实现后 7 例转绿，SC-4-01 因用例观察面选错按 REQ-20261125-005 交回分析，重新分析轮修订观察面后转绿（见下方「重新分析轮修订」）。

| 规格 | 用例（注册名） | 文件 / 方法 | 红灯原因（当前代码） |
| ---- | ---- | ---- | ---- |
| SC-1 | SC-1-01 已完成详情不再显示驳回完成按钮 | ui/requirements/cancel-publish-…-012.test.mjs / testDoneItemHasNoRejectCompletion | 详情操作区仍渲染「↩ 驳回完成」（data-act="in-progress"），count=1 断言失败 |
| SC-2 | SC-2-01 已完成详情显示取消发布按钮 | 同上 / testDoneItemShowsCancelPublish | 「取消发布」按钮不存在，count=0 断言失败 |
| SC-3 | SC-3-01 取消发布弹窗显示三个原因选项 | 同上 / testCancelPublishDialogShowsReasons | 取消发布按钮不存在，弹窗无法打开（按钮存在断言先红） |
| SC-4 | SC-4-01 确认取消发布创建回退与复制需求 | 同上 / testCancelPublishCreatesRevertAndCopyItems | 取消发布按钮不存在，提交流程无法发生（按钮存在断言先红） |
| SC-5 | SC-5-01 英文界面下取消发布文案同步 | 同上 / testEnglishLocaleTranslatesCancelPublish | 英文词条 Cancel publish 未登记，按钮断言失败 |
| SC-6 | SC-6-01 网页状态接口拒绝已完成条目驳回 | 同上 / testStatusApiRejectsDoneRejection | 接口白名单放行 done → in-progress（返回 200），notEqual(200) 断言失败 |
| SC-7 | SC-7-01 atb status 拒绝已完成条目驳回完成 | bin/tasks/status-done-reject-…-012.test.mjs / testCliStatusRejectsDoneToInProgress | `atb status <ID> in-progress` 当前成功（退出码 0），notEqual(0) 断言失败 |
| SC-8 | SC-8-01 未选原因不能提交且取消无副作用 | ui/requirements/cancel-publish-…-012.test.mjs / testCancelPublishWithoutReasonBlockedAndCancelSafe | 取消发布按钮不存在，弹窗禁用与取消逻辑无法发生（按钮存在断言先红） |

**用例影响与修订**（规格移除 done → in-progress 边连带影响的既有用例，已按修订依据直接修改）：

| 用例编号与名称 | 实际文件/方法 | 影响与修订动作 | 本轮执行结果 |
| ---- | ---- | ---- | ---- |
| SC-REQ-FLOW-09 驳回完成及撤销 | ui/requirements/requirements-transitions.test.mjs /（原 test_SC_REQ_FLOW_09_驳回完成及撤销） | 验证目标（驳回完成按钮流转 + toast 撤销）被 SC-1 取消，**删除用例**；替代验证：SC-1-01（无驳回按钮）、SC-6-01（接口拒绝）、SC-7-01（CLI 拒绝） | 已删除；文件头留承接说明 |
| SC-REQ-FLOW-15 驳回清理残留锁 | 同上 /（原 test_SC_REQ_FLOW_15_驳回清理残留锁） | 驳回完成路径取消，残留锁清理分支随边移除，**删除用例**；替代验证同上 | 已删除；文件头留承接说明 |
| SC-REQ-FLOW-08 待测试确认完成及撤销 | 同上 / test_SC_REQ_FLOW_08_待测试确认完成且不再提供撤销 | 撤销 = 驳回完成，随边取消；**改写撤销段断言**为「确认完成后 toast 不再提供撤销入口、条目保持已完成」（先等成功反馈渲染稳定再断言，防否定断言假通过）；确认完成流转段保留 | 实现前为红灯（当前 toast 仍有撤销按钮，count 1≠0），随本单实现转绿 |
| SC-24 确认完成后被驳回，从 dev 最新提交重新创建工作区 | bin/agent/worktree-lifecycle-…-005.test.mjs / testRejectedAfterDoneRebuildsFromDev | 驳回完成入口取消；**构造路径改经人工退回已计划**（in-progress → planned），「重新认领从 dev 最新提交重建工作区」的验证目标不变；方法名保留（REQ-20261125-005 / REQ-20261127-002 的引用块继续可解析） | 修订后全文件 69/69 通过（绿） |
| SC-06 已合回但清理待处理的遗留记录随条目删除一并清掉 | bin/agent/delete-worktree-…-005.test.mjs / testCleanupPendingLeftoverRemovedWithItem | 退回链原经「确认完成 → 驳回完成」，随边取消；**改从上报后的开发中直接退回**：planned → accepted → submitted，删除验证目标不变 | 修订后全文件 8/8 通过（绿） |

其余既有用例核查：全仓搜索「驳回完成」与 done → in-progress 依赖，除上表 5 处外无其他用例断言或依赖该行为（`requirements-batch`、`rail-actions-paths` 等命中的「驳回」均为「驳回接受 / 驳回待接受」，不受本单影响）。

**重新分析轮修订（SC-4-01 观察面，REQ-20261125-005 交回分析）**：开发轮实现后 SC-4-01 对两个新条目「描述」的断言仍失败——这些断言读的是 `runtime/status/*.json` 状态记录的 `description` 字段，但生产状态记录本来就不含该字段（`atb new` 落盘与列表 API 均无，只有测试种子形状带它），任何实现都无法满足，属分析轮观察面选错、非实现缺陷。修订依据与动作：按取消合入（REQ-20261210-002）merge-state 用例的既有模式，把新条目描述内容的断言改为读新条目目录 `agent-team-board/data/requirements/<新单编号>/README.md` 的「描述」节（标题与状态断言仍读状态文件真实存在的字段）；回退原因、回退说明、复制原条目描述等验证点逐项保留、验证强度不减。修订后 `node --test scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs` 全文件 7/7 通过。

**未覆盖范围（如实说明）**：SC-4 的「失败时不产生半成品现场」需要向创建接口注入故障，接口路径属实现自由，待实现确定后在开发阶段补故障注入用例；「回退需求单后续实际回退提交」的执行行为属取消合入（REQ-20261210-002）范围，不在本单登记。

## 具体用例

### SC-1 已完成条目移除「驳回完成」入口

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-1 已完成条目移除「驳回完成」入口**：已完成条目的详情操作区不再渲染「↩ 驳回完成」按钮；状态机移除 done → in-progress 人工回退边（`scripts/lib/core.mjs` 的 `f_TRANSITIONS` 与 `i_setStatus` 的驳回清理分支、非法流转提示文案同步修订），网页状态接口白名单（`scripts/server.mjs` 的 `f_boardTransitionAllowed`）与「确认完成」toast 的快捷撤销（撤销 = 驳回完成，`scripts/web/actions/items.mjs` 撤销映射）随边移除一并停用。

#### 正常流程

##### SC-1 已完成条目详情不显示驳回完成按钮

对应规格：SC-1（详情操作区不再渲染「↩ 驳回完成」）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testDoneItemHasNoRejectCompletion"
}
```

### SC-2 已完成条目提供「取消发布」按钮

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-2 已完成条目提供「取消发布」按钮**：已完成条目详情操作区渲染「取消发布」按钮（警示色样式，位于原「驳回完成」位置）；这是已完成条目唯一的状态操作入口，不再有任何退回开发中的路径。

#### 正常流程

##### SC-2 已完成条目详情显示取消发布按钮

对应规格：SC-2（操作区渲染「取消发布」按钮，位置同原驳回完成）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testDoneItemShowsCancelPublish"
}
```

### SC-3 取消发布弹窗与原因选择

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-3 取消发布弹窗与原因选择**：点击「取消发布」打开确认弹窗：标题含条目编号；说明文字写清将创建哪两条新条目、原条目保持已完成；提供三个原因单选项——需求不合理 / 实现不合理 / 质量不过关（默认都不选，要求用户明确选择，口径同取消合入「点击时提供原因选项让用户选择」）；底部有「确认取消发布」与「取消」两个按钮。

#### 正常流程

##### SC-3 点击取消发布弹窗显示三个原因选项

对应规格：SC-3（弹窗含说明、需求不合理 / 实现不合理 / 质量不过关三个原因选项、确认与取消按钮）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testCancelPublishDialogShowsReasons"
}
```

### SC-4 提交后创建回退需求与复制需求

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-4 提交后创建回退需求与复制需求**：选择原因并确认后，系统创建两条待接受（submitted）新条目：①**回退需求**——标题表明回退原条目（含原条目编号），描述写明回退对象（原条目编号）、回退范围（该条目的全部提交）与所选回退原因；②**复制需求**——复制原条目的标题与描述，描述写清所选回退原因。两条新条目走正常流程承接回退与重做（回退执行前的代码评估、回退不能在 AI 分析或开发实施中进行等约束沿用取消合入的已确认决定④，REQ-20261210-002）；**原条目保持已完成不变**【推导，依据：取消合入同样不改原条目状态】。成功后弹窗关闭、toast 反馈成功并含两条新条目编号【推导】；失败时 toast 展示服务端错误原文，不产生半成品现场（要么两条都建成、要么都不建）【推导】。

#### 正常流程

##### SC-4 确认取消发布创建回退与复制需求

对应规格：SC-4（选原因确认后新建两条待接受条目——回退需求含原编号 / 回退范围 / 所选原因，复制需求复制原标题描述并写明原因；原条目保持已完成；toast 反馈）。

观察面说明（重新分析轮修订）：新条目「描述」内容的断言读新条目目录 `agent-team-board/data/requirements/<新单编号>/README.md` 的「描述」节——生产状态记录不含 `description` 字段，原观察面（状态文件 description 字段）任何实现都无法满足；标题与状态断言仍读状态文件真实字段。修订依据见上方「重新分析轮修订」。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testCancelPublishCreatesRevertAndCopyItems"
}
```

### SC-5 界面文案中英文同步

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-5 界面文案中英文同步**：取消发布按钮、弹窗（标题、说明、原因选项、按钮）、成功与失败反馈均在 `scripts/web/i18n.js` 登记英文词条（中文原文为键、静态精确 EN），中英文同步维护（BUG-20260912-001 口径）。建议词条【推导，定稿前可调】：按钮「Cancel publish」、弹窗标题「Cancel publish · <编号>」、确认按钮「Confirm cancel publish」、原因选项「Unreasonable requirement / Unreasonable implementation / Quality below bar」。

#### 正常流程

##### SC-5 英文界面下取消发布文案同步

对应规格：SC-5（按钮、弹窗标题、确认按钮、原因选项的英文词条同步；词条按 README SC-5 建议词条断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testEnglishLocaleTranslatesCancelPublish"
}
```

### SC-6 网页状态接口拒绝驳回完成

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-6 网页状态接口拒绝驳回完成**：POST `/api/item/<编号>/status` 对已完成条目提交 `to=in-progress` 返回非 200，错误说明已完成条目不允许驳回完成、如需回退请使用「取消发布」【推导，文案可调】；条目保持已完成，标题、描述、历史与认领残留均原样。

#### 异常流程

##### SC-6 网页状态接口拒绝已完成条目驳回

对应规格：SC-6（POST /api/item/<编号>/status 对已完成条目提交 to=in-progress 非 200 并说明原因，条目保持已完成、历史不变）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testStatusApiRejectsDoneRejection"
}
```

### SC-7 终端拒绝驳回完成

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-7 终端拒绝驳回完成**：`atb status <编号> in-progress` 对已完成条目执行失败（退出码非 0），错误说明同 SC-6；条目保持已完成。状态边移除后对所有调用方一致（人工终端、Agent 会话同样被状态机拒绝），无需新增钩子规则。

#### 异常流程

##### SC-7 atb status 拒绝已完成条目驳回完成

对应规格：SC-7（`atb status <编号> in-progress` 对已完成条目非零退出并说明原因，状态保持 done、历史无驳回记录；装配为 litenvi 内存世界的虚拟 CLI，状态推进链全程经 atb 命令）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/status-done-reject-req-20261210-012.test.mjs",
  "method": "testCliStatusRejectsDoneToInProgress"
}
```

### SC-8 未选原因不能提交、取消无副作用

规格原文（与 README「## 规格」清单逐字一致）：
- **SC-8 未选原因不能提交、取消无副作用**：弹窗未选择原因时「确认取消发布」不可用；点「取消」、关闭图标或 Esc 关闭弹窗直接返回详情，不发出任何创建请求、不产生新条目，原条目保持已完成。提交进行中确认按钮禁用防重复【推导，沿用现有 pending 禁用机制】。

#### 异常流程

##### SC-8 未选原因不能提交且取消无副作用

对应规格：SC-8（未选原因时确认禁用；点取消关闭弹窗，不产生新条目，原条目保持已完成）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs",
  "method": "testCancelPublishWithoutReasonBlockedAndCancelSafe"
}
```
