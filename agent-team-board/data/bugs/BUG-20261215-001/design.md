# 设计 — BUG-20261215-001 看板目录下 dev 全量测试 140 例失败：收口合回报「整理提交后工作区仍有未提交改动」，同一代码在条目工作区全过

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20261106-003。其收口提交 74a038cc（2026-12-10「build: 依赖升级到 1.1.0」，同单 REQ-20261208-006）把本仓依赖切到 npm registry 版 litenvi-node 1.1.0。1.1.0 的 lite-cmd-git 对两提交树差异命令 `git diff --name-only --no-renames <SHA> HEAD` 不做计算、静默返回空结果（退出码 0），是本 Bug 的触发缺陷。litenvi-node 1.2.0 补上了该实现（新增 f_treeChangedPaths，比较两棵提交树逐路径返回差异），REQ-20261214-014 将本仓升级到 1.2.0 后问题消失。两个单号均已经 atb list 核验真实存在。

## 根因分析

**结论**：ATB 收口代码没有缺陷，也没有变更。失败由看板目录 node_modules 里滞留安装的 litenvi-node 1.1.0 触发——它的虚拟 Git 实现少算了一条收口赖以盘点的命令，收口的兜底闸因此把「已在工作分支提交里的改动」误判为「提交计划外的遗留」并拦下合回。依赖升级到 1.2.0 并重新安装后，同一代码、同一目录全部通过。

### 出问题的调用链（步骤四：上下文调用链分析）

收口合回入口 scripts/lib/worktree.mjs 的 `f_mergeBack`（同步版，Agent 上报收口走这里）与 `f_mergeBackAsync`（异步孪生，看板服务后台确认与 cron 空闲补做走这里，两体逻辑一致）：

1. `f_porcelainPathsOf`：`git status --porcelain -uall` 取上报时未提交改动快照（两版行为一致、均正确）。
2. `i_saveWorktreeScene`：把未提交改动收编为现场保存提交。
3. `f_reportedChangeSet` = 未提交快照 ∪ `f_branchDiffPathsOf`；其中 `f_branchDiffPathsOf` 执行 `git diff --name-only --no-renames <targetTip> HEAD`，负责把「工作分支提交里的改动」并入提交计划。worktree.mjs 第 654 行注释明确依赖这条命令的语义。
4. `f_groupChangedPaths` 按路径分组（doc / test / 业务 / 根文档 / 他单退回）→ 软重置到 dev → 分组提交。
5. BUG-20261203-006 兜底闸：整理提交后再跑一次 `f_porcelainPathsOf`，排除根文档与他单退回后仍有剩余即判「整理提交后工作区仍有未提交改动」，停止合回。

**1.1.0 的缺陷落在第 3 步**：树差异返回空 → 分支提交里的改动（本单登记的 test-cases.md、example.test.mjs 等）不进提交计划 → 分组漏组 → 软重置后这些改动以未提交形态复活 → 第 5 步兜底闸如实拦下。用调试插桩实测：1.1.0 下收口的 changed 集合只含 test-report.md（未提交快照可见的那一个），分支提交里的两个文件全部丢失；1.2.0 下同样流程提交计划完整、收口成功。

**影响面（其他使用点排查）**：`f_branchDiffPathsOf` 的调用方为 `f_reportedChangeSet`（同步与异步孪生各一处）与 `f_changedPathsOf`（工作区清理文件盘点，worktree.mjs 第 900 行）；`git diff --name-only` 在 git-flow.mjs 另有 `['diff', 'HEAD', '--', rel]` 形态的使用（带路径的逐文件差异）。这些使用点全部随依赖升级到 1.2.0 一并修复，无需在本单改任何业务代码；本轮未发现需要单独登记的同源缺陷。

### 证据与复现命令

