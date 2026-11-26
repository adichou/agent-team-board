# BUG-20261126-002 测试可注入手写简易时钟，绕过 lite-timer 的计时与清理行为

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-26T01:55:15.096Z

## 现象

SC-10 系统提交超时用例自行保存并调用 setTimeout 回调，忽略延迟与 clearTimeout；现有 ESLint 无法阻止这种替代时钟。按用户要求改用 litenvi-node/lite-timer.mjs，并在 ESLint 检查子进程超时钟注入来源，提供合规与违规代码用例。

## 复现步骤

1.

## 期望行为
