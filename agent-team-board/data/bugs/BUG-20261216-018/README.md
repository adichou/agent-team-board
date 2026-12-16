# BUG-20261216-018 清单对比：配置变更漏列 .codex-plugin/plugin.json，产品文档漏列 API-bin*.md 与 plugin/skills 文档

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T08:38:30.721Z

## 现象

版本计划「清单对比」页签的配置变更分组只列出 .claude-plugin 与 .zcode-plugin 的 plugin.json，.codex-plugin/plugin.json 在 main 与 dev 之间确有差异却没有出现；产品文档变更分组按根目录 skills/ 匹配技能文档，而本仓库技能文档实际在 plugin/skills/ 下，根目录 API-bin*.md 接口文档也不在白名单内。原因是 scripts/lib/release-inspect.mjs 的 f_isConfigPath 白名单缺少 .codex-plugin/plugin.json，f_isDocsPath 不含 API*.md 与 plugin/skills/。

## 复现步骤

1.

## 期望行为
