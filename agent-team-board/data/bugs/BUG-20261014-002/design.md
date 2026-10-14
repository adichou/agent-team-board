# 设计 — BUG-20261014-002 项目初始化被 git init 环境性失败整体阻断

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260911-009（初始化即落 Git 工作流：`core.initData` 首步 `ensureDevWorkflow`，非 git 仓库自动 `git init -q -b main`，失败如实整体抛错——`core.mjs` 注释明确「不做静默降级」）

核验与佐证：

- `atb list` 核验 REQ-20260911-009「需求模块使用 dev 分支进行开发，每条需求或 bug 开发完到待测试状态都自动 commit」真实存在（状态 done）；
- `scripts/lib/core.mjs` initData 注释即该需求口径原文；`scripts/lib/git-flow.mjs` `ensureDevWorkflow` 经 `gitOk(root, ['init','-q','-b',main], 'git init')` 抛 `AtbError('git init失败：…')`——与用户 toast 逐字吻合。

## 根因分析

`git init` 的失败是**环境性**的：git 可执行、目录存在，仅建 `.git` 被 OS/安全软件拒绝（Windows ACL、杀毒软件/勒索防护按进程拦截等）。此时看板本可正常工作——条目文档落 `data/`、运行数据落 `runtime/` 都是 node 文件写入，与 git 无关；git 只影响「随代码进 git」的收口自动化，而收口链路早已对非 git 项目有跳过口径（`autoCommitForRun` / `workingTreeSnapshot` / `captureManualTreeSnapshot` / `commitItemCreation` 均判 `isGitRepo` 跳过）。初始化是全系统唯一的 git 硬门槛，把环境性故障放大成了「完全不可用」。

## 方案（终版）

**降级不静默**：initData 捕获 git 工作流失败并回调上报，看板照常创建；就绪判定收敛到 project action 的导出纯函数；服务端路由零改动。

1. `core.mjs initData(cwd, { onGitWorkflowError = null } = {})`：try/catch 包裹 `ensureDevWorkflow`，失败调 `onGitWorkflowError(e)`（未传回调时不抛错、行为向后兼容，既有 209 处调用不动；fs 创建数据目录仍可抛——根目录整体不可写是真实失败，如实上报）。
2. `web/actions/project.mjs`：
   - `gitReadinessOf(gs)`（导出纯函数）：dev 仓库 → `{ gitReady: true, gitDetail: null }`；仓库非 dev → 「当前分支 X（应为 dev）；请在设置页启用」；非 git / 空载荷 → 「项目根不是 git 仓库；请检查目录写权限与杀毒/勒索防护拦截，或终端手动 git init 后于设置页启用」；
   - `gitWorkflowReview(components)`（导出薄壳）：复用既有只读 `/api/git/branch-state`，通道失败返回 `gitReady=null`（不阻断成功呈现）。
3. `web/actions/app.mjs runProjInit`：初始化成功关闭面板后复核就绪态，未就绪 toast `⚠ Git 工作流未就绪：<指引>`（i18n 动态键 `⚠ Git 工作流未就绪：◇`），看板照常切换可用。
4. `web/i18n.js`：静态键同步与动态键新增（BUG-20260912-001 双语铁律）。

**服务端 /api/init 与 handleApi 保持零改动**——遵循 REQ-20261007-001 的先例（「handleApi 未改」，新逻辑路由外置）：handleApi 是巨函数，任何体内改动都会把其全部分支拖入覆盖率铁律的 100% 门槛。就绪态经既有 branch-state 端点在前端复核，语义等价。

**边界（遗留，不在本单）**：CLI `atb init` 的降级提示。降级后 CLI 初始化不再失败，但 main() 内「Git 工作流已就绪：当前分支 dev」固定提示行在降级场景不准确——main 约 2100 行/上千分支，同理需先结构拆分再改（建议独立工程单）。误导面：仅「git 失败 + CLI 初始化」场景的一次性提示。

**与 REQ-20260911-009 口径的关系**：收窄而非推翻——git 可用时「初始化完成后当前分支应为 dev」验收不变；仅环境性失败降级，且原因与指引显式呈现（非静默）。设置页 `/api/git/init-dev`「非 git 明确拒绝」口径不变（恢复入口）。

**开源选型（REQ-20260909-015）**：无引入需求，全部自研小改，不新建 licenses.md。

## 风险与边界

- 降级后的项目：收口自动提交按既有「非 git / 非 dev」路径跳过或如实报错，不产生半提交；
- `gitWorkflowReview` 只读（branch-state 走 `--no-optional-locks`）；复核通道失败呈现为成功 toast（设置页仍如实展示非就绪态），不产生假失败；
- 测试以真实临时目录/仓库模拟（非法 `.git` 文件阻断 git init——与 Windows 权限拦截同构为 git 非零退出；chmod 只读目录验证 fs 真实失败不吞），不 mock git 输出；前端分支矩阵按 AGENTS 允许的 Mock 口径以 fetch 桩覆盖，真实装配路径由既有 project-manage 套件与源断言守护。

## 测试口径（TDD）

- `scripts/tests/init-git-resilience-bug-20261014-002.test.mjs`（本单，先红后绿）：G1-G3 真实 git 降级/不吞真实失败/正常回归；P1 纯规则三态；P2 复核与初始化分支矩阵（fetch 桩）；W1 接线源断言（含服务端零改动断言）；
- `scripts/tests/win-path-form-bug-20261014-001.test.mjs`（BUG-20261014-001，同轮交付）；
- `project-manage-20260910-005.test.mjs` 的 `startsWith('/')` 实现断言随行为更新为 `isLikelyAbsolutePath`。
