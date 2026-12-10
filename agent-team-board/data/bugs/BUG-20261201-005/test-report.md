# 测试报告 — BUG-20261201-005 代码检视页的测试用例变更行不显示详情按钮，页面只读了聚合数据而没读逐笔数据

- 时间：2026-12-01T15:44:00.570Z
- 执行者：zcode-dev-loop-1201
- 测试框架：node:test + playwright（lite 链黑盒：真实页面 + 生产前后端）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-005
- 上报时工作区 HEAD：16ffd05e9de716dfc2774f5990a57d9be48233d0

代码检视页测试用例变更行改读逐笔数据：修复 f_splitOf 对测试行「开发基线可用即沿用聚合」的特殊分支（聚合为空时报告有、页面没有），测试行计数与弹层改按逐笔（每笔提交里的每个测试文件各算一次），行尾恢复详情按钮；四类详情弹层统一为提交时间线左栏（无文件的提交也列出、默认只展开第一笔有文件的一笔）、测试行右栏保留用例明细+「代码变更（相对上一笔）」两分框；旧报告仍用聚合弹层不出错；落盘报告与右栏内容口径不变；随带修复上轮撤单停放在未完成合并现场的工作区（单点冲突按本单详情口径与 dev 摘要区 marks 映射并集解决）。lint 零诊断；SC-BUG-05-01/02/03 3 例绿、SC-ITEM-REPORT-01 与 per-commit 2+2 绿、回归 test-changes 6 与 case-count 6 绿、i18n 4 绿；test-change-details 6 红为 dev 既有失败（BUG-20261201-008 范围）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T15:44:01.195Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-005 · 16ffd05e9de716dfc2774f5990a57d9be48233d0 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T15:45:47.254Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-005 · 16ffd05e9de716dfc2774f5990a57d9be48233d0 · `node --test --test-name-pattern ^(?:SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情|SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数|SC-BUG-05-03 左栏按提交时间线列出全部提交)$ scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情
ok 2 - SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数
ok 3 - SC-BUG-05-03 左栏按提交时间线列出全部提交
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T15:45:58.276Z · /Users/adichou/Documents/src/agent-team-board · d9b19dc129cd7c8d9db551503dc62eef1d4f7b88 · `node --test --test-name-pattern ^(?:SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情|SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数|SC-BUG-05-03 左栏按提交时间线列出全部提交)$ scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情
ok 2 - SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数
ok 3 - SC-BUG-05-03 左栏按提交时间线列出全部提交
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-005/1796139840977-06dd3a1b`。
