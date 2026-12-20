# 设计 — BUG-20261221-002 发布第⑦步合并 dev 到 main 发生冲突时只显示「git merge 失败：未提供错误信息」，看不到冲突文件

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（发布模块整体流程优化：一键发布的十三步动作清单）

引入说明：该需求新增第⑦步「合并 dev 到 main」，同时引入了执行 git 命令的封装 `f_git` 与提取失败原因的 `f_gitReason`。封装只把标准错误交给原因提取，这个缺口从引入时就存在。

## 根因分析

- `f_git`（`scripts/lib/build-publish.mjs:49`）在 git 退出码非 0 时，只拿标准错误（`r.stderr`）交给 `f_gitReason` 组错误信息。
- `f_gitReason`（第 48 行）从标准错误里挑 `error:` / `fatal:` / `hint:` 开头的行，挑不到就退回末四行；标准错误为空时结果就是「未提供错误信息」。
- `git merge` 产生冲突时的表现是：退出码 1，`CONFLICT (content): Merge conflict in <文件>` 这类提示写在**标准输出**，标准错误是空的。所以冲突这一种最常见的失败恰好落在缺口上。

登记时的核对方式：对 main 与 dev 用 `git merge-tree --write-tree` 试算（不改动任何分支），得到 434 个冲突文件；发布运行记录里第⑦步的错误是「git merge 失败：未提供错误信息」。

## 修复思路

合并失败且标准错误里取不到内容时，补读标准输出里的冲突行：有 `CONFLICT` 就报「合并有冲突」并列出冲突文件（设上限并写明总数）。可以在第⑦步合并处单独处理，也可以让 `f_git` 在标准错误为空时回退看标准输出——两者取其一，以改动面小、不影响其他步骤的报错为准。补一个用例：制造冲突后第⑦步的错误信息带冲突文件名。
### 步骤四：上下文调用链核对（其他使用点是否有同样问题）

`f_git` 的全部使用点核对（都在 `scripts/lib/build-publish.mjs`）：`rev-parse`、`merge-base`（经 spawnSync 直查）、`worktree add`、`merge`（`--ff-only` 与 `--no-ff` 两处）、`tag`、`remote` / `remote get-url`、`ls-remote`、`push`。逐个看失败时用户需要的信息落在哪个流：`rev-parse`、`worktree`、`tag`、`push`、`ls-remote` 的拒绝与报错都在**标准错误**（`fatal:` / `error:` 行），现有 `f_gitReason` 能取到，不在本缺口上；`merge --ff-only` 不可快进的报错同样走标准错误（`fatal: Not possible to fast-forward`）。只有真正的内容合并冲突把 `CONFLICT` 行写在**标准输出**、标准错误为空——全仓只有第⑦步合并这一处落在本缺口，无需扩大改动面。修复以「第⑦步合并失败且标准错误取不到内容时补读标准输出的 CONFLICT 行」为准（与 design 前文修复思路一致），不全局改 `f_git`，避免影响其他步骤的报错形态。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
