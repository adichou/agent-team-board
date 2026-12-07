# 设计 — BUG-20261207-007 atb apidocs 命令组没写进总 --help，也没登记到看板命令注册表

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-006（文档与翻译增加 API 文档检测），提交 `47e44b87`。该单在 `scripts/atb.mjs` 里加了 `apidocs` 的分发和它自己的用法文本，但没有改总帮助 `USAGE`，也没有改 `scripts/lib/cli-registry.mjs`。
- 源单状态（登记时）：in-progress，Agent 已完成、等待人工确认。是否驳回该单的完成、改在本单修复，由人工决定。

## 根因分析

登记时已定位到的线索（修复阶段复核）：

- 总帮助是一段手写的固定文本 `USAGE`（`scripts/atb.mjs` 第 90 行起），`atb --help` 直接打印它，不会自动包含新命令。新增命令时必须手工加进去，这次漏了。
- 命令注册表 `scripts/lib/cli-registry.mjs` 是看板「命令」页的唯一事实源，同样是手工维护，这次也漏了。
- 没有测试拦住：`cli-registry.mjs` 文件头注释说注册表与 CLI 的同步由 `scripts/tests/req-20260920-004.test.mjs` 保证，但这个测试文件在当前仓库里已经找不到；现在引用该单号的测试只有 `scripts/tests/ui/commands/commands.test.mjs`，登记时跑了一遍，14 例全过，没有报出 `apidocs` 缺失。

## 方案

（待修复阶段补充。）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 注册表里怎么登记要看这组命令的用途：`start / issue / done / fail` 需要 Agent 会话里的执行编号，人工在看板上执行没有意义，可能应按 REQ-20260922-001 加 agentOnly；这一点留到修复阶段按既有做法核对。
- 加进总帮助后，接口文档初稿（修好 BUG-20261207-006 之后）会自动带上这一组。
