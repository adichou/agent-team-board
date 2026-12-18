# REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言

- 状态：submitted（待人工接受）
- 创建：2026-12-18T08:24:44.187Z

## 描述

## 背景

有些 JavaScript 库依赖 TypeScript 工具或提供类型声明。当前 ATB 仅凭 typescript 依赖就会命中 TypeScript，导致使用 .mjs 的项目收到生成 .test.ts 的分析和开发指令。

## 痛点

项目无法在清单中明确声明 ATB 应使用的语言。

## 规格

- 根 package.json 支持 `"atb": { "language": "js" }` 和 `"atb": { "language": "ts" }`，只接受这两个显式值。
- 声明 js 时，Node.js 项目按 JS 路由，typescript 依赖不额外触发 TS 路由或 .test.ts 提示。声明 ts 时，即使未声明 typescript 依赖，也按 TS 路由并沿用 TS 提示。
- 缺少 atb 或 atb.language 时，沿用原有自动检测及结果。非法声明应提示字段路径和允许值。
- 分析、开发提示与语言能力路由共用解析结果。覆盖显式 js、显式 ts、无声明及非法值，并文档化两种声明写法。

## 验收标准

- [ ] （待补充）
