# 设计 — BUG-20261101-002 撤单重排后重新认领：首轮遗留改动对收口与确认补交双通道不可见

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：**REQ-20260927-003**（待测试的需求支持退回已计划 / 撤单重排）
- 归因说明：REQ-20260927-003 引入 in-progress → planned 的撤单流转，使「同条目撤单后重新认领、且工作区残留该单上一轮未收口改动」成为合法场景；其实现只清理 owner / 认领锁 / 实施占用，未配套跨认领周期的快照或归因延续。既有归因体系按「预留快照 → 现在」差集工作（快照基线 REQ-20260911-009；dirtyTouched/pendingManual 口径 BUG-20260913-006；确认候选范围 BUG-20260915-003 / 确认补交 REQ-20260914-001），在该新场景下把同单首轮遗留当作「预留前已脏且本单未动」的无关改动排除，双通道同时失明。上述编号均经 `atb list` 核验存在。

## 根因分析

归因的唯一基准是「本次预留时拍摄的 treeSnapshot」，没有任何跨 run / 跨认领周期的记忆：

1. **重认领必拍新快照**：
   - batch 通道：nextItem（`scripts/lib/batch.mjs`）每次预留新建 runId 并 `run.treeSnapshot = workingTreeSnapshot(...)`——上一轮（含终态 failed / reported / interrupted）的快照与新 run 无任何关联；
   - manual 通道：captureManualTreeSnapshot（`scripts/lib/git-flow.mjs`）仅在「同条目 manual run 仍 phase=reserved」时保留最早快照（BUG-20260915-007 幂等），上轮为 batch run、或 manual run 已终态、或撤单后重新认领等场景一律新建快照。
   撤单流转（`scripts/lib/core.mjs` in-progress → planned）不清理 run 记录、不动工作区——首轮遗留改动原样留存，随后被新快照吸收为「预留前已脏」基线。
2. **收口通道只认差集**：autoCommitForRun 非看板路径仅认 `changed`（状态码变化 / 未跟踪内容哈希变化）；预留前已脏且运行期未动的路径同码同哈希，既不进 `changed` 也不进 `dirtyTouched`（diffWorkingTree 注释口径「不卷入无关改动」），于是：不进 test/业务组、不进 pendingManual → 无暂扣、无「待人工确认」记录，结果 `status: 'committed'`（仅 doc 组）——静默误报。
3. **确认补交同口径**：confirmScopeForRun 的 attributed/uncertain 也只从 `changed`（且预留前未脏）/ `dirtyTouched` 进入；遗留路径两者皆非，连 uncertain（归属待确认）都不是，确认面板零候选，supplementCommitForRun 自然无可补交。
4. **实测印证**（REQ-20261031-002）：首轮 run-20261101-469（10-31 23:25 预留/认领）未 report 即于 11-01 05:36 撤单；重认领 run-20261101-474（11-01 10:31 预留）新快照已含全部遗留（`scripts/tests/` 一级删除 74 个 .test.mjs、未跟踪新增 6 个仓库内文件等）；10:43 report 收口仅 doc 组 ad5ed1c、状态 committed、pendingManual 空；confirms.json 无该单记录；实现正文最终由人工终端提交 8155474（11-01 19:21 +0800）。
5. **设计盲点**：BUG-20260913-006 已处理「预留前已脏且**本单动过**」（dirtyTouched → pendingManual 待人工），本 Bug 是其补集——「预留前已脏且本单未再动，**但脏的来源正是同条目上一轮 run**」。系统没有任何地方把「工作区脏路径」与「同条目历史 run 周期」关联起来。

## 方案

方向候选（最终选型在开发阶段定案，须同步评估对既有口径的回归面）：

- 方向 A（基线延续）：撤单重排后重新认领/预留时，归因基线继承或合并同条目历史 run 的预留快照（取最早基线或对遗留路径按历史 run 归因），使首轮遗留重新落入 `changed` 可自动提交。优点：复用现有差集归因，人工零操作；风险：历史 run 终态语义（failed 判「无改动」）、跨多轮撤单的基线合并复杂度、把真无关改动误卷入需严控（仅限能关联到同条目 run 周期内的改动）。
- 方向 B（候选兜底）：收口与确认候选扫描时，把「同条目历史 run 周期内出现过的未入库脏路径」纳入 confirmScopeForRun 的 uncertain（归属待确认），由人工在面板计入/排除后经确认补交入库。优点：不自动提交、授权口径与 REQ-20260914-001 一致；风险：需要可靠判定「路径 × 历史快照」的关联来源（可比对历史 run 快照 entries/trackedHashes）。
- 方向 C（A+B 组合）：能确定性归因的自动提交、无法安全区分的进面板。
- 前置事实待开发核实：历史 run 快照的留存范围（runs 目录全量保留，撤单不清理，已实测）、manual 与 batch 两条入口的统一关联键（itemId + 时间窗）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。（本 Bug 预计为纯逻辑修复，不新增依赖；若实施中发现合适库再回补本节。）

