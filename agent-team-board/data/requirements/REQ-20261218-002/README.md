# REQ-20261218-002 技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:25.858Z

## 描述

新增 scripts/lib/stack-support/ 目录：lang-router.mjs 提供 getLanguage 判断项目技术栈；每门语言一个子目录，目录内文件带接口版本号；启动加载时校验必选方法、语言名与文件名；配套通用契约测试与边界 lint 规则。

## 验收标准

- [ ] （待补充）
