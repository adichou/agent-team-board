# 设计 — BUG-20261202-001 atb run autocommit 对手工开发运行（manual-单号，无批次号）重试收口提交时崩溃：path 参数为 null

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
- 引入来源：未定位（排查过程：…）
- （登记时暂空：尚未排查）

## 根因分析

（AI 分析，2026-12-02；供开发参考，最终归因由修复时确认。）

- 入口：`atb run autocommit <运行编号>` 调用 `scripts/lib/batch.mjs` 的 `i_retryAutoCommit(dataDir, runId)`。
- 崩溃点：该函数在确认运行阶段为 reported 之后，紧接着执行 `i_getBatch(dataDir, run.batchId)` 取批次账本，只为拿到批次的 `projectRoot`（主仓路径）。手工 `/dev` 开发的运行记录（`scripts/lib/git-flow.mjs` 的 `i_captureManualTreeSnapshot`）固定写 `batchId: null`，`i_getBatch` 拼路径时拿到 null，抛出 Node 的 `TypeError`，被命令层当成崩溃打印。
- 为什么批量运行没事：批量运行都有批次号；手工上报（`i_closeoutManualReport`）自己直接拿 `projectRoot`，不经过这个重试函数，所以只有「上报后再重试」这一条路会崩。
- 黑盒实测：`scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` 两例都红在 `✗ The "path" argument must be of type string. Received null`。

## 方案

（AI 分析建议，细节由开发决定。）

- 重试函数里不要用批次账本当项目根的来源：批次号为空（手工运行）时，项目根按 `atb report` 同一口径取（`i_projectRootOfBoard(dataDir)`）；批量运行保持现有行为。带工作区的运行继续走 `i_mergeBack` 重试合回，成功后关闭待人工确认记录。
- 与 REQ-20261201-012 的衔接：012 合入后批次账本整体移除，这个函数里的批次读取都要改成按看板取项目根；谁后合入谁负责对齐。
- 本单不引入开源库，不创建 licenses.md。

## 风险

- 修复只动「取项目根」这一步，不改合回、确认闭环与提交分组逻辑；REQ-20261125-005 的 SC-14（批量运行重试）必须保持绿。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 实施记录（2026-12-02 开发轮）

修复点只有一处：`scripts/lib/batch.mjs` 的 `i_retryAutoCommit`。原来一进来就 `i_getBatch(dataDir, run.batchId)`，手工运行（`manual-<单号>`）批次号为 null，批次路径拼接崩溃（`The "path" argument … null`）。现在改为与回执流程同款的容错取值：批次能取到就用 `batch.projectRoot`（批量运行行为不变，EXPECT-05）；取不到（手工运行，没有批次账本）回退用 `path.dirname(path.resolve(dataDir))`——看板数据目录的父目录即项目根，与批量运行的 projectRoot 同值。后续重试合回（`i_mergeBack`）与快照归因提交（`i_autoCommitForRun`）都改用这个安全值。EXPECT-01 的未上报守卫（phase !== 'reported' 报人话错误）在分支之前，保持原样。

TDD：`node --test scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` 先红（崩溃复现）后绿（2/2）；回归：`worktree-lifecycle-req-20261125-005.test.mjs` 48/48（含 SC-14 批量运行重试合回，EXPECT-05）、`refine-autocommit-bug-20261125-001.test.mjs` 12/12；`npx eslint` 两文件 0 错 0 警告。EXPECT-04 的不重复提交由 SC-BUG-02 覆盖；「没有工作区的手工运行」路径无稳定黑盒现场，未立用例（见 README「分析补充」第 2 条），其回归由 refine-autocommit 既有用例间接覆盖。
