# BUG-20261207-007 atb apidocs 命令组没写进总 --help，也没登记到看板命令注册表

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-07T12:41:20.085Z

## 现象

REQ-20261201-006 新增的 atb apidocs 命令组（start / issue / done / fail / show / draft-prompt / finalize）可以正常执行，但总帮助 atb --help 打印的手写 USAGE 文本里没有这一组，看板「命令」页用的命令注册表 cli-registry.mjs 里也没有它。用户从帮助和看板上都发现不了这组命令。

## 复现步骤

1.

## 期望行为
