# 设计 — BUG-20261201-003 定时测试失败：35 条用例红灯，且结果被误报为「lint 失败、测试未运行」

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

登记时的初步归因（2026-12-01，单号经 `atb show` 核验存在，提交经 `git log -S` 与 `git show` 核对 diff；修复阶段复核）：

- 引入来源：BUG-20261127-006（提交 `a15df031`）——在 `eslint.config.mjs` 加回 `requireItemNumberInTest: true`，11-24 至 11-25 写的三个测试文件里的临时样例用例没有同步改，24 条亮红。
- 引入来源：REQ-20261126-001（提交 `3dd44712`）——删除 `atb pack` 子命令和 `scripts/lib/plugin-pack.mjs`，但 `refine-verification-req-20261124-002.test.mjs:655` 的 SC-24 仍调用 `pack`，`scripts/lib/cli-registry.mjs:48` 的命令登记也没删。
- 引入来源：REQ-20261001-002（提交 `486a8738`）——分析阶段的 9 条红灯用例合入 dev，要求更新说明发往 ASC 前转纯文本；`scripts/lib/beta-flow.mjs` 的 `f_parseChangelogSection` 目前只截取小节原文，没有转换，功能未实现。
- 引入来源：REQ-20261127-001（提交 `6c37147a`）——`scripts/web/app.js:4514` 注释含 `i18n` 字样，命中 `i18n-wiring.test.mjs` 的 W1c（`app.js` 不得出现 `/i18n/i`）。
- 引入来源：待复核（候选 `882e8bd6`，REQ-20261125-005）——结果误报。`scripts/lib/cron-tasks.mjs` 把输出截到 `OUTPUT_MAX_CHARS`（12 万字符）后，用 `# pass` / `# fail` 汇总行判断测试是否跑过；汇总被截掉就走「lint 失败、测试未运行」分支，`f_lintErrorSummary` 再从输出里挑含 `error` 的行当 lint 原因，于是得到 6 个 `error: |-`。该判断分支的引入提交未查实。

## 根因分析

五处问题相互独立，共同点都是「改动合入 dev 时没有同步受影响的用例或登记」，加上定时任务此前没有真正跑起来，没人发现：

1. 规则恢复后旧用例没回头核对（24 条）。
2. 命令删除后用例和界面登记没清（1 条 + 命令页按钮）。
3. 红灯用例先于实现合入（9 条）。
4. 新增代码带了被用例禁止的字样（1 条）。
5. 定时任务把「输出被截断」误判成「lint 失败」，掩盖了上面四件事（误报）。

## 方案

开发时补充。注意约束：不得删改用例、放宽断言或修改 lint 规则与配置来换取通过；README「待人工决策」两项定下来之前，第 3、4 项不动。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
