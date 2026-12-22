# BUG-20261222-018 既有依赖库调试用例在条目工作区布局下无法装配测试环境（fs 排除缺 i_dependencyExcludeRoots）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T15:00:33.559Z

## 现象

现象：在条目工作区（atb/<编号> 工作分支）里单跑 dep-debug-cli-req-20261216-004、dep-debug-disk-truth-bug-20261217-027、dep-debug-batch-apply-bug-20261217-022、dep-debug-off-link-bug-20261217-020、mergeback-depdebug-restore-bug-20261218-005 这 5 个用例文件时全部失败，报「lite-cmd-node：npm 依赖未准备：cron-parser。本地链接安装不联网下载，请先在源码目录准备依赖」。复现：任一 JS 条目工作区内执行 node --test scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs。原因：这 5 个文件的 fs.t_mock 排除清单只排除了仓库根与 litenvi，没带 BUG-20261221-012 引入的工作区依赖排除（i_dependencyExcludeRoots()）；工作区布局下依赖在存放根共享 node_modules 链接里，内存卷把它遮住，mock agent 装配（installed-atb 的内置 npm 依赖就绪检查）在用例代码执行前就抛错。期望：5 个文件的 fs.t_mock 排除清单补上 i_dependencyExcludeRoots()（同 BUG-20261221-012 修复形态），在条目工作区布局与主仓布局下都能装配通过；断言逻辑不变。发现来源：BUG-20261222-016 开发阶段跑相邻用例核查时发现。

## 复现步骤

1.

## 期望行为
