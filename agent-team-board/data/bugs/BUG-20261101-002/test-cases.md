# 测试用例 — BUG-20261101-002 撤单重排后重新认领：首轮遗留改动对收口与确认补交双通道不可见

套件：`scripts/tests/lineage-bug-20261101-002.test.mjs`（node:test；覆盖率套件内自证按 REQ-20261021-011：子进程经 selfverify-hook 插桩 `scripts/lib/git-flow.mjs`，断言变更函数全部执行、分支 100%、执行源码与磁盘 SHA-256 一致）。

## 用例矩阵

| 编号 | 场景 | 断言要点 |
| ---- | ---- | ---- |
| SC-LIN-01 | batch 重派最小复现：上一轮 batch run（未 report 即撤单）遗留 源码修改 / 测试新增 / 测试删除，重新预留后 report 收口 | autoCommitForRun 结果 pendingManual 含三类遗留路径、heldGroups 暂扣本轮 test/业务、doc 组照常提交、status 携带 pendingManual 不再表现为「实现正文零提交的静默 committed」；commitIncompleteReason 判不完整（挂起队列口径） |
| SC-LIN-02 | manual 再认领（上一轮 manual run 已 failed 被覆写）：认领→改动→不 report 标记 failed→撤单→再认领 | 覆写前把上一周期快照归档进 `runtime/dispatch/lineage/<ID>.json`；report 收口 pendingManual 含遗留；同周期保留最早快照（BUG-20260915-007）不回退——reserved 期重复调用不覆写、不归档 |
| SC-LIN-03 | 确认候选与补交：SC-LIN-01 现场 confirmScopeForRun / supplementCommitForRun | 遗留路径入 uncertain（why 注明撤单重排遗留）、本单条目目录入 attributed、他条目入 excluded；include 计入后补交 `fix: 人工确认补交 <单号>` 入库，遗留路径退出脏集合；重复补交幂等（无可归因即 skipped） |
| SC-LIN-04 | 幂等与重试：遗留全部入库后重跑收口；git 历史已含单号但遗留仍脏 | 入库后：幂等跳过（无可归因改动）；遗留仍脏：不按幂等跳过，继续归因挂起（防止「历史含单号」误判完整） |
| SC-LIN-05 | 周期边界：链回溯止于最近一次 reported run；manual 覆写 reported 周期时清空遗留账本 | reported 之后的新周期基线取其后的未收口 run 快照；账本文件被清理，不再产生遗留候选 |
| SC-LIN-06 | 回归红线：与本单无历史 run 关联的预留前已脏且本轮未动路径 | 不进 pendingManual、不进 test/业务组、不进确认候选（BUG-20260913-006 口径不变）；根第一层文档仍走 ignoredDocs（REQ-20260923-002）；他条目目录仍 excluded |
| SC-LIN-07 | 新问题登记口径 | 新发现问题按 /bug 登记（本单实施中未发现新问题，无登记） |

## 分支矩阵（变更函数：captureManualTreeSnapshot / archiveManualCycleSnapshot / lineageChainIndex / unclosedChainBaseline / pendingLineagePaths / autoCommitForRun / confirmScopeForRun）

- captureManualTreeSnapshot：reserved 同周期保留（不归档）；无既有记录新建；有既有记录覆写归档；note 携带与否；非 git 项目快照为 null。
- archiveManualCycleSnapshot：reported 清账（账本存在 / 不存在两路）；无可比对快照跳过；追加并与既有 cycles 合并。
- lineageChainIndex：runs 目录缺失；缓存命中 / 失效重建；run 记录缺快照 / 缺 entries 跳过；账本 cycles 非数组 / 条目缺快照跳过。
- unclosedChainBaseline：无候选返回 null；最近 reported 即止（返回 null）；多轮未收口链取最早。
- pendingLineagePaths：无基线返回空集；nowSnap 缺失返回空集；正常路径过滤。
- autoCommitForRun：非 git 跳过；幂等块（prevFailed 跳过 / 历史含单号且无改动跳过 / 有差集继续 / 遗留仍脏继续）；旧快照（null / 无 entries）跳过；状态不可读跳过；无改动跳过；变更不归属跳过；板级路径（本单条目目录 / 共享文件 / 重命名 / 他条目 excluded）；dirtyTouched 与遗留挂起（pendingManual 有无 doc 组两种收口形态）；ignoredDocs（仅根文档 / 混合）；test/业务分组；提交消息不合规失败；归因阶段异常外层兜底。
- confirmScopeForRun：非 git / 无快照 / 状态不可读返回 null；根文档跳过；条目目录 attributed；板级共享 uncertain；旧前缀路径；重命名共享；changed 干净归因 / changed 预脏 uncertain / dirtyTouched uncertain / 遗留 uncertain。

## 红绿记录

- 红：SC-LIN-01/02/03/04/05 于修复前失败（遗留路径不出现在 pendingManual / uncertain —— 即缺陷现场）。
- 绿：实现 `scripts/lib/git-flow.mjs` 未收口链基线（BUG-20261101-002）后全部通过；EV 自证变更函数分支 100%。
