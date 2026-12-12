# 设计 — BUG-20261212-012 合回盘点按提交历史列出路径：中间加过又移除的软链接仍被卡，报「不是可安全回带的常规文件」

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261203-006（修复「合回整理提交时漏掉业务组」时，改动路径的来源改为按提交历史逐个列出）

依据：在 ATB 仓库执行 `git log -S'f_branchChangePathsOf' -- scripts/lib`，最早出现于 2026-12-03 至 12-04 的三个提交（`2ec578db`、`a611646b`、`6cb80904`），都属于 BUG-20261203-006。

## 根因分析

`scripts/lib/worktree.mjs`：

- `f_verificationInput` 用 `f_changedPathsOf(工作区, dev)` 取验证输入名单，再对每个路径调用 `f_cleanupFileHash`。
- `f_changedPathsOf` 等于「当前未提交的路径」并上 `f_branchChangePathsOf(工作区, dev)`。
- `f_branchChangePathsOf` 执行 `git log --format=%H --name-only dev..HEAD`，把每个提交碰过的路径都收进来，不比较最终差异。
- `f_cleanupFileHash` 用 `lstatSync(...).isFile()` 判断，软链接和目录都抛「不是可安全回带的常规文件」。

四者叠加：一个最终已不在差异里的软链接，只要还留在磁盘上，就会让合回失败。

## 方案

待设计阶段确定。方向：验证输入名单改用工作区 HEAD 相对 dev 的最终差异（例如 `git diff --name-only`），加当前未提交的路径；或保留历史名单但剔除最终差异里已不存在的路径。需要同时确认 `f_branchChangePathsOf` 的其他调用方是否依赖「历史名单」这一行为（例如漏提交检测），避免修好一处、放开另一处。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 待确认：`f_branchChangePathsOf` 的全部调用方及其对历史名单的依赖。
- 失败原因归类（面板显示「原因未知」）是否在本单一并处理，或另行登记，待确认。
