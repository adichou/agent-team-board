# 测试用例 — BUG-20261203-006

## 用例统计

共 10 个 CLI 用例：EXPECT-01 七个（SC-01、SC-03 至 SC-08）、EXPECT-02 三个（SC-02、SC-09、SC-10）。其中 SC-03 至 SC-10 是 AI 测试（QA）补充的路径分支用例（2026-12-06），只增不改：原有 SC-01、SC-02 与登记引用块逐字保留。
补充用例的注入点统一选在「合回整理提交的业务组提交」（主题 feat:/fix: 的 commit）：上报阶段的现场保存（chore 主题）与规格映射核对（doc 主题）都早于上报快照，在那两个时点留下的文件会被收编进提交计划，验证不到本单的兜底闸。涉及文件均为 `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`，全部是真实行为用例（真实 atb CLI 经模拟 Git 与内存卷黑盒驱动），无占位用例。未覆盖范围：实例中「软重置后 git status 未带上实现文件」的原始触发条件仍未定位，用例只能按「漏提已发生」的状态验证处置，无法在真实环境稳定复现原始漏提瞬间；该事实如实保留，不以用例代替归因。

### 用例影响与修订说明

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 「BUG-20261203-006 整理后仍有未提交业务文件时停止合回」 | 同文件 `testStopsMergeWithUncommittedBusinessFile` | EXPECT-01 按人工决策 q1 收窄：遗留判定排除根目录发布文档与退回文件两类 | 注入点不变（整理提交的业务组提交时留下业务文件，上轮已修订）；业务文件不属于排除类别，预期结论不变 | 保留（引用块沿用领取时原文；夹具修订历史见下一段），不重跑红灯核验 | `node --test --test-name-pattern "^(?:BUG-20261203-006 整理后仍有未提交业务文件时停止合回)$" scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` |
| 「BUG-20261203-006 整理后遗留根发布文档与退回文件不拦截合回」（新增） | 同文件 `testGateSparesReleaseDocsAndReturnedFiles` | 新增 EXPECT-02：排除类别不拦截合回，差异按归还规则带回看板目录 | 输入：工作区写实现 + 改根 README.md + 改另一个条目目录的 design.md；预期：上报成功、dev 快进、两类路径不进提交、差异带回看板目录保持未提交、工作区清理 | 新增（红灯：当前停放工作区的实现是宽口径闸门，会把这两类误判为遗留并停下，用例在「dev 应快进」断言处 ERR_ASSERTION 失败） | `node --test --test-name-pattern "^(?:BUG-20261203-006 整理后遗留根发布文档与退回文件不拦截合回)$" scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` |
| SC-08「根目录发布文档的差异带回看板目录，保持未提交」（REQ-20261125-005） | 同文件 `testRootReleaseDocsReturnUncommitted` | EXPECT-02 的回归约束（人工决策 q1 指定），行为规格本身不变 | 无 | 保留原用例，不在本条目重复登记（归属 REQ-20261125-005 的用例，作为护栏随该单与全量运行核验） | `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`（全文件） |

修订历史（第 1 次交回分析，上轮）：原夹具在模拟 Git 的「首笔 commit」注入遗留业务文件，但实测首笔 commit 是上报阶段的「同步前现场保存」（scripts/lib/core.mjs，REQ-20261128-001 SPEC-02）——那时留下的文件在合回前会被现场收编兜底进提交计划，不会出现「整理提交漏掉业务组」的本单缺陷，夹具注入点与预期互相矛盾。已修订为在「合回整理提交的业务组提交」（软重置后按 doc/test/业务重提阶段，主题 feat:/fix: 的 commit --only）时注入，这样遗留文件才不在提交计划里，命中本单缺陷场景。

红灯口径：本轮新增的 EXPECT-02 用例在当前停放工作区的实现（宽口径闸门）下运行必红——闸门把按归还规则带回看板目录的根发布文档与退回文件也判为遗留，合回被停下；注意合回失败不改变上报退出码（上报成功、合回失败走挂起确认，既有闸门用例同样只以 dev 位置与工作区状态为判据），所以用例在「dev 应快进（遗留仅为归还路径时不得停下合回）」断言处 ERR_ASSERTION 失败（已实测：期望与实际同为合回前的 dev 提交，notStrictEqual 失败）；开发按决策把闸门收窄为排除这两类路径后转绿。EXPECT-01 用例的引用块与领取时记录逐字一致，按领取时口径不再重跑红灯（其红灯口径留档：在未修复实现下运行，遗留文件被兜底带进 dev、dev 快进，用例在「有遗留业务文件时不得快进 dev」断言处 ERR_ASSERTION 失败，红灯核对已实测留痕于上一轮运行记录）。

## 具体用例

### EXPECT-01 合回整理提交完成后，工作区仍有未提交改动且其中存在根目录发布文档与退回文件之外的路径时，系统在快进目标分支前停止合回，按合回失败处理：列出遗留路径、保留工作区与已完成的分组提交，等待人工核对后重试。

验证整理提交漏掉应合回改动时的兜底处置，是本单原始缺陷的稳定回归口径（原始触发条件未定位，按「漏提已发生」验证处置）。

#### 异常流程

##### SC-01 整理提交的业务组提交时留下未纳入提交计划的业务文件，上报后停止合回

