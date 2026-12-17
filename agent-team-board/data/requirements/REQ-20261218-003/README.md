# REQ-20261218-003 技术栈单文件接入：package-info 统一读写包配置（名称、版本、依赖、lint 配置文件）

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:26.252Z

## 描述

每个栈目录提供 package-info.mjs：getVersion / setVersion / getName / getLitenviDependency / getLintDependency / getLintConfigFile。识别依赖、版本、包名的现有模块改为调用它，不再写死 package.json。

## 验收标准

- [ ] （待补充）
