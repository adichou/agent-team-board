# 设计 — BUG-20261013-001 收口自动提交/补交撞残留 index.lock 时重试无效，应检测并处置残留锁

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：2026-10-13 全仓 grep `index.lock` 确认 scripts/ 内除 `classifySuspendReason` 归类（scripts/web/actions/confirms.mjs，BUG-20260915-004 引入「瞬时冲突可重试」口径）与对应测试外，无任何残留锁检测 / 清理逻辑；收口自动提交链路（REQ-20260911-009，scripts/lib/git-flow.mjs）自引入即无形态区分与处置，注释明确 git 错误「照常上抛、不吞错」；BUG-20260918-001 只在只读命令注入 `--no-optional-locks` 修掉 serve 轮询持锁一侧，与 2026-10-13 其他用户 Windows 现场（已含该修复仍失败）相互印证。修复阶段需结合 git 历史进一步归因到具体引入单。）

## 根因分析

已确证（2026-10-13 现场）：index.lock 失败至少存在两种「重试无效」形态与一种瞬时可重试形态——① 权限/身份类（Permission denied：执行沙箱身份对 `.git` 无写权限，ACL 显式拒绝 ACE 优先于允许，重试必然复现失败）；② 残留锁（`File exists` 但持锁进程已死：git 中途被杀遗留锁文件且不自动清理，重试原样复现失败）；③ 真并发（`File exists` 且有活动 git 进程持锁：重试有效，现有口径唯一覆盖的形态）。现有链路 `classifySuspendReason` 用 `/index\.lock/i` 单一匹配，把①②都归入③的「瞬时冲突可重试」，指引失实；补交（supplementCommitForRun）与 `run autocommit` 重试也无形态分支。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
