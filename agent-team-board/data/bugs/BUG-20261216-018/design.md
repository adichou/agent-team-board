# 设计 — BUG-20261216-018 清单对比：配置变更漏列 .codex-plugin/plugin.json，产品文档漏列 API-bin*.md 与 plugin/skills 文档

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（该需求实现版本计划「清单对比」页签，新增 scripts/lib/release-inspect.mjs；当时的白名单只枚举了 .claude-plugin 与 .zcode-plugin 的插件清单，技能文档只按根目录 skills/ 匹配——本仓库后来把随插件分发的技能文档放在 plugin/skills/ 下并新增 .codex-plugin 宿主清单，白名单没有跟上。单号经 `atb show REQ-20261215-004` 核验真实存在，状态已合入。）

## 根因分析

scripts/lib/release-inspect.mjs 的清单对比按「配置变更 / 公开接口变更 / 产品文档变更」三类白名单归类路径（f_classifyPath → f_isConfigPath / f_isApiPath / f_isDocsPath）：

1. **f_isConfigPath 是固定路径枚举**：只含 package.json、锁文件、.mcp.json、hooks/hooks.json 与 .claude-plugin、.zcode-plugin 两个宿主的 plugin.json / marketplace.json，缺 `.codex-plugin/plugin.json`。本仓库 dev 相对 main 确有该文件差异（SPEC-18 明确「各插件清单」都属配置变更），于是被归为 null 不列入。
2. **f_isDocsPath 的技能文档只认根目录 `skills/` 前缀**：本仓库随插件分发的技能文档在 `plugin/skills/` 下，前缀不匹配，同样被归为 null 不列入（main 与 dev 之间 plugin/skills/atb-dev、atb-refine、atb-req 的 SKILL.md 均有真实差异）。
3. **API-bin*.md 属公开接口分组**：核实 f_isApiPath 的正则 `/^API[^/]*\.md$/i` 已覆盖根目录 API-bin.md 与 API-bin_en.md，这类文档有差异时会列入「公开接口变更」，与 SPEC-18「接口文档归公开接口变更」一致——README 现象里「不在白名单内」指的是产品文档白名单，功能上并不丢行，不需要改代码，用例固定该行为即可。

## 方案

小改动，只放宽两处白名单，不引入新依赖（开源选型：不涉及，纯既有代码白名单修补，未使用开源库故不建 licenses.md）：

1. f_isConfigPath 数组追加 `'.codex-plugin/plugin.json'`（.codex-plugin 目录现只有 plugin.json，无 marketplace.json，不预加不存在的条目）。
2. f_isDocsPath 追加 `p.startsWith('plugin/skills/')`，保留既有根目录发布文档正则与 `skills/` 前缀（根目录技能文档仍在产品文档组）。
3. API*.md 维持 f_isApiPath 归公开接口组，不改。

配套：新增黑盒用例三个（release-diff-bug-20261216-018.test.mjs，沿用 REQ-20261215-004 的 lite 装配写法），分别固定 .codex-plugin 清单入配置组、plugin/skills 与根 skills 文档入产品文档组、根目录 API-bin 文档入公开接口组。

## 风险与边界

- 白名单只放宽不收紧：已有归类行为不变，不影响 REQ-20261215-004 既有两个用例。
- f_classifyPath 顺序为 config → api → docs，plugin/skills/ 下的 SKILL.md 不会与 api 组冲突（API 正则只匹配根目录 API*.md）。
- 若未来 .codex-plugin 目录新增 marketplace.json 或其他宿主清单，需再把路径加进 f_isConfigPath（本次不预加）。
