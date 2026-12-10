# BUG-20261211-002 beta 模式看板的项目下拉列表仍显示普通项目，列表未按运行模式过滤

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-10T22:44:21.763Z

## 现象

问题现象：在源码启动的 beta 看板（端口 7777）里，顶栏项目下拉框列出了注册表中的全部项目（如 cam-media-man、atb-eslint-plugin、litenvi-node），而 beta 模式按规定只支持 agent-team-board 项目。选中普通项目后页面空白并报 400（实测 /api/board?project=… 返回「beta 模式仅支持 agent-team-board 项目」），即列表给出了点了必失败的选项。

原因：beta 与默认模式共用同一份项目注册表（~/.agent-team-board/projects.json）。/api/health 的 projects 字段在 scripts/server.mjs 中原样返回 f_loadRegistry().projects，没有按模式过滤。模式闸门 f_assertProjectAllowedByMode 只挂在导入、初始化和 ?project= 深链三个入口上。

引入来源：REQ-20261206-002 的规格 SC-04 把「beta 模式项目仅限 agent-team-board」的入口限定为导入、初始化、深链，漏了「项目列表下发」这个入口；用例也只断言请求被拒，没有断言列表内容。且该用例使用只含允许项目的独立注册表，掩盖了共用注册表下的真实情况。

预期行为：beta 模式下 /api/health 的 projects 只返回项目根 package.json 的 name 为 agent-team-board 的项目，下拉框不再出现普通项目；默认模式反向不列出 agent-team-board 项目（待人工确认是否纳入本单）。列表过滤不得改动注册表文件本身。需补用例：注册表同时含普通项目与 agent-team-board 项目时，两种模式的 /api/health projects 各自只含允许的项目。

## 复现步骤

1.

## 期望行为
