# BUG-20261222-017 工作区布局下自建内存卷的既有用例依赖检查失败：部分测试文件 fs mock 排除清单未附带存放根依赖链接

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T14:14:03.778Z

## 现象

BUG-20261221-012 的修复把存放根 node_modules 链接加进了 mock-agent 的 i_resetHookWorld、lite-board 与 mergeback-rerun-failed 一处用例的 fs.t_mock 排除清单，但 swift-suite-filter-bug-20261221-011、swift-filter-bug-20261215-015、swift-manifest-bug-20261215-017、swift-stack-req-20261215-002、mergeback-env-atbdir-async/bug-20261217-026、js-loader-closeout-bug-20261218-011 等自建 fs.t_mock 世界的用例文件未覆盖：在条目工作区布局运行时报「lite-cmd-node：npm 依赖未准备：cron-parser」，失败发生在测试环境装配期、业务断言未执行；主仓布局同批用例全部通过。BUG-20261222-012 开发现场实跑复现（2026-12-22，工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-012）。

## 复现步骤

1.

## 期望行为
