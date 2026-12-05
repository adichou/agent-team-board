# 测试报告 — REQ-20261204-005 待测试需求支持直接退回已接受

- 时间：2026-12-05T15:40:25.044Z
- 执行者：zcode-loop-w11
- 测试框架：node:test + @playwright/test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-005
- 上报时工作区 HEAD：d9657dea500b74025b13e32bbe8e3a1b2de6c7ff

本单 10 用例全绿（bin 7：SC-01~07 退回清理/完善重排/无工作区/hold与确认防呆/挂起作废/未上报拒绝；UI 3：SC-08~10 按钮流转/禁用态/失败toast）；受影响既有用例同绿（transitions 17、i18n 4、confirm 20、test-done 18）；ESLint 0 错误。状态机新增待测试→已接受人工边+清理，CLI/服务端共用停放通道，界面三按钮+中英文同步。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T15:40:57.049Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-005 · d9657dea500b74025b13e32bbe8e3a1b2de6c7ff · `npm run lint` · 通过（退出码 0）
- 2026-12-05T15:42:09.912Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-005 · d9657dea500b74025b13e32bbe8e3a1b2de6c7ff · `node --test --test-name-pattern ^(?:SC-01 待测试条目一步退回已接受并完成清理|SC-02 退回后重新排进分析队列|SC-03 无工作区条目退回不受影响|SC-04 待人工决策中拒绝退回|SC-05 未作答分析确认记录拒绝退回|SC-06 提交挂起随退回作废且现场保留|SC-07 开发中未上报条目拒绝直退)$ scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 待测试条目一步退回已接受并完成清理
ok 2 - SC-02 退回后重新排进分析队列
ok 3 - SC-03 无工作区条目退回不受影响
ok 4 - SC-04 待人工决策中拒绝退回
ok 5 - SC-05 未作答分析确认记录拒绝退回
ok 6 - SC-06 提交挂起随退回作废且现场保留
ok 7 - SC-07 开发中未上报条目拒绝直退
````

- 2026-12-05T15:42:10.385Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-005 · d9657dea500b74025b13e32bbe8e3a1b2de6c7ff · `node --test --test-name-pattern ^(?:SC-08 待测试详情显示退回已接受按钮且点击流转成功|SC-09 待人工决策中退回按钮禁用|SC-10 未作答分析确认时点击提示错误)$ scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 待测试详情显示退回已接受按钮且点击流转成功
ok 2 - SC-09 待人工决策中退回按钮禁用
ok 3 - SC-10 未作答分析确认时点击提示错误
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T15:42:12.823Z · /Users/adichou/Documents/src/agent-team-board · aaea8fcdade33174576de7a25f63dd44834b854b · `node --test --test-name-pattern ^(?:SC-01 待测试条目一步退回已接受并完成清理|SC-02 退回后重新排进分析队列|SC-03 无工作区条目退回不受影响|SC-04 待人工决策中拒绝退回|SC-05 未作答分析确认记录拒绝退回|SC-06 提交挂起随退回作废且现场保留|SC-07 开发中未上报条目拒绝直退)$ scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 待测试条目一步退回已接受并完成清理
ok 2 - SC-02 退回后重新排进分析队列
ok 3 - SC-03 无工作区条目退回不受影响
ok 4 - SC-04 待人工决策中拒绝退回
ok 5 - SC-05 未作答分析确认记录拒绝退回
ok 6 - SC-06 提交挂起随退回作废且现场保留
ok 7 - SC-07 开发中未上报条目拒绝直退
````

- 2026-12-05T15:42:13.168Z · /Users/adichou/Documents/src/agent-team-board · aaea8fcdade33174576de7a25f63dd44834b854b · `node --test --test-name-pattern ^(?:SC-08 待测试详情显示退回已接受按钮且点击流转成功|SC-09 待人工决策中退回按钮禁用|SC-10 未作答分析确认时点击提示错误)$ scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 待测试详情显示退回已接受按钮且点击流转成功
ok 2 - SC-09 待人工决策中退回按钮禁用
ok 3 - SC-10 未作答分析确认时点击提示错误
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261204-005/1796485256971-92847731`。