1. **版本矩阵**（同一代码、只换安装的 litenvi-node，报错与生产日志逐字一致）：

   | dev 代码版本 | 安装 litenvi-node | worktree-cleanup-release-bug-20261204-004（20 例） |
   | --- | --- | --- |
   | 0a367c38（失败当时看板目录 dev） | 1.1.0 | 19 失败 |
   | 0a367c38 | 1.2.0 | 全过 |
   | 5deb454d（1.2.0 升级合入后） | 1.1.0 | 19 失败 |
   | 5deb454d | 1.2.0 | 全过 |

   命令：`npm install litenvi-node@<版本> --save-exact && node --test scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`（在临时目录副本中执行）。

2. **机制探针**（内存 Git 世界，litenvi-node 1.1.0 与 1.2.0 对照）：

   ```js
   // 前置：lite-fs/lite-child_process 装配内存世界，t_installOs + t_installGit；
   // init -b dev 提交基线后 git branch feat dev + git worktree add <wt> feat，
   // 在工作区新增文件并提交，然后：
   const devSha = g(['rev-parse', 'dev']).stdout.trim();
   const diff = child.spawnSync('git', ['diff', '--name-only', '--no-renames', devSha, 'HEAD'], { cwd: wt, encoding: 'utf8' });
   console.log(diff.status, JSON.stringify(diff.stdout));
   ```

   实测输出：1.1.0 → `0 ""`（空，静默丢失）；1.2.0 → `0 "newdir/sub/d.txt\n"`（正确）。分支名写法（`dev HEAD`）两版在 1.2.0 也能解析，SHA 写法是 ATB 实际参数形态。

3. **时间线证据**：看板目录 dev 在 15:17（bff4eded）与 00:05（0a367c38）两个时点 scripts/ 零差异；00:09 失败时看板目录安装 1.1.0（node_modules 于 00:22 才由 REQ-20261214-014 收口重装为 1.2.0，`.package-lock.json` mtime 佐证）；15:17 通过说明当时安装的不是 1.1.0，其后的降级/换装过程无从查证（npm 日志仅保留到 00:12）——记为待确认，不影响根因。

4. **收尾验证**：2026-12-15 依赖升级合入后，看板目录直接运行同一测试文件 20/20 通过；本单工作区同文件 20/20 通过。

### 方案

**不修业务代码**。触发缺陷在 litenvi-node 1.1.0 内部，上游已在 1.2.0 修复；本仓的修复动作（升级依赖并安装）已由 REQ-20261214-014 完成并验证。本单定位与归因到此为止，全量失败条件已消失。

**开源选型（REQ-20260909-015）**：本单不引入新库。触发缺陷与修复均来自既有依赖 litenvi-node（MIT 白名单内），以 npm 依赖方式升级，无 vendor 内容，无需 licenses.md 变更。

**可选防御（未纳入本单，待人工决策，见 test-cases.md UC-01）**：「已安装依赖与 package.json 清单不一致」这类环境漂移今后仍可能让全量测试大面积误报（例如依赖升级合入后 npm install 未执行、或手工改动清单后未重装）。可考虑在 npm test 的预检或收口验证里加一条依赖一致性检查，不一致时给出明确的环境类报错。这是新增能力，需人工决定是否单独登记需求；本轮不擅自扩大范围。

## 风险与边界

- 本单结论依赖的对照实验都在临时目录副本中进行，未改动看板目录与任何业务源码；实验副本可随时删除，不影响仓库状态。
- 「15:17 时看板目录安装的具体版本、何时被换成 1.1.0」无从查证（npm 日志轮转 + package.json 未提交改动被 00:22 收口覆盖），已在 README 标记待确认；这不影响「1.1.0 是触发因素」的实证结论。
- 既有收口类用例（worktree-lifecycle、worktree-cleanup-release、report-closeout 等）即本单的回归防线，依赖版本正确时全绿；若未来 litenvi-node 再出现同类静默缺陷，表现会与本单相同，排查时应先核对两环境的安装依赖版本。
