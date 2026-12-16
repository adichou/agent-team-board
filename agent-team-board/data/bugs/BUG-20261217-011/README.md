# BUG-20261217-011 atb 进程被强行终止后遗留收口锁，持有者已死仍阻塞合回近 4 小时

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:41:33.589Z

## 现象

问题现象：atb loop mergeback 进程在合回途中被强行终止（非正常退出）后，收口锁文件 runtime/workspaces/<条目编号>.closeout.lock 残留。再次合回时报「锁被占用：…closeout.lock（持有者 <已死的进程号>）」，该条目无法合回。锁的有效期长达 4 小时，且判断锁是否过期只看文件年龄，不检查持有进程是否还活着。
复现步骤：合回过程中强制结束 atb 进程 → 对同一批条目重新执行 atb loop mergeback 或 atb run autocommit。
预期行为：获取锁时发现持有者进程已不存在，就把锁当作过期锁接管，不必等 4 小时，也不需要人工删锁文件。本轮实例：BUG-20261216-014 因持有者 29799 的残留锁合回失败，人工删除锁文件后才成功。疑似位置：scripts/lib/core-base.mjs 的 i_acquireLock（只按文件修改时间判断过期）与 scripts/lib/worktree.mjs 的 f_withCloseoutLock（有效期 4 小时）。

## 复现步骤

1.

## 期望行为