## 风险与边界

- 不得把与本单无历史关联的预留前脏改动卷入收口或候选（BUG-20260913-006 修复口径回归红线）；
- 根第一层文档（REQ-20260923-002）与其他条目目录的排除口径不变；
- 幂等与重试：已入库路径不重复提交（autoCommitForRun 幂等跳过、确认补交不重复）；部分失败续传口径（prevFailed）不回退；
- 撤单场景下 run 记录不清理是既有事实（本方案依赖其做历史关联，不得改为清理式实现而不提供等价归因记忆）；
- 手工通道既有的「reserved 周期保留最早快照」幂等行为不得回退（BUG-20260915-007）；
- 界面改动（若走候选面板方案）须中英文同步（scripts/web/i18n.js，BUG-20260912-001）。

## 方案定稿（开发阶段，BUG-20261101-002 实施记录）

选定 **方向 B（候选兜底）**，实现落在 `scripts/lib/git-flow.mjs` 单文件（batch / manual 两条入口在收口层统一覆盖，不改 core.mjs / batch.mjs）：

1. **遗留基线账本**（`runtime/dispatch/lineage/<ID>.json`，应用数据不进 git）：manual 通道覆写上一周期记录前（`captureManualTreeSnapshot`），未收口周期（非 reported）的预留快照归档入账本；上一周期已收口（reported）则清账——构成「周期边界」。manual 记录每周期覆写、历史不留 runs 目录，归档即其跨周期记忆。
2. **未收口链基线**（`unclosedChainBaseline`）：同条目全部可比快照（`runtime/dispatch/runs/*/run.json` 的 batch / codex / manual 记录 + lineage 账本归档）按创建时间新→旧回溯，越过最近一次 `reported` 即止，取链上最早快照。batch 重派的历史 run 记录撤单不清理（既有事实），天然承载该链。
3. **遗留识别与双通道呈现**：收口（`autoCommitForRun`）与确认候选（`confirmScopeForRun`）扫描时，取「当前仍脏 ∧ 本轮差集不可见（不在 changed / dirtyTouched）∧ 未收口链基线中干净」的路径为撤单重排遗留——`autoCommitForRun` 将其列入 `pendingManual`（不自动提交、暂扣本轮 test/业务、经 `commitIncompleteReason` 挂起队列），`confirmScopeForRun` 将其列入 `uncertain`（why 注明「同条目历史运行周期遗留（撤单重排未收口）」），人工经「确认补交」`fix: 人工确认补交 <单号>` 整文件入库。
4. **幂等修正**：git 历史已含单号但遗留仍脏时，`autoCommitForRun` 不再按「幂等跳过」判完整（hasWork 计入遗留），防止「历史含单号」误判闭环；入库 / 补交后路径退出脏集合，天然不重复提交。
5. **性能**：runs 账本扫描以「runs 目录 mtime + 遗留账本 mtime」为键做进程内索引缓存（`lineageChainEntries`），Status Board 每 2 秒的确认面板轮询（confirmScopeForRun）不再逐次全读 runs/*.json。

**关联口径边界（与「风险与边界」对应）**：真·预存脏（未收口链基线快照中已脏）不进 pendingManual / 不进候选；根第一层文档与他条目目录由收口 / 候选既有分支先行排除；BUG-20260915-007 的 reserved 周期保留最早快照幂等不回退（早于归档分支）。撤单间隔窗口内产生的无关新脏会被链基线一并识别为「归属待确认」候选（仅入面板供人工排除，绝不自动提交）——这是以「快照比对」为关联手段的固有分辨极限，方向 B 以人工确认兜底。

**测试**：`scripts/tests/lineage-bug-20261101-002.test.mjs`（SC-LIN-01~06 / F-AC-01~09 / F-CS-01~02 / U-01~02 / EV-01，映射见 test-cases.md）；EV 按 REQ-20261021-011 子进程插桩自证变更函数（captureManualTreeSnapshot / archiveManualCycleSnapshot / lineageChainEntries / unclosedChainBaseline / pendingLineagePaths / autoCommitForRun / confirmScopeForRun）分支覆盖 100%。开源选型：纯逻辑修复、无新增依赖（不创建 licenses.md）。
