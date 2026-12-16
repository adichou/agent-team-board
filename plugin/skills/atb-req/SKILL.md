---
name: atb-req
description: Agent Team Board（atb）需求管理技能：用 /req 登记需求、/bug 提 bug、/dev 认领需求或 Bug 并开发上报、/board 打开 Status Board 看板时使用；提及 atb、agent-team-board、REQ-/BUG- 单号、「已计划」「待测试」，或让 AI 分析、AI 开发领取看板任务时也用它。
---

这是宿主插件注册的壳入口：技能正文统一放在项目的看板运行时目录里，随 atb 命令刷新，插件包内不重复维护正文。

读取 `agent-team-board/runtime/skills/atb-req/SKILL.md` 并按其执行（项目根相对路径；配套文档 closeout.md、batch.md 在同一目录下按技能路由读取）。

项目里还没有这个文件时，先在项目根执行 `atb init` 初始化看板（或执行任一会刷新运行时技能的命令，如 `atb loop prompt`），生成 `agent-team-board/runtime/skills/` 后重新读取——这是「运行时技能尚未复制」的正常状态，不是插件安装损坏。
