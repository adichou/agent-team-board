---
name: atb-dev
description: 按已确认的规格和用例开发需求或修复 Bug：功能开发、Bug 修复、按 TDD 实现与跑绿时使用；保持 UI 样式一致和文档易读，不删改已确认用例或 lint 规则换取通过。项目引入 litenvi 后按 v2 只跑 lint 与本单关联用例；未引入按 v1 先写用例跑红再实现。
---

这是宿主插件注册的壳入口：技能正文统一放在项目的看板运行时目录里，随 atb 命令刷新，插件包内不重复维护正文。

读取 `agent-team-board/runtime/skills/atb-dev/SKILL.md` 并按其执行（项目根相对路径；配套文档 core.md、v1.md、v2.md、tech/ 在同一目录下按技能路由读取）。

项目里还没有这个文件时，先在项目根执行 `atb init` 初始化看板（或执行任一会刷新运行时技能的命令，如 `atb loop prompt`），生成 `agent-team-board/runtime/skills/` 后重新读取——这是「运行时技能尚未复制」的正常状态，不是插件安装损坏。
