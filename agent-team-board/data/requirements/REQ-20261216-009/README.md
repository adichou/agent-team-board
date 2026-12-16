# REQ-20261216-009 支持在 ATB 中发现、登记和运行 TypeScript 测试

- 状态：submitted（待人工接受）
- 创建：2026-12-16T05:20:32.861Z

## 描述

让 ATB 发现、登记并运行 Node.js 项目的 TypeScript 测试。以 idiom-defense 为验收样例，该项目用 node:test 编写 tests/ui/*.test.ts，使用项目本地 tsx 加载 TypeScript。当前填写测试目录可以声明文件范围，但关联复验会跳过 .ts，现有单用例执行命令也没有加载 tsx。

## 验收标准

1. 在项目约定的测试目录和「测试运行器」显式声明的目录中识别 TypeScript 测试文件，能按文件和用例标题登记、定位并展示。支持项目混用 JavaScript 与 TypeScript 测试。
2. 看板单条运行、关联复验、合回验证和失败重跑使用一致的 TypeScript 运行器解析结果。使用项目本地 Node 工具链，为 idiom-defense 采用 node --import tsx --test，并保留文件路径或测试名过滤参数。结果按实际执行记录通过、失败或无法运行。
3. 测试目录设置继续只决定发现范围。文档说明默认推断、显式配置和如何排查 tsx 缺失。缺少加载器时指出原因和受影响文件。
4. 以 idiom-defense 的无头首页用例验证发现、登记、单条执行和关联复验。补齐 JavaScript、Swift、Python 现有运行路径的回归验证。
5. 与 REQ-20261216-002 的技术栈接入指南衔接。说明全量 npm test 与按文件执行的区别，并在指南中记录单条运行、关联复验和覆盖率的实际支持范围。

## 验收标准

- [ ] （待补充）
