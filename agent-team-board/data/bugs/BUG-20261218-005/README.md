# BUG-20261218-005 合回后依赖安装会把本地调试模式的库换回 npm 版本，安装后应按设置自动恢复

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:00:50.492Z

## 现象

## 现象

项目打开了部分三方库的本地调试模式（node_modules/<库名> 为指向开发目录的链接）后，只要某次合回改了 package.json 或 package-lock.json，合回后复验的依赖安装步骤就会把这些链接全部换回 npm 版本，且没有任何提示。随后的合回后复验与全量测试实际跑在 npm 版本的库上，与开发者正在联调的本地版本不一致；调试模式被静默关闭。

实测（idiom-defense，2026-12-18，BUG-20261218-001 合回，fix 提交 04267d4 去掉了 mrmime 依赖）：合回前 litenvi-node、atb-eslint-plugin 两个库均为本地调试链接；合回后复验执行 npm install（test-report「合回后复验」一节有记录），之后 atb deps list 显示两个库 debug 均为 false。接着的全量测试 70 例中 24 例失败，原因是 npm 版 litenvi-node 1.2.0 拒绝项目 bin 的 TypeScript shebang，而本地开发树版本不存在该问题。

## 复现步骤

1. 在项目设置的依赖本地调试里，对至少一个库打开调试模式，确认 atb deps list 中该库 debug 为 true。
2. 让一个已计划条目的改动包含 package.json 或 package-lock.json 的变更，上报并合回。
3. 合回完成后执行 atb deps list，该库 debug 变为 false，node_modules/<库名> 不再是链接。

## 期望行为

- 依赖安装前，先读取依赖本地调试的状态，判断设置中的三方库是否都在使用调试模式，并记下当时处于调试模式的库清单。注意现有 i_depDebugView 的 debug 以 node_modules 磁盘形态为准（BUG-20261217-027），安装后磁盘已被换回，所以这一步必须在安装之前取。
- 如果判断为都在调试模式，安装依赖完成后自动把这些库调整回调试模式：走 dep-debug.mjs 现有的统一应用通道（Node 栈单条 npm install --no-save <开发目录…>），并做回读校验。
- 恢复完成后再继续合回后复验，使复验与全量测试跑在开发者实际的调试口径上。
- 自动恢复失败时明确提示点名的库与原因，不静默放过。
- 未改依赖清单和锁文件时不安装，行为保持现状。

## 影响面

- scripts/lib/worktree.mjs 中合回后复验的两处依赖安装调用点（同步与异步两条执行面）。
- 发布 main 全量测试在隔离目录里安装依赖，不涉及开发者的 node_modules，不在本单范围内。

## 复现步骤

1.

## 期望行为
