# REQ-20261211-002 atb/no-blacklist-module-imports 检出受管代码里对全局定时器的直接调用

- 状态：submitted（待人工接受）
- 创建：2026-12-10T16:17:32.680Z

## 描述

atb-eslint-plugin 的 no-blacklist-module-imports 规则已经禁止全部受管 JS 导入 node:timers 等原生环境模块，但它只检查模块加载：直接调用全局的 setTimeout / setInterval 等（不经 import）不在检查范围内，规则 README 也写明「定时器全局对象不在本规则中全面封禁」。结果是源码里只要不 import timers，就可以一直用全局定时器，测试侧的 lite-timer 虚拟时钟管不到这类等待。本单让这条规则补上对全局定时器直接调用的检查（裸名、globalThis 成员等写法），从 litenvi-node/lite-timer.mjs 导入的同名函数照常放行。落地前需要先定范围：登记时盘点本仓库源码里 Node 一侧（scripts/atb.mjs、scripts/lib、scripts/server.mjs）有 41 处直接调用，浏览器一侧 scripts/web 有 85 处，而 lite-timer 只面向 Node。

## 验收标准

- [ ] （待补充）
