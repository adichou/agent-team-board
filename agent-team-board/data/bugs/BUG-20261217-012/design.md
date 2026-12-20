# 设计 — BUG-20261217-012 收口提交遇到中文名路径失败：git status 的八进制转义未被还原，pathspec 匹配不到文件

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260916-007 已核验存在（`atb show`：用户数据和应用数据要分离，commit 只需提交用户数据，状态 done）。它引入了收口时的分组提交，以及 `git add` 整块失败后逐路径重试的做法，见 `scripts/lib/git-flow.mjs` 的 `i_commitPaths` 处注释「REQ-20260916-007 迁移期容错」。
- 具体写出「读 git 输出取路径、只去引号不还原转义」这段解析的条目没有单独定位（排查过程：该解析随 REQ-20260916-007 之后的收口链路演化而来，历史里没有单独引入单，写「未定位（排查过程：解析函数无引入单号注释，按相邻注释最早的归属线索指向 REQ-20260916-007 一线，未再逐提交回溯）」）。同链路的改名处理来自 BUG-20261202-006（已核验存在）、快照内容哈希归因来自 BUG-20260913-006（已核验存在），两处都在本单根因清单里。

## 根因分析

git 的 `core.quotepath` 为默认值（未设置）时，`git status --porcelain` 与 `git diff --name-only` 会把含非 ASCII 字符的路径输出成「双引号包裹 + C 风格八进制转义」的形态：`预`（U+9884，UTF-8 为 `E9 A2 84`）会写成 `\351\242\204`，路径里的引号写成 `\"`、反斜杠写成 `\\`。atb 从这两类输出里取「本单改动路径」再传给 `git add` / `git commit --only`，传进去的必须是原始字符路径才能匹配到文件。当前有三处解析都没有把转义形态还原成原始路径：

1. **`scripts/lib/worktree.mjs` 的 `f_branchDiffPathsOf`（约 685 行）——事故报错里那层双引号的确切来源**。它把 `git diff --name-only --no-renames <base> <target>` 的每一行整行 `trim()` 后直接当路径收进改动集合，连首尾双引号都不去。已提交草稿里的中文名文件正是经这条通道进入分组提交计划，报错里 pathspec 外层的双引号与它逐字吻合。
2. **`scripts/lib/worktree.mjs` 的 `f_porcelainLinePaths`（约 648 行）**。`f_unquote` 只去掉首尾双引号，里面的 `\351\247\210…` 原样保留；带引号路径内的 `\"`、`\\` 也未被还原。它被 `f_porcelainPathsOf`（上报快照、合回兜底闸）与合回冲突核对使用，产出的假路径同样进不了 `git add` / `git commit`。
3. **`scripts/lib/git-flow.mjs` 的 `i_workingTreeSnapshot`（约 238 行，无工作区运行的手动收口归因基线）**。同样是「只去引号」；而且它拿转义路径去拼磁盘路径读内容哈希（`f_sha1Of(path.join(root, p))`），必然读不到文件——未跟踪与「预留前已脏」的中文名路径拿不到哈希基线，BUG-20260913-006 引入的差集归因细化对这类路径静默失效。

三处的后果一致：转义形态的假路径进了提交计划，`git add` 报「pathspec did not match」被逐路径跳过，最后 `git commit --only` 匹配不到任何文件而失败，合回按「整理提交时 Git 写入失败」停住，工作区保留、条目挂「待人工确认提交」，dev 无新提交。红灯用例 SC-03 在测试环境里复现出的失败原因与事故原文同类（「整理提交时 Git 写入失败：… nothing to commit」）。

**同能力使用点清点（步骤四：不只看出问题的函数，把调用链上其他使用点一起核对）：**

