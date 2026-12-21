# BUG-20261221-012 条目工作区布局下 mock-agent 测试依赖检查失败：存储根 node_modules 链接不在 fs mock 排除清单

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T15:49:11.025Z

## 现象

现象：在条目独立工作区（agent-team-board-worktrees/<单号>/）里跑使用 mock agent 装配（i_createMockAgent 经 f_installedPath 安装并执行 atb）的既有测试文件，第一条 atb 命令即报「lite-cmd-node：npm 依赖未准备：cron-parser」，用例在断言前失败；同样的文件在主仓布局全绿。根因：lite-cmd-node 的依赖检查沿源码目录逐级向上找 node_modules；工作区布局的依赖链接建在工作区存放根（BUG-20261212-011 移出工作区），而测试的 fs mock 排除清单只含仓库目录与 litenvi 目录，存放根链接对 mock 不可见，检查找不到依赖。复现：任一条目工作区执行 node --test scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs——主仓布局 5/5 绿，工作区 4 例全红且报错都落在 npm 依赖检查；BUG-20261221-008 本单新增测试文件已带正确写法（f_STORAGE_NODE_MODULES 排除，见 scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs 注释）。影响面：126 个 mock-agent 测试文件中 121 个未带该排除，条目工作区布局下跑既有回归会大面积环境性失败。修复方向（供分析参考）：逐文件补排除是打地鼠，宜在共享装配（scripts/tests/lib/installed-atb.mjs / mock-agent.mjs 的 fs.t_mock 约定）统一解决。

## 复现步骤

1.

## 期望行为
