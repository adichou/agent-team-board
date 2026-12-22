# BUG-20261222-019 source-fixture 夹具的临时源码根在条目工作区布局报 ERR_MODULE_NOT_FOUND（litenvi-node）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T15:20:37.925Z

## 现象

BUG-20261222-008 修复开发期发现：scripts/tests/lib/source-fixture.mjs 装配的独立源码根在条目工作区布局下，真实 node 子进程报 Cannot find package 'litenvi-node'（ERR_MODULE_NOT_FOUND），同一用例在主仓布局通过。失败签名与依赖检查误报（依赖未准备）不同，机制初步定位为 <tmp>/node_modules 链接经 lite-fs 门面写在内存卷、真实子进程按真实盘解析悬空。

## 复现步骤

1.

## 期望行为
