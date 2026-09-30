# 设计 — BUG-20260930-006 cam-media-man 的内测菜单加载出现的时间很长，需要修改

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：**REQ-20260929-004**（内测页签使「内测」步依赖 publish-plan 五步装配——该接口
  串行包含合并影响分析，装配成本随版本规模线性放大并直接卡住内测菜单出现时间）
  - 成本本体自 REQ-20260920-003（引入 `analyzePublishIsolation`，每所选提交一次 `git log`），
    经 REQ-20260927-004（发布文档提交分类，每个未选祖先再加一次 `git diff-tree`）加重为
    「所选提交 + 未选祖先」双重线性。
  - 以上编号均经 `atb list` 核验存在。

## 根因分析

内测页签数据源是 `GET /api/build/publish-plan`（`ensurePublishPlan` 拉取；pf 就绪前
`renderBetaPane` 停留「正在读取内测记录…」）。该接口串行装配多块数据，本机实测对
cam-media-man BLD-20260930-001 全链 1.2–1.4s，其中 `analyzePublishIsolation`（build-git.mjs）
占 1.08s，其余均为毫秒级：

- 旧实现：每个所选提交起一个 `git log <main..commit> --format=…`；对 log 出来的**每个未选
  祖先**再起一个 `git diff-tree --no-commit-id --name-only -r <hash>`（`isReleaseDocCommit`
  发布文档提交分类，REQ-20260927-004）。
- 本次求值 20 条目 / 44 所选提交 / 147 未选祖先 → 44 + 147 = 191 个 git 子进程，每个约
  5.7ms 串行累加 ≈ 1.1s；未选祖先数随「版本条目多 + dev 领先 main 多」增长，接口耗时线性
  膨胀，内测（及同数据源的文档 / 合并 / 发布步）每次进入 / 刷新都要付出。

## 方案

**最小改动、口径不变**：`git log` 同一调用附 `--name-only --no-renames`，一次带回范围内每个
提交的元信息与变更文件清单，在 Node 侧按「40–64 位 hash + 制表符」元信息行分块解析，
`isReleaseDocCommit` 改为纯函数（入参取回的文件清单），删除逐提交 `git diff-tree` 子进程。

- 进程数：2（isGitRepo + resolveMainBranch 的 rev-parse）+ 所选提交数，与未选祖先数无关；
  实测 191 → 46，分析 1.08s → 0.52s，接口整体约 1.3s → 0.75s。
- 等价性要点（均有用例锁定）：
  - merge / 空提交：`git log --name-only` 默认不给 merge 提交列文件、空提交无文件行，与
    `diff-tree -r`（不带 -m）一致 → docOnly=false 不变；
  - 重命名：porcelain `git log --name-only` 默认按 `diff.renames` 折叠重命名（只列新路径），
    与 diff-tree（两路径）不一致 → 显式 `--no-renames` 展开为删除 + 新增两路径，保持分类
    口径且不受用户 git 配置影响；
  - 顺序：仍按条目 commits 顺序逐提交求值、块内倒序、`seen` 去重——前端展示顺序逐字节不变；
  - 主题含制表符：元信息行按首个 hash 段切分后 `rest.slice(1).join('\t')`，与旧
    `line.split('\t')` + `rest.join('\t')` 口径一致。
- 不做的事：不做结果缓存 / 增量求值（失效口径复杂、无需求支撑）；不改 per-item 聚合为整版本
  单次 union log（会改变多提交条目的展示顺序，超本 Bug 范围）。

**开源选型（REQ-20260909-015）**：无合适库——本修复是对自有 `analyzePublishIsolation` 的
进程调度优化，仅复用 git 自身 CLI 能力，不引入第三方依赖（不创建 licenses.md）。

## 风险与边界

- 解析依赖「元信息行 = 40–64 位十六进制 hash + 原始制表符」识别；git 对含特殊字符路径按
  C 风格转义输出（原始制表符不可能出现在文件行），边界稳定；SHA-1 / SHA-256 仓库 hash 长度
  均覆盖。
- 单条 log 失败仍按原 try/catch 跳过（执行前 precheckMerge 兜底），错误面不变。
- 只影响只读分析路径；合并执行（mergeIsolatedIntoMain）与发布流程不动。
