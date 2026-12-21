# REQ-20261221-007 统一技术栈标识词表：去掉 server.mjs 的重复识别，业务不再自造栈标识与显示名

- 状态：submitted（待人工接受）
- 创建：2026-12-21T08:29:03.470Z

## 描述

业务代码里并存三套技术栈标识词表（语言名 js/ts/swift、栈名 node/typescript/swift、调试用的 node/swiftpm），显示名映射表有 4 份且互不一致。统一为一套路由词表，去掉 server.mjs 里与 i_getLanguages 重复的识别，新增「不许自造栈标识」lint 规则。

## 验收标准

- [ ] （待补充）
