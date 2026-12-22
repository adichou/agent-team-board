# BUG-20261222-019 source-fixture 夹具的临时源码根在条目工作区布局报 ERR_MODULE_NOT_FOUND（litenvi-node）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T15:20:37.925Z
- 引入来源：REQ-20261125-005（条目独立工作区。工作区布局下依赖由存放根 `node_modules` 链接提供；`scripts/tests/lib/source-fixture.mjs` 为隔离安装场景自建临时源码根，其 `node_modules` 链接写在 lite-fs 内存卷，真实 node 子进程按真实盘解析悬空，该装配形态在工作区布局暴露，2026-12-22 由 BUG-20261222-008 修复开发期实测发现）

## 现象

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

初步定位：`i_openSourceFixture` 把 `<tmp>/node_modules` 链接经 lite-fs 门面（`fs.symlinkSync`）写进内存卷；依赖准备检查经内存卷链接命中目标后放行，随后真实 node 子进程按真实盘解析 `<tmp>/scripts/atb.mjs` 的导入——真实盘的临时目录没有该链接（临时目录本体在 t_mock 之前建于真实盘，链接只落在内存卷），解析悬空。主仓布局为何通过的差异点待分析确认。

## 期望行为

- 使用 `i_openSourceFixture` 的测试在条目工作区布局与主仓布局行为一致：依赖检查与真实子进程的模块解析都能命中依赖，用例能真实执行到业务断言。
- 修复方向（供分析参考）：链接落到真实盘（t_mock 之前建）或夹具改用真实盘装配，保持「隔离的可安装源码根」语义不变；不放宽 lite-fs 内存隔离。

## 验收说明

- 验收环境：条目工作区布局（依赖由存放根链接提供）与主仓布局对照。
- 判定：使用 source-fixture 的既有测试文件在两种布局下结果一致（含 cli-bin-bug-20261127-001 在条目工作区布局恢复可执行并真实执行到业务断言）；不引入「依赖未准备」或 `ERR_MODULE_NOT_FOUND` 签名。
