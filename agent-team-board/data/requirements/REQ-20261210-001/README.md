# REQ-20261210-001 在 ATB 项目配置中显式启用内部库导入边界

- 状态：submitted（待人工接受）
- 创建：2026-12-10T04:49:58.601Z

## 描述

公共 ESLint 配置将不再默认启用 atb/no-business-imports-in-lib。ATB 在自身配置中对 scripts/lib 显式启用该规则，继续以 error 拦截库外本地导入。验收：公共配置单独使用时不启用此规则，ATB 配置仍会拦截 scripts/lib 导入库外模块，同时保留现有环境及其余规则配置。

## 验收标准

- [ ] （待补充）
