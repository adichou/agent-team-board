# BUG-20261215-012 发布写回版本号不更新插件清单 plugin.json：npm 包已是 2.0.1，ZCode 插件版本仍显示 2.0.0

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T00:25:08.301Z

## 现象

发布时「写回版本号并提交」只改 package.json 与 package-lock.json，三份插件清单（.zcode-plugin / .claude-plugin / .codex-plugin 下的 plugin.json）的 version 仍是 2.0.0（自 REQ-20261208-001 手工改为 2.0.0 后未变）。ZCode 以插件清单的 version 作为插件版本，于是 npm 上的包是 2.0.1、ZCode 里装好的插件仍标 2.0.0：插件管理里看不出有新版；以目录为源的本地市场重装后缓存目录名仍是 2.0.0（内容其实已是 2.0.1），版本标签与实际内容不符；按 Git / GitHub 源安装的市场则会因版本未变而不更新。

## 复现步骤

1.

## 期望行为
