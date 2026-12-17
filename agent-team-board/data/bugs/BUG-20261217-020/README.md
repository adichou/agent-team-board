# BUG-20261217-020 依赖库调试：litenvi-node 调试模式关不掉（开关已显示关闭，node_modules 仍是本地链接）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T02:42:00.795Z

## 现象

设置页「依赖库调试」里 litenvi-node 开关显示关闭，但 node_modules/litenvi-node 仍是指向本地开发目录的链接；关闭动作执行的是无参数 npm install，在链接由 file: 写法装入且锁文件记有 link 条目的情况下不会解除链接，且开关状态只读任务设置、不反映 node_modules 实际状态。

## 复现步骤

1.

## 期望行为