| 使用点 | 位置 | 现状 | 去处（建议，最终由开发取舍） |
| --- | --- | --- | --- |
| 合回改动集合 | worktree.mjs `f_branchDiffPathsOf` / `f_porcelainLinePaths` | 本单现象的直接根因 | 本单修（收口主链路） |
| 无工作区收口归因 | git-flow.mjs `i_workingTreeSnapshot` | 同病 + 哈希基线静默缺失 | 本单修（同一收口语义；本项目模式恒有工作区，黑盒用例覆盖不到，实现后走代码走查） |
| 合回冲突核对 | worktree.mjs 约 1675 / 1922 行（经 `f_porcelainLinePaths`） | 与改动集合同源解析，修复 1 后口径随之统一 | 随 1 修 |
| 清理交付核对 | worktree.mjs 约 1416 / 1491 行（`line.slice(3)` 不去引号） | 中文名文件会被误报「工作区存在未交付的改动」卡清理 | 随同统一（同能力） |
| 提示层路径列举 | worktree.mjs `i_mainRepoStrayOf` / `i_strayBoardChangesOf` | 只影响提示文案里路径名显示 | 随同统一，优先级低 |
| 保留优化判定 | worktree.mjs `f_keptItemDocCommits` / `f_committedRootDocsOf`（解析 `git log --name-only`，该输出同样按 quotepath 加引号） | 中文条目文档路径匹配不上前缀，保留优化退化成标准重提路径；不阻塞收口、不丢内容 | 可随同统一；不修时在此留档「保留优化对中文路径退化为重提，结果仍正确」 |
| 脏 / 净判定 | cron-tasks.mjs、scheduler.mjs、各处 `if (dirty)` 非空判断 | 不解析路径，不受影响 | 不修 |

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：**无合适库的原因**——git 命令输出契约
解析本就是本项目 git-flow 自研边界的一部分，npm 上无维护中的专用库可解此问题；且修复手段是给 git 调用
换参数形态（见下），不涉及解析库选型。本单不引入新开源库，无需 licenses.md。

**修复方向（建议，未实施，最终方案由开发按环境实测取舍）：**

- 首选：读路径的两类 git 调用统一加 `-c core.quotepath=false` 前缀（真实 git 在该配置下直接输出原始字符路径）。测试环境已验证兼容：litenvi-node 1.2.0 的虚拟 Git 会解析并忽略 `-c <k>=<v>` 全局参数，输出本就是原始路径——真实与测试两种环境一次对齐，不需要自写转义还原解码器。
- 备选：改读 `-z` 形态（`git status --porcelain -z` / `git diff --name-only -z`，NUL 分隔且永不转义）。环境约束：litenvi-node 1.2.0 的虚拟 Git 的 `status --porcelain` 不支持 `-z` 输出格式（会忽略 `-z` 仍按换行拼接），采用该方向须先确认或补齐虚拟 Git 能力（必要时按 litenvi 能力缺口流程向 litenvi-node 提需求），否则本单用例在测试环境无法转绿。
- 不建议只补一个转义还原函数：引号、反斜杠、八进制与字面量混在一起容易漏情况，且两处通道（porcelain 与 diff）形态不同，重复实现两份解码逻辑。
- 范围建议：上表「本单修」三处属同一能力（从 git 输出还原路径），建议本单一并统一处理；提示层与 log 解析可随同统一，若不修须在本文件留档不修的理由。不改 lint 规则、不为过检放宽任何检查。

**测试环境说明（已就位的红灯用例）**：虚拟 Git 不模拟 quotepath，红灯用例经 litenvi 的 `t_onRun` 读侧钩子把 `status --porcelain` 与 `diff --name-only` 的输出按真实 git 默认契约改写为「引号 + 八进制转义」形态（`-c core.quotepath=false` 调用直接放行、`-z` 调用改为 NUL 结尾记录），写入类命令不介入——两种修复形态（`-c` 或 `-z`）在用例下都能转绿，不锁死实现方案。用例文件沿用项目既有 `.test.mjs`：npm test 的发现规则与单用例运行器都以 `.mjs` 为口径，本项目未声明 tsx 或 TypeScript 测试命令，`.test.ts` 在当前项目无法运行（会按装配失败拒绝，不能冒充红灯）。

## 风险与边界

- `-c core.quotepath=false` 只改变 git 输出显示形态，不改仓库内容与行为；对未设置该配置的仓库同样成立（临时配置优先于仓库配置）。
- 假路径还有一个次要风险面：冲突核对与兜底闸用转义路径比对，可能把真实冲突漏判或把遗留改动误报（与提交失败同源）；统一修复后自然消除，不需要单独逻辑。
- 本单只动收口链路对 git 输出的解析与调用参数，不改状态机、不改提交分组规则；红灯用例三条已在工作区真实跑红（SC-01 / SC-02 / SC-03，见 test-cases.md），实现后应转绿。

