# BUG-20261222-019 source-fixture 夹具的临时源码根在条目工作区布局报 ERR_MODULE_NOT_FOUND（litenvi-node）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T15:20:37.925Z
- 引入来源：REQ-20261125-005（条目独立工作区。工作区布局下依赖由存放根 `node_modules` 链接提供；`scripts/tests/lib/source-fixture.mjs` 为隔离安装场景自建临时源码根，其 `node_modules` 链接写在 lite-fs 内存卷，真实 node 子进程按真实盘解析悬空，该装配形态在工作区布局暴露，2026-12-22 由 BUG-20261222-008 修复开发期实测发现）

## 问题现象

在条目独立工作区（`<仓库上级目录>/agent-team-board-worktrees/<条目编号>/`）运行使用共享夹具 `scripts/tests/lib/source-fixture.mjs` 的测试时，用例在「依赖检查」之后、业务断言之前失败，失败签名为真实 node 子进程的模块解析错误：

```
安装后：经全局链接运行 atb --help 应成功：Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'litenvi-node'
imported from /private/var/folders/.../atb-source-fixture-XXXXXX/scripts/atb.mjs
```

同一测试文件在主仓布局（源码根内直接有 `node_modules`）通过（2026-12-22 实测：主仓 1/1 绿、条目工作区 0/1 红）。

与 BUG-20261222-008 的区别：本单失败签名是 `ERR_MODULE_NOT_FOUND`（真实子进程的 node 模块解析），不是「lite-cmd-node：npm 依赖未准备」（lite-fs 门面内的依赖准备检查）；BUG-20261222-008 的排除清单接线（共享装配助手）救不了它——失败发生在真实子进程读真实盘，与 lite-fs mock 的作用域无关。

## 复现步骤

1. 准备环境与数据：在看板创建的条目工作区里确认依赖形态——工作区自身没有 `node_modules`，依赖由上层存放目录的 `node_modules` 链接提供。
2. 从实际入口执行操作：`node --test scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs`（该文件经 `i_openSourceFixture` 装配临时源码根并从该根安装、运行 atb --help）。
3. 记录出现问题的位置及结果：安装（依赖准备检查）通过后，真实 node 子进程加载 `<tmp>/scripts/atb.mjs` 报 `Cannot find package 'litenvi-node'`（ERR_MODULE_NOT_FOUND），业务断言未执行；同一命令在主仓布局全绿。

本轮在 Node.js 环境复现同一失败。当前夹具在启用文件模拟前已在真实盘建立链接，但把临时源码根的依赖链接指向条目工作区内不存在的 `node_modules`。主仓拥有该目录，因而同一命令可以运行。

## 预期行为

- EXPECT-01 全局安装后真实 CLI 在两种布局下均可运行

主仓直接提供依赖、条目工作区由上层目录提供依赖时，隔离源码根均可用于全局安装。安装后从另一个目录运行 `atb --help`，须退出 0 并显示用法。运行 `atb list --json` 须返回测试项目的条目，切换分支前后复用同一安装链接也须通过。真实 Node 子进程应能加载依赖，测试仍使用隔离的源码根和项目数据。

#### 界面展示

不涉及界面改动。
