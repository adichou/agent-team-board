# 设计 — BUG-20261218-009 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261218-007（经 `atb list` 核验真实存在，状态已合入）。该单修复并合回了同一批问题（lint 配置归类例外、断言校准与技能文档残留单号），本条目登记的是同一批历史失败记录，验收内容为在当前基线复跑四条关联用例确认全绿。

## 根因分析

四处历史红灯同源于 BUG-20261218-007 所描述的问题，已在合回的提交中修复：

1. **lint 配置被误归入「配置变更」**：`scripts/lib/release-inspect.mjs` 的通用扩展名归类规则把未声明 atb-lintest 项目的 `.atb-lintest.yml` / `.swiftlint.yml` 也按 YAML 归入配置变更。修复见提交 `654e92ab5`（fix，8 行新增）。
2. **旧白名单路径断言过期**：SC-13 旧预期把 `hooks/hooks.json` 与 `.claude-plugin/plugin.json` 排除在归类之外，与已确认的「按扩展名归入配置变更」规则冲突。修复见提交 `1de533751`（test，修订 release-diff-rules 用例预期）。
3. **随包技能文档残留完整条目编号**：`skills/atb-dev/core.md`、`skills/atb-req/SKILL.md`、`skills/atb-req/closeout.md` 正文留有完整单号，与打包门禁（BUG-20261217-006 引入的扫描）冲突。修复见提交 `439ae64af`（doc，改用通用描述）。

三个提交均属于 BUG-20261218-007 的收口提交，已包含在本条目工作区的基线中；本条目无需新的代码改动，只做复跑验收与归因留痕。

## 方案

不新写代码：在当前基线复跑 README 指定的四条关联用例（SC-07、SC-13、SC-01、SC-PACK-01）与项目 lint，确认全绿、lint 零错误零警告后上报。沿用现有 lint 规则与 ESLint 配置，不改用例、不改 lint 规则换取通过。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
