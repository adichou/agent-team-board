# 设计 — BUG-20261217-012 收口提交遇到中文名路径失败：git status 的八进制转义未被还原，pathspec 匹配不到文件

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260916-007（用户数据和应用数据要分离，commit 只需提交用户数据。它引入了收口时的分组提交，以及 `git add` 整块失败后逐路径重试的做法，见 `scripts/lib/git-flow.mjs` 的 `i_commitPaths` 处注释「REQ-20260916-007 迁移期容错」）。解析 git 输出的辅助函数 `f_porcelainLinePaths` 由哪一单引入没有单独定位。

## 根因分析

**位置**：`scripts/lib/worktree.mjs` 第 648 行附近，`f_porcelainLinePaths`。

**成因**：git 在 `core.quotepath` 为默认值时，会把含非 ASCII 字符的路径输出成带双引号的 C 风格转义串，中文每个字节写成 `\数字`。`f_porcelainLinePaths` 里的 `f_unquote` 只去掉首尾的双引号，没有把转义还原成真实字符。于是路径带着字面反斜杠进了改动清单，后面再传给 `i_commitPaths`（`scripts/lib/git-flow.mjs` 第 623 行）去做 `git add` 和 `git commit`，pathspec 自然匹配不到文件。

**没有确认的部分**：失败信息里的 pathspec 外面还多一层单引号包着的双引号（`'"docs/UI\351…"'`），说明至少有一条路径来源连首尾的双引号都没去掉。具体是哪个入口没有逐一追，修复时应把所有读取 `git status --porcelain` 的地方一起核对。

**与现象吻合的证据**：目标仓库设置 `core.quotepath=false` 后，git 输出原始中文路径，不再经过转义，同一个运行重试就成功了。

**修复方向（建议，未实施）**：

- 读取改动路径改用 `git status --porcelain -z`，以 NUL 分隔、不做转义，从根上避开这个问题。`scripts/lib/worktree.mjs` 第 1524 行读取 worktree 列表时已经用了 `-z`。
- 或者在调用 git 时统一带 `-c core.quotepath=false`。
- 不建议只补充一个转义还原函数：引号、反斜杠、八进制和字面量混在一起容易漏情况。
- 补一条回归用例：条目改动含中文名路径时收口提交成功。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
