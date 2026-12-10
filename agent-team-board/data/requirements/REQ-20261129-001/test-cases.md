# REQ-20261129-001 验收用例

共 9 例验收用例（黑盒，按规格列在下面第一张表）。另在开发阶段落地为 18 个可执行用例，文件与方法登记在文末「实现用例登记」，与 9 例验收用例的对应关系也写在那里。

| 用例 | 规格 | 操作与预期 |
| --- | --- | --- |
| SC-01 | SPEC-01 | 分析批次中挂起 A。队列检查仍提示可领取，下一次领取拿到 B，A 的确认问题保留。 |
| SC-02 | SPEC-01 | B 在途时确认 A。B 可继续执行，有可用名额后优先派发 A，重复确认只恢复一次。 |
| SC-03 | SPEC-02 | 开发批次中让 A 的收口进入提交确认。领取后续独立条目 B，A 的工作区和核验记录仍可供确认。 |
| SC-04 | SPEC-02 | 让 B 显式依赖 A，C 独立。A 等待提交确认期间可领取 C，B 等到依赖条件满足才可领取。 |
| SC-05 | SPEC-02 | 提交核验失败后再重试。失败时 A 保持待确认且独立条目可继续，成功后 A 按原流程完成收口。 |
| SC-06 | SPEC-03 | 同批挂起 A 和 B，再完成 C。确认区显示两项待确认，批次保持可恢复。逐项处理后结束。 |
| SC-07 | SPEC-04 | 在两种批次中分别人工暂停后续，再处理某条确认。新领取仍暂停，人工恢复后才派发。 |
| SC-08 | SPEC-03 | 在任务页依次查看可继续派发、仅剩待确认、全部处理完的状态。确认数量及提示随状态更新。 |
| SC-09 | SPEC-04 | 读取旧批次，分别覆盖仅因确认挂起和可识别的人工暂停。前者允许派发独立条目，后者等待人工恢复。 |

## 既有用例影响

重点核对批量生命周期、收口自动提交和分析挂起检查用例。涉及「一条待确认即停止整批」的断言按 SPEC-01 和 SPEC-02 更新。人工暂停、确认留痕、提交核验失败和依赖检查的断言继续覆盖。

## 实现用例登记（开发阶段补登记，2026-11-29）

下面 18 个用例是上面 9 例验收用例的可执行落地，全部走真实的 `atb` 命令、任务页按钮和生产接口，
只读账本文件做核对，不替换业务函数。与验收用例不是一一对应：一个验收用例可能拆成几个用例，
有的用例补了验收用例没写到的细节。

| 验收用例 | 由哪些实现用例覆盖 | 说明 |
| --- | --- | --- |
| SC-01 | SC-01、SC-02（分析文件） | 挂起后领到 B；挂起条目让出并行槽位 |
| SC-02 | SC-04（分析文件） | 确认后带回答案优先续跑原条目。「重复确认只恢复一次」由既有的确认幂等用例覆盖（`confirm-multi-instance`「resolved 后重复确认幂等拒绝不复活等待」） |
| SC-03 | SC-D01、SC-D04、SC-D05 | 领取独立条目；待确认条目自己不能再认领；真实收尾挂起后队列不暂停 |
| SC-04 | SC-D02、SC-D09 | 依赖条目等待；独立条目照常领取 |
| SC-05 | 沿用 `batch-autocommit` SC-BATCH-37（确认后闭环）与确认多实例用例 | 本单未新增「核验失败后重试」的专门用例，补交与重试流程沿用既有用例 |
| SC-06 | SC-D10 | 两条待确认并存、逐项确认后恢复派发。开发侧覆盖；分析侧「两条同时挂起」只由 SC-02 让出一个槽位间接覆盖，未单独写用例 |
| SC-07 | SC-03、SC-07（分析文件） | 分析批次人工暂停优先。开发批次的人工暂停沿用既有行为，本单未新增用例 |
| SC-08 | SC-06、SC-08、SC-D03、SC-D08、SC-D10 | 两处面板横幅的数量与提示；中英文同步；确认后数量随之更新（SC-D10） |
| SC-09 | SC-D07 | 升级前旧版挂起的暂停标志随确认解除 |

### 可执行用例清单

- SC-01 挂起当前条目后继续领取下一条

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testHoldThenClaimNext"}
```

- SC-02 挂起条目让出并行槽位

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testHeldItemFreesSlot"}
```

- SC-03 人工暂停优先于挂起续领

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testManualPauseStillWins"}
```

- SC-04 确认后续跑原条目并带回答案

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testConfirmedItemResumesWithAnswers"}
```

- SC-05 仅剩挂起项时如实提示待确认

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testOnlyHeldItemsRemain"}
```

- SC-06 完善任务页按「单条挂起、其余继续」展示

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testTaskPageShowsItemLevelHold"}
```

- SC-07 人工暂停期间确认挂起条目不解除人工暂停

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testManualPauseSurvivesAnalysisConfirm"}
```

- SC-08 完善任务页待确认横幅中英文同步

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs","method":"testTaskPageBannerEnglish"}
```

- SC-D01 待确认提交不阻塞后续派发

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testCommitConfirmDoesNotBlockQueue"}
```

- SC-D02 依赖待确认提交条目的后续条目继续等待

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testDependentItemKeepsWaiting"}
```

- SC-D03 开发面板显示待确认提交数量而非队列暂停

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testDevelopPanelShowsPendingCommitCount"}
```

- SC-D04 待确认提交期间可认领其他条目，本条目不能再次认领

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testOtherItemClaimableDuringCommitConfirm"}
```

- SC-D05 收尾提交不完整挂起后批次不暂停且可领取下一条

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testRealSuspendKeepsQueueDispatchable"}
```

- SC-D06 只剩待确认提交时核对与领取同报待确认

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testOnlyCommitConfirmRemains"}
```

- SC-D07 旧版挂起的暂停标志与占用随确认解除

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testLegacyConfirmHoldResumesAfterConfirm"}
```

- SC-D08 开发面板待确认提交横幅中英文同步

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testDevelopPanelBannerEnglish"}
```

- SC-D09 待确认提交期间独立条目可领而依赖条目继续等待

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testIndependentItemDispatchedWhileDependentWaits"}
```

- SC-D10 两条待确认提交并存时逐项确认后队列可派发

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs","method":"testTwoCommitConfirmsResolvedOneByOne"}
```
