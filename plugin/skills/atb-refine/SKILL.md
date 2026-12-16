---
name: atb-refine
description: 分析需求或 Bug 并补全条目文档与测试用例：需求分析、写用例、完善条目说明、推导用例影响、登记红灯用例时使用；需求按背景、痛点、规格组织，Bug 按问题现象、复现步骤、预期行为组织。项目引入 litenvi 后按 v2 产出红灯用例并登记；未引入按 v1 只补条目文档。不用于实现业务功能。
---

这是宿主插件注册的壳入口：技能正文统一放在项目的看板运行时目录里，随 atb 命令刷新，插件包内不重复维护正文。

读取 `agent-team-board/runtime/skills/atb-refine/SKILL.md` 并按其执行（项目根相对路径；配套文档 core.md、v1.md、v2.md、tech/ 在同一目录下按技能路由读取）。

项目里还没有这个文件时，先在项目根执行 `atb init` 初始化看板（或执行任一会刷新运行时技能的命令，如 `atb loop prompt`），生成 `agent-team-board/runtime/skills/` 后重新读取——这是「运行时技能尚未复制」的正常状态，不是插件安装损坏。
