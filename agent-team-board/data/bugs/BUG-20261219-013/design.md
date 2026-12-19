# 设计 — BUG-20261219-013 看板服务事件循环被同步 Git 查询与高频轮询长时间阻塞，机器高负载时条目详情「加载中…」卡住数秒到数十秒

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260911-009（编号经 `atb list` 核验存在）。该单建立「提交状态索引」（账本 ∪ git 历史扫描）并挂上看板轮询链：每次 `GET /api/commit/item-status` 都全量 `git log`（`scripts/lib/git-flow.mjs` `i_itemCommitStatusIndex` → `f_gitRaw` 同步 spawnSync），是高频轮询 × 同步 Git 阻塞事件循环的直接来源；同单的自动提交账本读路径引入 `scripts/lib/commit-store.mjs` `f_gitRaw`（`timeout: 30_000`），是「正好 30 秒」卡顿形态的来源。REQ-20260911-010（批量版提交状态徽标）把该索引扩大为批量正向索引并同样落在轮询链上，属同一来源链的扩大面。

## 根因分析

两类阻塞、三个根因，按影响排序：

1. **提交状态索引每次请求全量同步 `git log`（EXPECT-01/02 主根因）**：`scripts/lib/git-flow.mjs` 的 `i_itemCommitStatusIndex(dataDir, projectRoot)`（约 1655 行）在 `f_isGitRepo` 通过后执行 `f_gitRaw(projectRoot, ['log', '--format=%H%x09%cI%x09%s'])`——同步 spawnSync、无缓存。「已完成 / 已合入」档的主刷新链每 2 秒请求一次 `GET /api/commit/item-status`（`scripts/web/actions/board.mjs` `poll` → `refreshCommitStatus`；服务端 handler 在 `scripts/server.mjs` 3648 行附近），仓库历史大时单次扫描秒级 CPU，直接占满单线程事件循环；perf.log 的 `kind:"block"` 与 `kind:"cmd"`（git 命令、秒级耗时、携带 item-status 请求 ID）已可交叉印证（既有用例 `perf-cmd-log-bug-20261203-005.test.mjs` 即按这条链装配）。
2. **同步 git 查询的 30 秒超时挂起形态（「正好 30 秒」卡顿）**：`scripts/lib/commit-store.mjs` `f_gitRaw`（约 115 行）`spawnSync('git', args, { timeout: 30_000 })`。git 子进程因 `index.lock` 竞争等挂起时，spawnSync 同步等待整整 30 秒，期间事件循环完全停摆、所有请求排队；挂起中的命令在 perf.log 无记录（同步命令观测只在命令结束后补记），与三次 30 秒级卡顿「无子进程命令记录」的观察吻合。`git-flow.mjs` 的同类助手超时为 60 秒（`GIT_TIMEOUT_MS`），挂起形态会更长。
3. **次级：轮询接口的同步 IO 叠加**：`/api/batch/current`（`i_checkLoop` 读运行账本、`i_loopPrompt` 读 litenvi 配置）等接口每次请求同步读取并解析多个状态 / 账本 JSON；单次不慢，但被根因 1 拉长的排队放大为秒级耗时。轮询链本身有 2 秒节拍与在途保护（`tickPoll`），「连轴转」观察来自多客户端叠加，不是调度缺陷。

## 方案

**开源选型（REQ-20260909-015）**：本单为内部性能修复，不引入新的外部库；`litenvi-node`（已在清单，Apache-2.0 系清单许可）的 `lite-child_process` 异步 spawn 门面为既有依赖复用，无新增 vendor。自研理由：阻塞点在本仓库自有代码的调用形态，无现成库可替换。

- **EXPECT-01（缓存）**：为 `i_itemCommitStatusIndex` 增加进程内缓存（模块级 Map，键含 dataDir + projectRoot），失效方式由开发定（推荐：按 `git rev-parse HEAD` 变化失效 + 固定有效期兜底，`rev-parse` 毫秒级远轻于全量 log）；缓存命中路径完全不执行 `git log`。缓存仅属读路径优化，不改响应口径（README EXPECT-01）。
- **EXPECT-02（异步化）**：提交状态索引的 git 查询改走异步通道（`git-flow.mjs` 已有 `f_gitAsync`/`i_gitRunAsync` 异步面可复用），服务端 handler `await` 查询；挂起形态按既有 timeout 只影响本请求，超时降级为仅账本聚合并在 perf.log 留痕。**同步实现面（spawnSync）在本链路不再被任何合法路径命中**——红灯用例 SC-02 的异步闸门即按此口径设计（与 BUG-20261210-001 的同步/双面用例同型）。
- **不做什么**：不改页面轮询节拍与在途保护（现状已满足「固定间隔 + 不叠加」）；不为本次缺陷新增 ESLint 禁词规则（按测试约定，不把需求变更固化为源码禁令）；30 秒 / 60 秒超时数值是否下调由开发结合现场证据定，不设自动化断言。

## 风险与边界

- 缓存失效过慢会让「已合入」徽标延迟反映新提交（徽标为参考信息，可接受秒级~分钟级延迟；实现须保证重启 / 进程内失效路径，不给跨进程一致性承诺）。
- 异步化后 `/api/commit/item-status` 成为可并发请求的慢接口：须防同一请求链上的重复并发扫描（缓存天然合并），并保持响应 schema 不变（`{ statuses }`），既有消费方（列表徽标、卡片提交号、详情页）无感知。
- 既有用例影响见 test-cases.md 用例统计「用例影响」：`perf-cmd-log-bug-20261203-005.test.mjs` 的同步命令记录用例按新形态修订（git 查询改走异步后不再产生该链路的 spawnSync 记录）。
