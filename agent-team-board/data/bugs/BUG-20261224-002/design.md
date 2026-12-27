# 设计 — BUG-20261224-002 清单登记键多写 node-diff3 一行使「清单登记与真实依赖字段保持一致」用例在 dev 上失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261222-014（该单的提交 `02f713d55` 在 `package.json` 添加供运行时使用的 `node-diff3` 依赖并更新锁文件时，把 `dependencies.node-diff3=4.0.0` 一并写进了顶层 `"//"` 键的「当前写法登记」段）

## 根因分析

顶层 `"//"` 键的「当前写法登记」段按 REQ-20261106-003 约定只登记**生态内依赖**（`litenvi-node`、`atb-eslint-plugin`）的写法；`node-diff3` 是普通第三方运行依赖，不属于登记范围。npm 会忽略 `"//"` 键，所以安装、锁文件与运行都不受影响，但清单守护用例「清单登记与真实依赖字段保持一致」会读取该键做精确比对，多出的登记行导致 dev 上断言失败（实际登记 3 条 vs 预期 2 条）。

## 方案

从 `package.json` 顶层 `"//"` 键「当前写法登记」段删除 `dependencies.node-diff3=4.0.0` 这一行，登记恢复为恰好两条生态依赖记录。`dependencies.node-diff3=4.0.0` 的真实运行依赖与 `package-lock.json` 对应记录原样保留，不改动测试断言与 lint 规则。无新增依赖，不涉及 licenses.md。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
