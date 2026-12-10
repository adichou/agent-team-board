# REQ-20261031-006 以 lite-browser-timer 显式门面替换确认页的 AbortSignal 注入

- 状态：in-progress（人工已接受并移入计划，codex-browser-timer 已认领；尚未验收）
- 创建：2026-10-31T15:06:11.384Z

## 描述

在 litenvi-node 新增浏览器可直接导入的 lite-browser-timer，默认转发原生 AbortSignal，mock 后以 gate 触发超时；移除 lite-browser 的 addInitScript 和全局替换。atb 确认动作显式使用门面，静态资源可正确加载该模块，黑盒夹具在页面内调用同一模块的 mock/unmock/triggerSignalTimeout。覆盖真实页面的超时反馈、撤销/重试和正常请求，遵循黑盒边界与 f_/pkg_ 命名。

## 验收标准

- [x] 新增浏览器可直接通过 ESM 导入的 lite-browser-timer，默认原生行为，仅支持 gate mock。
- [x] atb 确认动作显式导入门面，同源固定资源与 import map 正常加载，不使用 addInitScript 或覆盖浏览器全局。
- [x] 真实页面验证超时、忙态恢复、人工重试、迟到响应与导航隔离，保持原有确认面板断言。
- [x] 新增资源与夹具模块、旧 View 适配函数通过套件内分支覆盖与源码 SHA-256 自证。
- [x] 完成独立全量回归：431 个测试文件通过，另有仓库现有 24 个迁移排除项。
- [ ] 人工测试并确认完成。