## 实施记录（开发阶段补充，2026-12-17）

采用设计首选方案：**给列路径的读取 git 调用统一加 `-c core.quotepath=false` 前缀**，不引入新开源库、不写转义还原解码器、不采用 `-z` 形态。

**改法（注入点收敛在两个模块共用的 git 执行入口）**：`scripts/lib/worktree.mjs` 与 `scripts/lib/git-flow.mjs` 的 `f_gitRaw` 在只读命令注入 `--no-optional-locks` 的同一分支上，对「列路径」的三类命令形态（`status --porcelain` / `diff --name-only` / `log --name-only`）追加 `-c core.quotepath=false`。这样根因清单里的各解析点一次对齐，不必逐调用点改参数；其余读取命令（`diff HEAD -- <路径>` 内容差异、`rev-parse` 等）与全部写命令保持原形态——`git diff --name-only --diff-filter=U` 这类形态也在注入范围内（同属 diff --name-only 列路径输出）。异步执行面（`f_gitAsync`）只承载 add / commit / rev-parse，无列路径读取，不需要注入。

**覆盖的调用点与根因清单对照：**

| 根因清单行 | 落实方式 |
| --- | --- |
| 合回改动集合（`f_porcelainPathsOf` / `f_branchDiffPathsOf`） | 注入后拿到原始路径，解析函数不变 |
| 无工作区收口归因（`i_workingTreeSnapshot`） | 注入后快照键为原始路径，内容哈希（`f_sha1Of`）按真实磁盘路径读取，基线不再静默缺失（UC-02 随此关闭） |
| 合回冲突核对（约 1675 / 1922 行） | 经 `f_porcelainLinePaths` 解析，注入后两侧口径天然一致，未单改 |
| 清理交付核对（约 1416 / 1491 行） | 注入 + 行解析从 `line.slice(3)` 统一改为 `f_porcelainLinePaths`（与改动集合同口径，改名行两侧路径都进核对） |
| 提示层路径列举（`i_mainRepoStrayOf` / `i_strayBoardChangesOf`） | 注入 + 行解析同样统一到 `f_porcelainLinePaths` |
| 保留优化判定（`f_keptItemDocCommits` / `f_committedRootDocsOf`，`git log --name-only`） | 注入覆盖（log --name-only 在注入形态内），中文条目文档路径可正常匹配前缀，保留优化不再退化 |
| 脏 / 净判定（cron-tasks、scheduler 等布尔判断） | 按清单不修（不解析路径） |

**范围外留档（不在设计清单内，未改）**：`worktree-verification.mjs` 的 `f_changedPathsByCommit`（合回前后复验删用例历史比对）、`git-flow.mjs` 的 `i_itemTouchedPaths`（确认流「本单涉及用例」匹配）、`case-coverage.mjs` / `case-dev-changes.mjs` / `release-inspect.mjs` / `build-git.mjs` / `legacy-recovery.mjs` 各自的 `--name-only` 解析——均不在设计的同能力使用点清单内，且不属于收口提交链路（用例匹配、提交索引、发布检查各自独立），若真实场景出现中文名路径匹配问题再单独立单。

**验证（litenvi-node 1.2.0 虚拟 Git 对 `-c <k>=<v>` 全局参数按 mini-git 口径解析忽略，实测兼容）**：修复前三条红灯用例 3 pass / 3 fail（失败原因与事故同类「整理提交时 Git 写入失败」）；修复后同一命令 3 pass / 0 fail，连续单跑三轮全部通过；收口链路同族既有用例 15 个文件 49 例全部通过（dev-closeout、report-closeout、mergeback-symlink、autocommit-manual、root-doc-closeout ×2、merged-status-closeout、closeout-failure-reason、baseline ×4、receipt-dev-deleted-baseline、claim-docs-commit、case-baseline-attribution）；`npm run lint` 0 错误 0 警告。
