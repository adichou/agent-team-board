# BUG-20261013-001 收口自动提交/补交撞残留 index.lock 时重试无效，应检测并处置残留锁

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-13T01:33:55.997Z

## 现象

其他用户仓库现场：收口自动提交 git add/commit 报 fatal: Unable to create '.git/index.lock': File exists，人工授权（确认并继续）后重试仍失败，Agent 被迫撤回本轮文档改动。classifySuspendReason 把 index-lock 归类为「瞬时冲突可重试」并提示重新核验/确认并继续即可补交，但对『残留锁』形态（git 进程中途被杀留下的 .git/index.lock，git 不自动清理），重试只是原样重跑 git 命令，次次撞同一堵墙，重试永远无效。期望：补交（supplementCommitForRun）与自动提交重试（run autocommit）路径遇到 index.lock 失败时，检测是否存在活动 git 进程；无活动进程时提示/清理残留锁后再重试，使『可重试』提示名副其实。

## 复现步骤

1.

## 期望行为
