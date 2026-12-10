# BUG-20261211-003 已移出项目的看板仍可打开，但代码检视等接口报「项目未注册」

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-10T22:47:15.270Z

## 现象

问题现象：项目被移出项目列表（注册表 ~/.agent-team-board/projects.json 中从 projects 移到 removed）后，旧标签页或带 ?project= 的深链仍能打开看板，条目列表、状态、报告摘要都正常显示。但在该页面点「代码检视」会弹出「生成失败：项目未注册：<项目路径>」。实测于 agent-team-board 自身被移出时，条目 REQ-20261210-002，页面处于待测试且已合入。

原因：服务端有两套解析 ?project= 的口径，宽严不一。
1. 宽口径 f_resolveProject（scripts/server.mjs）：已移出项目的数据仍可读，只是不再自动登记（REQ-20260910-005 的设计，目的是让过期深链按现状展示、不悄悄恢复注册）。看板大部分接口走这一套。
2. 严口径 f_resolveRegisteredProject（scripts/lib/testing-routes.mjs）：只认注册表 projects 清单，不在其中就抛「项目未注册」。scripts/lib/case-routes.mjs 与 scripts/lib/demo-embed-routes.mjs 里有同样写法的另一份实现。
结果是同一个页面处于「半可用」状态：能看不能操作，且用户看不出原因。

受影响接口（同一页面下会报同样的错）：/api/testing/report、/api/testing/evidence、/api/testing/case-source、case-run、case-coverage、case-report、/api/development-testing/settings 保存与 /api/development-testing/validate、/api/item/:id/demo-embed/:name。

复现步骤：
1. 在「管理项目」里把某项目移出项目列表（目录保留）。
2. 用带 ?project=<该项目路径> 的地址打开看板，或用移出前就打开的旧标签页。
3. 打开一个处于开发中或待测试的条目，点「代码检视」。
4. 弹出「生成失败：项目未注册：<项目路径>」。

预期行为（修复方向待人工确认，二选一）：
A. 严口径也放行已移出项目，与看板「仍可读」一致；操作照常执行，且不把项目写回注册表。
B. 看板对已移出项目一律拒绝，页面给出明确提示并引导去「管理项目」重新导入；不再出现半可用页面。
无论选哪个方向，都应满足：同一个项目在看板上的可读与可操作口径一致；两套解析只保留一份实现（三处重复代码收敛）；失败时提示能说明「该项目已被移出，请重新导入」而不是只说「项目未注册」；被拒或放行的请求都不改动注册表。
需补用例：注册表 removed 中含某项目时，看板读取与代码检视、用例执行、演示嵌入接口的行为一致，且注册表内容前后不变。

## 复现步骤

1.

## 期望行为