前置：条目已认领，工作区写有本单实现。操作：经 CLI 上报，模拟 Git 在业务组提交（主题 feat:/fix: 的 commit --only）落地时把一个业务文件写进工作区但不进提交计划。预期：dev 提交位置保持原值（不快进）、上报输出点名遗留路径、工作区保留该文件内容、工作区记录转为合回失败。独立观测：dev HEAD、命令输出、工作区文件内容、工作区记录状态，不互相借用返回值印证。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testStopsMergeWithUncommittedBusinessFile"}
```

##### SC-03 遗留与归还路径并存：只点名遗留并停下合回

前置：认领后写实现，并改根 README.md。操作：经 CLI 上报，模拟 Git 在业务组提交时留下一个计划外的业务文件。预期：停下合回（dev 不快进、记合回失败）；上报输出点名业务遗留路径，根发布文档不算遗留、不出现在遗留清单里，其改动原样留在工作区；看板目录的根文档不被改写。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateNamesOnlyLeftoverBesideSparePaths"}
```

##### SC-04 闸门停下后人工重试：完成合回且不重复提交

前置：批量领取并认领，写实现并改根 README.md。操作：上报后交回执，模拟 Git 在业务组提交时留下计划外的业务文件，闸门停下；人工核对后用原运行 `atb run autocommit` 重试。预期：首次回执记合回失败、dev 不动、回执原因点名遗留路径、遗留文件保留在工作区；重试后 dev 快进、实现与遗留文件各恰好进一笔提交、根发布文档不进任何提交并带回看板目录、工作区删除、记录清空、条目退出待人工确认。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testRetryAfterGateStopsCompletesMerge"}
```

##### SC-05 遗留是已入库文件的删除：停止合回

前置：基线含 `src/legacy.js`。操作：认领后写实现并上报，模拟 Git 在业务组提交时删掉该已入库文件（遗留是「删除」而不是新文件）。预期：停下合回——dev 不快进、点名被删路径、dev 上该文件仍在、工作区的删除现场原样保留、记合回失败。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateStopsOnLeftoverDeletion"}
```

##### SC-06 遗留路径超过五个：点名前五个并保留完整清单

操作：认领后写实现并上报，模拟 Git 在业务组提交时留下 7 个计划外的业务文件。预期：停下合回；上报输出点名前 5 个路径并带「等」字提示还有更多；工作区记录里的完整原因（errorFull）列出全部 7 个路径，供人工逐个核对。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateListsFiveWithFullDetail"}
```

##### SC-07 上报快照之后才改的根发布文档：不算归还路径，照样拦下

前置：基线含根 README.md。操作：认领后写实现并上报，模拟 Git 在业务组提交时才改写根 README.md（不在上报快照里）。预期：仍按遗留处理、停下合回——排除集合只认上报快照里的路径，快照之后才出现的改动不得借「看起来像根发布文档」放行；dev 不快进、点名 README.md、看板目录的根文档不被未核验的改动覆盖、记合回失败。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateStopsOnLateRootDocChange"}
```

##### SC-08 整理后读取工作区改动失败：按合回失败处理

操作：认领后写实现并上报；模拟 Git 在业务组提交落地后，工作区里的 `git status` 一律失败。预期：无法核对是否还有遗留时不得继续快进——dev 不快进、工作区与实现保留、记合回失败、上报输出反馈合回失败。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateFailsWhenStatusUnreadable"}
```

### EXPECT-02 合回整理提交完成后，工作区遗留的未提交改动仅为根目录发布文档或退回文件时，合回照常完成：目标分支快进，实现与文档、测试提交进 dev，这两类差异按既有归还规则带回看板目录并保持未提交，工作区清理完成。

验证排除版闸门不误拦归还规则内的两类路径（人工决策 q1 的排除口径；对应 REQ-20261125-005 SC-08 的回归约束）。

#### 正常流程

##### SC-02 工作区同时改根发布文档与别的条目文档并写实现，上报后合回照常完成

前置：条目已认领，基线含仓库根 README.md 与另一条目目录里的文档。操作：经 CLI 上报，工作区里写本单实现、改根 README.md、改另一个条目目录的 design.md（两类路径本就不在分组提交计划里）。预期：上报成功（退出码 0）、dev 快进且实现进 dev 提交、两类路径不进入任何提交、差异带回看板目录且内容与工作区一致并保持未提交、工作区目录删除且记录清空。独立观测：dev HEAD 与提交路径清单、看板目录文件内容与 git status、工作区记录。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateSparesReleaseDocsAndReturnedFiles"}
```

##### SC-09 只改根发布文档、没有实现：合回照常完成

前置：基线含根 README.md。操作：认领后只改根 README.md 并上报（业务与测试分组为空）。预期：闸门不因「只剩根发布文档」停下；工作区删除、记录清空；dev 上本单的提交只有收口自动写入的测试报告文档（路径全在条目目录内）；根文档差异带回看板目录并保持未提交。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateSparesWhenOnlyRootDocChanged"}
```

##### SC-10 只遗留别的条目目录里的新增文件：不拦截合回

前置：看板里另有一条 Bug。操作：认领需求后写实现，并在那条 Bug 的目录里新增一份文档，上报。预期：合回照常完成——dev 快进且实现进 dev、别的条目的新增文件不进任何提交、文件原样带回看板目录并保持未提交、工作区删除、记录清空。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","method":"testGateSparesUntrackedReturnedFile"}
```
