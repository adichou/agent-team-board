# BUG-20261210-001 待人工确认提交面板点「确认并继续」经常报「请求超时（60 秒无响应）」：合回重试在服务线程里同步跑 lint 卡住整个看板；另 package-lock.json 未随依赖入库导致合回必然失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261202-007（收口复验异步化漏改合回前验证与合回后复验同步版；更早前提 REQ-20261125-005 确认并继续改为工作区合回；问题 B 由提交 3dd44712 / REQ-20261126-001 发布态切换未完成重装引入）
- 创建：2026-12-10T02:43:06.834Z

## 现象

## 问题现象
看板「任务」页的待人工确认提交面板，点「确认并继续」后经常提示「确认失败：请求超时（60 秒无响应）（可重试）」。现场条目：REQ-20261106-003、REQ-20261202-002。

已核实的事实（2026-12-10）：
1. 超时不是真正的失败原因。服务端其实把任务跑完了，结论写在任务账本里，点「重新核验」才能看到真实原因。服务运行日志 agent-team-board/runtime/logs/perf.log 里，10:30 与 10:33 两次点击各有一条 84–85 秒的服务阻塞记录和一条 npm run lint 约 85 秒的记录，与两次超时一一对应；前一天 BUG-20261209-006 的同一接口卡了 321 秒。
2. 真实失败原因是「合回失败：看板目录或目标分支检出目录里有会冲突的未提交改动（package-lock.json）」，重试无效。

原因定位：
- 接口 POST /api/confirms/:id/continue 本应立即返回任务句柄、后台执行（scripts/server.mjs 的 f_startConfirmTask）。但后台任务在第一个 await 之前调用同步的合回函数 i_mergeBack（scripts/lib/confirm-store.mjs:735），它在 scripts/lib/worktree.mjs:1458 用同步版的 i_runCloseoutChecks，经 spawnSync 跑 npm run lint（scripts/lib/worktree-verification.mjs:110）。lint 期间 Node 事件循环被占住：响应发不出去，超过前端 60 秒硬超时（scripts/web/actions/confirms.mjs:64），看板其它请求也一起卡住。异步版 i_runCloseoutChecksAsync 已存在，BUG-20261202-007 只把「在当前 dev 上重新复验」路径改了过去，这条路径和 scripts/lib/worktree.mjs:1033 漏了。
- 锁文件变脏的来源（已更正，初版登记写错为提交 773f78ea）：本仓库 package.json 已是发布态写法 litenvi-node 0.1.0，但 dev 上的 package-lock.json（最后一次提交 3dd44712，11-28 03:38）里仍保留本地链接条目 ../litenvi-node。同级目录的 litenvi-node 仓库在 11-28 11:04 的提交 26fb8fc 新增了 diff、ignore、minimatch 三个依赖。此后本仓库每次 npm install（收口流程自带「依赖安装」步骤）都会按同级目录的最新清单把这 3 行补写进锁文件，没人提交过，于是它反复变脏，合回的「会冲突的未提交改动」检查必然命中。锁文件为何残留本地链接条目（与 package.json 登记的「发布态锁内不应有本地链接」不符）尚未查明。

## 复现步骤
1. 有一个工作区运行的条目处于「待人工确认提交」（例如 REQ-20261106-003）。
2. 打开「任务」页，点该条目的「查看并确认」，再点「确认并继续」。
3. 等待约 60 秒：面板出现「确认失败：请求超时（60 秒无响应）（可重试）」；期间看板其它页面也无响应。
4. 点「重新核验」：看到任务其实已结束，真实原因是 package-lock.json 未提交改动导致合回失败。
5. 再次点「确认并继续」，重复第 3 步。

