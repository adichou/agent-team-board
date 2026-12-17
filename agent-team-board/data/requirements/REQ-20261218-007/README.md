# REQ-20261218-007 技术栈单文件接入：release-info 统一打包命令与上架目标

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:27.812Z

## 描述

每个栈目录提供 release-info.mjs：pack、target。发布流程的打包与上传步骤改为调用它；版本写回、依赖检查、版本查重改用 package-info。Swift 暂不提供。

## 验收标准

- [ ] （待补充）
