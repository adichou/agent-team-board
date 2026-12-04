# 测试报告 — BUG-20261204-004 已合回条目的修复进不了 dev 时无法再认领：残留清理记录没有清除入口（自举死锁），BUG-20261203-006 被卡住

- 时间：2026-12-04T12:36:27.029Z
- 执行者：BUG-20261204-004-r2
- 测试框架：node:test + Playwright(lite-browser)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-004
- 上报时工作区 HEAD：0144b32a6e88ad9dd85eeec79a234c4431674c1e

第二轮收尾：功能实现于第一轮完成（9 文件，停放提交 74f21645 保留工作区），分析轮修订 SC-12 用例补 await（doc f90a6ec）。本轮手工认领复工复用原工作区，复验 14/14 用例全绿（bin/agent 10 条 + UI 4 条，含修复后 SC-12），npm run lint 通过，未改动任何文件。引入来源：BUG-20261129-008 引入 --at-current 重试入口并明确留着待清理记录时认领被拒，但未覆盖已合回条目的清理记录没有解除入口的自举死锁场景。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T12:36:27.356Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-004 · 0144b32a6e88ad9dd85eeec79a234c4431674c1e · `npm run lint` · 通过（退出码 0）
- 2026-12-04T12:37:41.857Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-004 · 0144b32a6e88ad9dd85eeec79a234c4431674c1e · `node --test --test-name-pattern ^(?:SC-01 人工解除清理记录后工作区与分支保留且留痕可查|SC-02 解除原因为空时拒绝且现场不变|SC-03 收口处理进行中时拒绝解除，结束后可解除并输出结果对象|SC-04 解除后可以重新认领并复用原工作区|SC-05 解除后重新开发并上报，修复经正常收口进入 dev|SC-06 解除不绕过待人工确认提交|SC-07 Agent 执行解除命令被守卫拦截，人工可解除|SC-08 Agent 经 HTTP 调用解除接口被守卫拦截|SC-09 认领被拒与复验失败的提示都指向解除入口|SC-10 已合回待清理的工作区不再被停放)$ scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 人工解除清理记录后工作区与分支保留且留痕可查
ok 2 - SC-02 解除原因为空时拒绝且现场不变
ok 3 - SC-03 收口处理进行中时拒绝解除，结束后可解除并输出结果对象
ok 4 - SC-04 解除后可以重新认领并复用原工作区
ok 5 - SC-05 解除后重新开发并上报，修复经正常收口进入 dev
ok 6 - SC-06 解除不绕过待人工确认提交
ok 7 - SC-07 Agent 执行解除命令被守卫拦截，人工可解除
ok 8 - SC-08 Agent 经 HTTP 调用解除接口被守卫拦截
ok 9 - SC-09 认领被拒与复验失败的提示都指向解除入口
ok 10 - SC-10 已合回待清理的工作区不再被停放
````

- 2026-12-04T12:37:43.358Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-004 · 0144b32a6e88ad9dd85eeec79a234c4431674c1e · `node --test --test-name-pattern ^(?:SC-11 看板详情经「解除清理记录」解除并保留工作区|SC-12 看板解除失败时保留原因并可重试|SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口|SC-14 英文界面下解除入口、确认框与提示均为英文)$ scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-11 看板详情经「解除清理记录」解除并保留工作区
ok 2 - SC-12 看板解除失败时保留原因并可重试
ok 3 - SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口
ok 4 - SC-14 英文界面下解除入口、确认框与提示均为英文
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T12:37:55.933Z · /Users/adichou/Documents/src/agent-team-board · 9bf712e060fded1676ebb206a6b2a5f9c91e2057 · `node --test --test-name-pattern ^(?:SC-01 人工解除清理记录后工作区与分支保留且留痕可查|SC-02 解除原因为空时拒绝且现场不变|SC-03 收口处理进行中时拒绝解除，结束后可解除并输出结果对象|SC-04 解除后可以重新认领并复用原工作区|SC-05 解除后重新开发并上报，修复经正常收口进入 dev|SC-06 解除不绕过待人工确认提交|SC-07 Agent 执行解除命令被守卫拦截，人工可解除|SC-08 Agent 经 HTTP 调用解除接口被守卫拦截|SC-09 认领被拒与复验失败的提示都指向解除入口|SC-10 已合回待清理的工作区不再被停放)$ scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 人工解除清理记录后工作区与分支保留且留痕可查
ok 2 - SC-02 解除原因为空时拒绝且现场不变
ok 3 - SC-03 收口处理进行中时拒绝解除，结束后可解除并输出结果对象
ok 4 - SC-04 解除后可以重新认领并复用原工作区
ok 5 - SC-05 解除后重新开发并上报，修复经正常收口进入 dev
ok 6 - SC-06 解除不绕过待人工确认提交
ok 7 - SC-07 Agent 执行解除命令被守卫拦截，人工可解除
ok 8 - SC-08 Agent 经 HTTP 调用解除接口被守卫拦截
ok 9 - SC-09 认领被拒与复验失败的提示都指向解除入口
ok 10 - SC-10 已合回待清理的工作区不再被停放
````

- 2026-12-04T12:37:56.776Z · /Users/adichou/Documents/src/agent-team-board · 9bf712e060fded1676ebb206a6b2a5f9c91e2057 · `node --test --test-name-pattern ^(?:SC-11 看板详情经「解除清理记录」解除并保留工作区|SC-12 看板解除失败时保留原因并可重试|SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口|SC-14 英文界面下解除入口、确认框与提示均为英文)$ scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-11 看板详情经「解除清理记录」解除并保留工作区
ok 2 - SC-12 看板解除失败时保留原因并可重试
ok 3 - SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口
ok 4 - SC-14 英文界面下解除入口、确认框与提示均为英文
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-004/1796387787220-51d7b8a1`。