## 预期行为
- EXPECT-01 「确认并继续」立即返回任务句柄，面板进入进度态；合回前验证（lint 与关联用例）在后台执行，期间看板其它请求正常响应，最终结论经轮询回填。
- EXPECT-02 i_mergeBack 的其余调用方（scripts/lib/batch.mjs:610、:773，scripts/lib/manual-closeout.mjs:66、:151，scripts/lib/test-store.mjs:1131）同样不在服务事件循环上同步跑 lint 和测试。
- EXPECT-03 package-lock.json 与 package.json 一致且已入库：发布态下锁内不含本地链接条目；npm install 后锁文件不再变脏，合回不再因它失败。
- EXPECT-04 合回确实失败时，面板显示真实原因（如会冲突的未提交改动），不显示请求超时。

## 问题现象
看板「任务」页的待人工确认提交面板，点「确认并继续」后经常提示「确认失败：请求超时（60 秒无响应）（可重试）」。现场条目：REQ-20261106-003、REQ-20261202-002。

已核实的事实（2026-12-10）：
1. 超时不是真正的失败原因。服务端其实把任务跑完了，结论写在任务账本里，点「重新核验」才能看到真实原因。服务运行日志 agent-team-board/runtime/logs/perf.log 里，10:30 与 10:33 两次点击各有一条 84–85 秒的服务阻塞记录和一条 npm run lint 约 85 秒的记录，与两次超时一一对应；前一天 BUG-20261209-006 的同一接口卡了 321 秒。
2. 真实失败原因是「合回失败：看板目录或目标分支检出目录里有会冲突的未提交改动（package-lock.json）」，重试无效。

原因定位：
- 接口 POST /api/confirms/:id/continue 本应立即返回任务句柄、后台执行（scripts/server.mjs 的 f_startConfirmTask）。但后台任务在第一个 await 之前调用同步的合回函数 i_mergeBack（scripts/lib/confirm-store.mjs:735），它在 scripts/lib/worktree.mjs:1458 用同步版的 i_runCloseoutChecks，经 spawnSync 跑 npm run lint（scripts/lib/worktree-verification.mjs:110）。lint 期间 Node 事件循环被占住：响应发不出去，超过前端 60 秒硬超时（scripts/web/actions/confirms.mjs:64），看板其它请求也一起卡住。异步版 i_runCloseoutChecksAsync 已存在，BUG-20261202-007 只把「在当前 dev 上重新复验」路径改了过去，这条路径和 scripts/lib/worktree.mjs:1033 漏了。
- 提交 773f78ea（BUG-20261204-005）给 package.json 加了 diff、ignore、minimatch 三个依赖，但没有一起提交 package-lock.json。之后任何一次 npm install（收口流程自带「依赖安装」步骤）都会把锁文件改写（多出 3 行），合回的「会冲突的未提交改动」检查必然命中。

## 复现步骤
1. 有一个工作区运行的条目处于「待人工确认提交」（例如 REQ-20261106-003）。
2. 打开「任务」页，点该条目的「查看并确认」，再点「确认并继续」。
3. 等待约 60 秒：面板出现「确认失败：请求超时（60 秒无响应）（可重试）」；期间看板其它页面也无响应。
4. 点「重新核验」：看到任务其实已结束，真实原因是 package-lock.json 未提交改动导致合回失败。
5. 再次点「确认并继续」，重复第 3 步。

## 预期行为
- EXPECT-01 「确认并继续」立即返回任务句柄，面板进入进度态；合回前验证（lint 与关联用例）在后台执行，期间看板其它请求正常响应，最终结论经轮询回填。
- EXPECT-02 i_mergeBack 的其余调用方（scripts/lib/batch.mjs:610、:773，scripts/lib/manual-closeout.mjs:66、:151，scripts/lib/test-store.mjs:1131）同样不在服务事件循环上同步跑 lint 和测试。
- EXPECT-03 package-lock.json 与 package.json 的依赖一致并已入库，npm install 后锁文件不再变脏，合回不再因它失败。
- EXPECT-04 合回确实失败时，面板显示真实原因（如会冲突的未提交改动），不显示请求超时。

## 复现步骤

1.

## 期望行为
