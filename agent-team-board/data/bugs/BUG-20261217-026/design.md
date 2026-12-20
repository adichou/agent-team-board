# 设计 — BUG-20261217-026 看板验证子进程继承了 ATB_DIR 环境变量，带 ATB_DIR 上报时合回前验证误报关联用例失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

缺陷是两段各自合理的既有代码在「带 `ATB_DIR` 上报」场景组合后暴露的，归因如下（提交号经 `git log -S` / `git blame` 核实，条目号经看板数据目录核验真实存在）：

- **环境继承（`{ ...process.env }` + `delete env.NODE_TEST_CONTEXT`）**：REQ-20261127-002（提交 622e9c841，2026-11-27「feat: 完善 worktree 合回前后验证并在条目详情展示自测报告」）新建 scripts/lib/worktree-verification.mjs 时即引入——`i_closeoutCommand` 初版就原样继承进程环境、只清理 `NODE_TEST_CONTEXT`；异步版 `f_closeoutCommandAsync` 的同款写法经 BUG-20261202-007（提交 8d7857151）扩展而来。排查命令：`git log -S "NODE_TEST_CONTEXT" -- scripts/lib/worktree-verification.mjs`。
- **`ATB_DIR` 短路（`i_dataDirFrom` 首行 `if (process.env.ATB_DIR) return path.resolve(process.env.ATB_DIR)`）**：项目初建既有口径——最早见于初建大提交 6f2ead600（2026-09-12「feat: 支持需求管理模块」，当时位于 scripts/lib/core.mjs 第 110 行），该提交聚合了全部初始需求集，无法归因到单一需求；现行位置 scripts/lib/core-base.mjs 经 REQ-20261031-001（提交 5763c8053，2026-11-10 人工确认补交的重构）迁移落定。排查命令：`git log --reverse -S "if (process.env.ATB_DIR)"`、`git blame -L 91,92 scripts/lib/core-base.mjs`。

两段各自无缺陷：环境继承保证了验证子进程拿到 PATH 等必要变量；`ATB_DIR` 短路是自托管 / 多项目场景的板根覆盖口径。组合缺陷只在「上报命令本身带着 `ATB_DIR`」时出现——独立工作区收口恰好必须带它。

## 根因分析

把上下文调用链看全（步骤四）后，缺陷是两段行为叠加的结果：

1. **环境继承**：scripts/lib/worktree-verification.mjs 两处命令组装（`i_closeoutCommand` 第 182-183 行、`f_closeoutCommandAsync` 第 257-258 行）都是 `const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;`——除 `NODE_TEST_CONTEXT` 外的全部变量原样传给验证子进程。调用链向上：`i_runCloseoutChecks`（同步）由 `i_mergeBack` 调用（CLI `atb loop mergeback`、`atb report` 收口合回、`atb merge` 手工合回都走这里）；`i_runCloseoutChecksAsync`（异步）由 `i_mergeBackAsync` 调用（看板面板「确认并继续」、定时任务空闲补做）。`i_closeoutCommand` 还被两处依赖安装（`npm install`）复用。也就是说本单修复会同时覆盖合回前验证、合回后复验与依赖安装三类子进程。
2. **板根解析短路**：被测的 CLI / 服务代码在内存夹具世界执行时，板根解析入口 `i_dataDirFrom`（scripts/lib/core-base.mjs 第 91-103 行）首行 `if (process.env.ATB_DIR) return path.resolve(process.env.ATB_DIR)` 无条件短路——环境里有 `ATB_DIR` 就不再「向上查找 agent-team-board/data」。夹具世界的条目、运行账本都播种在内存卷的夹具板根下，而子进程继承到的 `ATB_DIR` 指向主仓真实看板目录，于是被测世界把板根解析到真实目录：夹具条目与运行账本不可见，登记关联用例断言失败（2026-12-17 REQ-20261212-004 收口实测 SC-CR-01、SC-07 两条）。

触发条件与影响范围：只有「执行 `atb report` / 合回的进程环境带着 `ATB_DIR`」时发生——现实里就是 AI 在独立工作区收口（必须带 `ATB_DIR` 找到板根）。经看板面板发起的合回重试不带该变量，不受影响；失败只发生在内存夹具世界内的用例断言，不产生对真实板根的业务写入（已核实主仓真实看板数据未被污染）。

同文件还有一处 `f_gitQuery`（只读 Git 查询）经 `child.spawnSync` 不传 `env`——子进程继承当前进程环境同样含 `ATB_DIR`，但 Git 查询不做板根解析，读的是显式 `cwd` 下的仓库，不受该变量影响，不在本单范围。

## 方案

在 scripts/lib/worktree-verification.mjs 的两处命令组装里，紧邻既有 `delete env.NODE_TEST_CONTEXT` 各加一行 `delete env.ATB_DIR`：

- 同步入口 `i_closeoutCommand`（spawnSync）；
- 异步入口 `f_closeoutCommandAsync`（spawn）。

两处是全部验证子进程（合回前验证、合回后复验、依赖安装）的唯一环境组装点，加这一行即可全覆盖，与既有 `NODE_TEST_CONTEXT` 清理同一形态。

**不改的部分与理由**：

- 不改被测业务行为：`ATB_DIR` 泄漏只影响验证子进程的环境组装，业务命令、参数、执行目录、记录格式全部不动。
- 不改 `i_dataDirFrom` 的短路：该短路是「自托管 / 多项目」场景的既有板根覆盖口径（测试共享装配 lite-board.mjs 的 f_bootServe 也基于同一语义刻意不设 `ATB_DIR`，见其行内注释）。改它会影响所有 CLI / serve 入口的板根解析，影响面大且与缺陷无关——缺陷在「验证子进程不该继承板根覆盖变量」，在组装处清理是最小改动。
- 不清理其他变量：只清有明确缺陷关联的 `ATB_DIR`，与既有 `NODE_TEST_CONTEXT` 口径并列；其余变量（PATH 等）照常继承。

**开源选型（REQ-20260909-015）**：本单为单行环境清理，无新增外部能力需求，不引入开源库（未使用开源库，不创建 licenses.md）。

## 风险与边界

- **主仓目录执行 `atb report`（通常不带 `ATB_DIR`）**：`i_dataDirFrom` 首行不命中，按「项目根向上查找 `agent-team-board/data`」命中主仓真实看板目录——板根解析与 `ATB_DIR` 无关。修复后验证子进程环境不含 `ATB_DIR` 键，被测 CLI / 样例用例在内存夹具世界里经内存卷与 `i_installedAtbEnv` 装配，板根按同一「向上查找」口径命中夹具板根，不依赖真实 `ATB_DIR`——清理后子进程仍能找到正确的夹具板根，夹具条目与运行账本可见，验证不再误报。
- **不带 `ATB_DIR` 的既有路径行为不变**：`delete env.ATB_DIR` 对不存在的键无副作用；验证命令、参数、执行目录、记录格式全部不变（EXPECT-03，由 EXPECT-01 / EXPECT-02 的同一断言覆盖——断言的就是「子进程 env 不含该键」，与外层是否设置无关）。
- **上报命令本身的板根解析不受影响**：`atb report` 进程自己仍按 `ATB_DIR` 短路解析板根（这是自托管 / 多项目的有意行为），本单只切断「传给验证子进程」这一段。
- **合回后复验一并覆盖**：复验与合回前验证走同一对函数（`i_runCloseoutChecks` / `i_runCloseoutChecksAsync`），两处组装点修复后自动覆盖，无需额外改动。
