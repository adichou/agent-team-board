# 测试报告 — BUG-20261205-005 定时测试失败：SC-SITE-I18N-01 顶栏切换往返

- 时间：2026-12-06T11:46:15.499Z
- 执行者：sess_46f53ced-3c13-4d51-9843-6a64f58d1c55
- 测试框架：node:test（Node 内置测试运行器）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005
- 上报时工作区 HEAD：04b1df6fd326956e31b4d038e676b4bfd5e99887

复工核验全绿：变体文件 4/4 绿（含 SC-05）、SC-01 文件绿、cron-tasks.mjs 与测试文件 eslint --max-warnings 0 通过（退出码均 0）；第 263 行正则 m 标志修订与 f_collectBlockScalar 最小缩进两遍扫描修复均在位。本单经历：实施上报后 QA 退回（SC-05 红）→ 实证业务修复有效、按用例缺陷交回分析修订（run-20261206-193541-2dc2，第 263 行补 m 标志）→ 复工核验全绿上报。引入来源沿 design.md：解析逻辑出自 REQ-20261030-001，REQ-20261201-009 单行兼容未覆盖块标量；界面现象作 BUG-20261205-004 补充证据，README 头部引入来源行已按此补齐。遗留：折叠块标量 >/->- 是否纳入规格待人工确认；main 提 Bug 入口未补块标量用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T11:46:21.015Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005 · 04b1df6fd326956e31b4d038e676b4bfd5e99887 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T11:47:41.465Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005 · 04b1df6fd326956e31b4d038e676b4bfd5e99887 · `node --test --test-name-pattern ^(?:SC-BUG-20261205-005-01 失败记录保留原始断言信息)$ scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261205-005-01 失败记录保留原始断言信息
````

- 2026-12-06T11:47:42.744Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-005 · 04b1df6fd326956e31b4d038e676b4bfd5e99887 · `node --test --test-name-pattern ^(?:SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文|SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断|SC-BUG-20261205-005-04 空块体不留下标记也不编造内容|SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失)$ scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文
ok 2 - SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断
ok 3 - SC-BUG-20261205-005-04 空块体不留下标记也不编造内容
ok 4 - SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T11:47:44.536Z · /Users/adichou/Documents/src/agent-team-board · 1ffd10785e8b1aaae7426745ee8a04e890302680 · `node --test --test-name-pattern ^(?:SC-BUG-20261205-005-01 失败记录保留原始断言信息)$ scripts/tests/ui/tasks/cron-failure-message-bug-20261205-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261205-005-01 失败记录保留原始断言信息
````

- 2026-12-06T11:47:45.564Z · /Users/adichou/Documents/src/agent-team-board · 1ffd10785e8b1aaae7426745ee8a04e890302680 · `node --test --test-name-pattern ^(?:SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文|SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断|SC-BUG-20261205-005-04 空块体不留下标记也不编造内容|SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失)$ scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文
ok 2 - SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断
ok 3 - SC-BUG-20261205-005-04 空块体不留下标记也不编造内容
ok 4 - SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-005/1796557580931-55cfa44a`。
