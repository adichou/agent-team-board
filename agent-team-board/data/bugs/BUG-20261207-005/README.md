# BUG-20261207-005 待人工确认清单每 2 秒轮询都同步重跑历史处理证据的 git 验证，卡住整个看板服务，人工决策面板长时间停在读取中

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-07T11:55:55.440Z

## 现象

问题现象：打开「人工决策」面板后长时间停在「正在读取决策项…」，看板其他页面和接口也间歇变慢。

定位结果（2026-12-07 实测）：
- 决策面板读取的接口 /api/hold/<编号> 本身很快，单独请求 40–220 毫秒。
- 慢的是前端每 2 秒轮询一次的 /api/confirms（待人工确认清单）：服务日志里最近 281 次请求平均 1445 毫秒，且全程同步计算。看板服务是单线程，它运行时其他请求只能排队。
- /api/confirms 每次都会调用历史部分提交恢复视图 i_legacyConfirmViews（scripts/lib/confirm-store.mjs），其中 i_legacyRecoveryStatus → f_validate（scripts/lib/legacy-recovery.mjs）对每条遗留路径同步执行多次 git merge-base / rev-parse / diff-tree。仓库现存 11 份历史处理证据，每轮约 100 次 git 调用，剖析实测约 1.57 秒。
- 验证结果只在 HEAD 或证据文件变化时才会变，但代码没有缓存，每轮轮询全量重跑。
- /api/refine/current 平均 1876 毫秒、/api/board 也出现过 2 秒以上，判断为同一原因排队所致。

预期行为：HEAD 与证据文件未变化时不重复执行 git 验证；打开人工决策面板等操作不再被轮询请求阻塞，/api/confirms 恢复到毫秒级响应。

修复方向：给 i_legacyRecoveryStatus 加缓存，以运行编号 + 当前 HEAD + 证据文件修改时间为键；HEAD 或证据变化后必须重新验证，不能用旧结果。

## 复现步骤

1.

## 期望行为
