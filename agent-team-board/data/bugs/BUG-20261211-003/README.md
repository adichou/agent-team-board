# BUG-20261211-003 已移出项目的看板仍可打开，但代码检视等接口报「项目未注册」

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-10T22:47:15.270Z

## 现象

问题现象：项目被移出项目列表（注册表 ~/.agent-team-board/projects.json 中从 projects 移到 removed）后，旧标签页或带 ?project= 的深链仍能打开看板，条目列表、状态、报告摘要都正常显示。但在该页面点「代码检视」会弹出「生成失败：项目未注册：<项目路径>」。实测于 agent-team-board 自身被移出时，条目 REQ-20261210-002，页面处于待测试且已合入。

原因：服务端有两套解析 ?project= 的口径，宽严不一。
1. 宽口径 f_resolveProject（scripts/server.mjs）：已移出项目的数据仍可读，只是不再自动登记（REQ-20260910-005 当时的设计，目的是让过期深链按现状展示、不悄悄恢复注册）。看板大部分接口走这一套。
2. 严口径 f_resolveRegisteredProject（scripts/lib/testing-routes.mjs）：只认注册表 projects 清单，不在其中就抛「项目未注册」。scripts/lib/case-routes.mjs 与 scripts/lib/demo-embed-routes.mjs 里有同样写法的另一份实现。
结果是同一个页面处于「半可用」状态：能看不能操作，且用户看不出原因。

受影响接口：严口径一侧为 /api/testing/report、/api/testing/evidence、/api/testing/case-source、case-run、case-coverage、case-report、/api/development-testing/settings 保存与 /api/development-testing/validate、/api/item/:id/demo-embed/:name；修复后宽口径一侧的全部数据接口同样要对已移出项目拒绝。

复现步骤：
1. 在「管理项目」里把某项目移出项目列表（目录保留）。
2. 用带 ?project=<该项目路径> 的地址打开看板，或用移出前就打开的旧标签页。
3. 打开一个处于开发中或待测试的条目，点「代码检视」。
4. 弹出「生成失败：项目未注册：<项目路径>」。

修复方向（人工已确认，2026-12-11）：已移出项目一律拒绝。不再采用「过期深链仍可读」的宽口径，也考虑过但未采用的方案是不让严口径放行。

预期行为：
EXPECT-01 看板对已移出项目整体拒绝：带 ?project= 指向注册表 removed 清单中项目的数据接口统一返回错误（含原先走宽口径的看板数据接口），不再返回条目、状态或报告内容；错误信息说明该项目已被移出项目列表，需要到「管理项目」重新导入。按 ?project= 读取被拒时不把项目写回注册表。
EXPECT-02 页面给出明确提示并引导恢复：页面不再显示半可用的看板内容，而是显示「该项目已被移出，请重新导入」的提示和前往「管理项目」的入口；用户在「管理项目」里重新导入该项目后，刷新页面即恢复正常，数据与移出前一致（移出本来就不删除磁盘数据）。
EXPECT-03 两种口径收敛为一份实现：f_resolveProject、f_resolveRegisteredProject 及 case-routes、demo-embed-routes 里的重复判断合并为一套判定，避免以后再出现一处放行一处拒绝。项目仍在 projects 清单中时，现有行为不变。
EXPECT-04 不带 ?project= 的默认项目解析不受影响：注册表 projects 非空时默认项目仍取第一项；对已移出项目读取失败时不得自动把它重新播种回注册表。

需注意的连带影响：REQ-20260910-005 规定的「过期深链按现状展示、不提示恢复注册」将被本单改为「明确拒绝并提示重新导入」，实现时需同步更新该条目相关说明。

需补用例：注册表 removed 中含某项目时，看板数据接口、代码检视、用例执行、演示嵌入接口统一拒绝且提示含「移出」与「重新导入」；页面显示提示与入口；注册表内容前后不变；重新导入后刷新恢复正常。

## 复现步骤

1.

## 期望行为
