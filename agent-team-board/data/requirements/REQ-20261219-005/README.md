# REQ-20261219-005 技术栈发布契约由 release-info 提供上传命令

- 状态：submitted（待人工接受）
- 创建：2026-12-19T06:46:53.761Z

## 描述

补齐 REQ-20261218-007 的发布契约。当前 release-info 只提供打包命令和目标名，build-publish.mjs 在常规上传、验证码重试和终端授权路径分别拼装 npm publish。为 release-info 增加 publish 命令接口，返回可执行文件和参数数组，由技术栈路由向发布流程提供。JS 实现 npm 上传命令，TS 复用 JS；现有产物、registry、验证码及终端授权行为保持兼容。Swift 等后续技术栈可接入各自的上传实现，本单先补齐抽象，不包含实际 App Store 上传接入。

## 验收标准

- [ ] （待补充）
