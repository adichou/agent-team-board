# BUG-20261219-016 定时任务静态检查段直启 eslint 报 spawn eslint ENOENT：lint 步骤应改回经 npm run 执行，上报收口 lint 也应经 i_stackOf 取栈对象调用

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T09:52:43.586Z

## 现象

agent-team-board 仓库的定时任务「每天自动化测试」（12-19 16:00 手动触发）整轮失败、耗时 6ms：静态检查段报「eslint . --max-warnings 0 启动失败：spawn eslint ENOENT，测试未运行」，全量测试与失败重跑均未执行。重新点「立即运行」结果相同。

## 复现步骤

1.

## 期望行为
