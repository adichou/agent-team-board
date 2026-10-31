# REQ-20261031-006 以 lite-browser-timer 显式门面替换确认页的 AbortSignal 注入

- 状态：submitted（待人工接受）
- 创建：2026-10-31T15:06:11.384Z

## 描述

在 litenvi-node 新增浏览器可直接导入的 lite-browser-timer，默认转发原生 AbortSignal，mock 后以 gate 触发超时；移除 lite-browser 的 addInitScript 和全局替换。atb 确认动作显式使用门面，静态资源可正确加载该模块，黑盒夹具在页面内调用同一模块的 mock/unmock/triggerSignalTimeout。覆盖真实页面的超时反馈、撤销/重试和正常请求，遵循黑盒边界与 f_/pkg_ 命名。

## 验收标准

- [ ] （待补充）
