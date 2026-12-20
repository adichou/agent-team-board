# BUG-20261216-018 清单对比：配置变更漏列 .codex-plugin/plugin.json，产品文档漏列 API-bin*.md 与 plugin/skills 文档

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T08:38:30.721Z

## 现象

版本计划「清单对比」页签的配置变更分组只列出 .claude-plugin 与 .zcode-plugin 的 plugin.json，.codex-plugin/plugin.json 在 main 与 dev 之间确有差异却没有出现；产品文档变更分组按根目录 skills/ 匹配技能文档，而本仓库随插件分发的技能文档在 plugin/skills/ 下，这部分文档在 main 与 dev 之间的差异同样没有出现。原因是 scripts/lib/release-inspect.mjs 的 f_isConfigPath 白名单缺少 .codex-plugin/plugin.json，f_isDocsPath 不含 plugin/skills/。

（补充核对：根目录 API-bin*.md 接口文档不在产品文档白名单内，但 f_isApiPath 的公开接口白名单已含 API*.md，这类文档有改动时会列入「公开接口变更」分组，用例 SC-03 固定该行为。）

## 复现步骤

1. 在本仓库准备 main 与 dev 两个分支，dev 上相对 main 改动 .codex-plugin/plugin.json 与 plugin/skills/ 下的 SKILL.md（main 与 dev 之间当前就存在这两类真实差异）。
2. 打开 Status Board 版本计划页签，新建一个版本计划，切到「清单对比」。
3. 观察三个分组：配置变更里没有 .codex-plugin/plugin.json，产品文档变更里没有 plugin/skills/ 下的 SKILL.md。

## 期望行为

- 配置变更分组应列出各宿主插件清单的改动：.codex-plugin/plugin.json 与 .claude-plugin、.zcode-plugin 的 plugin.json 一样出现在配置变更里。
- 产品文档变更分组应列出随插件分发的技能文档：plugin/skills/ 下的 SKILL.md 改动（新增、修改、删除）与根目录 skills/ 文档一样出现在产品文档变更里。
- 根目录 API-bin*.md 接口文档有改动时出现在「公开接口变更」分组（公开接口白名单已覆盖，保持不变）。
