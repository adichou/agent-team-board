# 测试报告 — BUG-20261205-005 定时测试失败：SC-SITE-I18N-01 顶栏切换往返

- 时间：2026-12-06T01:07:47.999Z
- 执行者：sess_subagent_agent_32ed9b65-e512-4f2b-a5fd-eda04897141b
- 测试框架：node:test（litenvi-node + Playwright 页面黑盒）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005
- 上报时工作区 HEAD：074152ea4d988b2c5d565d5cbc077f3ca44876b9

复工收口：业务修复（i_parseTapFailures 新增 f_collectBlockScalar 收集 error:/message: 块标量缩进断言正文）与分析轮用例 API 修订（assert.notMatch 改 doesNotMatch，语义不变）均已保留并复核。本单用例 SC-BUG-20261205-005-01 绿（message 与自动 Bug README 含断言正文、无 |- 占位）；护栏 SC-B8-10/11 与关联解析用例（SC-CR、SC-BUG6-06、SC-TR）共 17 例全绿；改动文件 eslint --max-warnings 0 通过，全仓 lint 通过。归因：TAP 逐行解析出自 REQ-20261030-001，location:/error: 单行兼容出自 REQ-20261201-009 未覆盖块标量。全量 npm test 中 SC-REQ-VISUAL-02/06 为 dev 既有失败（主仓复现一致），与本单无关，未删改。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T01:07:55.193Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005 · 074152ea4d988b2c5d565d5cbc077f3ca44876b9 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T01:09:02.584Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005 · 074152ea4d988b2c5d565d5cbc077f3ca44876b9 · `node --test --test-name-pattern ^(?:SC-BUG-20261205-005-01 失败记录保留原始断言信息)$ scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261205-005-01 失败记录保留原始断言信息
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T01:09:03.966Z · /Users/adichou/Documents/src/agent-team-board · 14142811d6106789c65a50f42b3a861f681bb80b · `node --test --test-name-pattern ^(?:SC-BUG-20261205-005-01 失败记录保留原始断言信息)$ scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261205-005-01 失败记录保留原始断言信息
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-005/1796519275097-a3ebc446`。
