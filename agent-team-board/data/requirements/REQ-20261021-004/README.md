# REQ-20261021-004 下沉通用浏览器内存桥接与装配到 litenvi-node

- 状态：submitted（未代替人工接受、计划或完成）

## 描述

下沉跨项目可复用的文件复制、浏览器到内存 HTTP 的桥接、浏览器装配与资源收口、请求记录筛选。通过注入接收 Playwright，不增加核心浏览器依赖。ATB 保留项目环境装配、URL/选择器、页面操作和业务数据，保持 baord-data → utils 单向依赖。

## 验收标准

- [x] 库新增可选 playwright.mjs 适配层并经 environment.mjs 统一导出（资源复制 copyDirectoryToMemory 并入装配入口，独立 files.mjs 已并入不再单列），独立于 ATB 与 Playwright npm 依赖。
- [x] 显式复制资源到内存目标，保留二进制，拒绝非普通文件条目。
- [x] 路由只允许配置的源，保留真实服务端响应；失败记录并中止，不回退宿主网络。
- [x] 完整装配在各阶段失败时清理全部已创建资源；释放幂等并保留启动、页面及清理异常。
- [x] 项目 utils 移除重复通用实现，原业务用例输入和断言保留。
- [x] 真实浏览器运行独立示例应用，验证无 ATB 依赖的复用。
- [x] 最终覆盖率与全量结果已归档：分支 41/41、函数 80/80，库 6 文件全通过；ATB 全量 432 文件仅业务聚合失败（既有两项缺陷及整套超时），当前未全绿。

见 [design.md](./design.md)、[test-cases.md](./test-cases.md)、[test-report.md](./test-report.md)。
