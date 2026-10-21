# REQ-20261021-004 下沉通用浏览器内存桥接与装配到 litenvi-node

- 状态：submitted（待人工接受）
- 创建：2026-10-21T05:19:05.142Z

## 描述

按已确认方案将目录复制、Playwright 到内存 HTTP 桥接、通用浏览器生命周期和请求观测下沉到 litenvi-node；库通过注入接收 Playwright，不新增核心浏览器依赖。ATB 保留项目装配、URL/选择器和业务操作，保持 baord-data → utils 单向依赖，验证库与项目测试及完整变更覆盖率。

## 验收标准

- [ ] （待补充）
