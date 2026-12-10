# BUG-20261027-001 主服务未重启时确认任务被误标为服务重启中断

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-26T16:01:37.213Z

## 现象

处理 BUG-20261026-002 的人工确认补交：任务 task-mvpf87eo-82udeg 于 2026-10-26T15:38:14Z 开始提交后 npm test；15:51:03Z 账本新增 task-interrupted，称服务重启。然而 /api/health 的主服务 PID 始终为 70213、startedAt 仍为 2026-10-24T08:21:28Z，npm test 子进程 86256/86279 仍存活并继续运行。说明中断标记与实际主进程生命周期不一致。已检查 server.mjs 的 onListening/recoverConfirmTasks：启动恢复对注册项目直接将所有 running 任务标为 interrupted，无任务属主进程核验；具体触发的另一服务或测试实例尚待定位。期望只有真实失去属主的任务被恢复为 interrupted，不让其他实例启动覆盖仍在运行的任务。本单只登记，不在当前修复中扩大源码范围。

## 复现步骤

1.

## 期望行为
