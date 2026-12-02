# BUG-20261202-034 批量开发沿用旧执行规范，将新日志写入 docs 旧目录

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-02T08:48:45.652Z

## 问题现象
仓库规范已要求将运行材料写入 agent-team-board/runtime，但 12 月 1 日的 run-20261201-638 和 run-20261201-642 仍在 docs/agent-team-board/dispatch/runs 下生成受阻说明。

## 复现步骤
1. 保留含旧 docs 路径的 runtime/dispatch/worker-spec.md。
2. 启动新的批量开发。初始化只在副本缺失时复制，创建批次时继续从旧副本读取执行规范。
3. 查看新批次的规范，完整错误与测试输出仍被指向 docs 旧目录。

## 预期行为
新批次使用当前插件的执行规范，升级后的存量项目也能刷新旧副本。运行账本、测试日志和受阻说明统一写入 agent-team-board/runtime/dispatch/runs，保留已启动批次的规范快照及已有历史证据。回归验证覆盖旧副本已存在及首次初始化两种场景。

## 旧目录清理

修复并验证新批次只向运行目录写入后，将本仓库旧目录 `docs/agent-team-board/` 下的历史日志和受阻说明迁至 `agent-team-board/runtime/`，保留历史证据及其可追溯性。迁移时避免覆盖同名文件，并更新仍需使用的本地证据引用。确认数据已迁移后删除整个 `docs/agent-team-board/` 目录，并验证后续批次不会重建该目录。
