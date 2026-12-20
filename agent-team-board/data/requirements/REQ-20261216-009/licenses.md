# 开源依赖登记 — REQ-20261216-009

本条目按开源选型约定（REQ-20260909-015）引入的开源库清单。引入方式一律为 npm 依赖（不复制库源码进仓库），License 仅用白名单许可。

| 库名 | 版本 | 引入方式 | License | 仓库地址 | 用途 |
| ---- | ---- | -------- | ------- | -------- | ---- |
| typescript | 5.9.3 | npm 依赖（dependencies，精确版本） | Apache-2.0 | https://github.com/microsoft/TypeScript | 解析 .ts 测试文件的官方 TypeScript 编译器解析器（ts.createSourceFile AST），用于 code-ref-js 引用块对 TypeScript 用例的定位、展示与登记检查（SPEC-01）；仅解析源码、不参与编译执行 |

选型说明（三选一之「引用了哪些库」）：TypeScript 语法解析评估过两条路线——① 官方 typescript 包的解析 API（成熟、维护活跃、TS 语法覆盖完整）；② espree 等纯 JS 解析器不支持类型标注 / interface / import type（正是本单要解析的形态），自研类型剥离再解析脆弱易错。选 ①。测试运行器本身（tsx）由被管理项目自带（其 devDependencies 声明），不属于本仓库依赖。
