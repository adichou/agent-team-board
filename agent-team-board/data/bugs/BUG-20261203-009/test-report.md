# 测试报告 — BUG-20261203-009 代码检视报告摘要「测试用例变更」行只显示文件数，容易被读成用例数，应同时显示用例数

- 时间：2026-12-03T12:18:52.934Z
- 执行者：zcode-dev-170-9
- 测试框架：Node 内置 test + Playwright 黑盒（litenvi）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-009
- 上报时工作区 HEAD：dbeb7aa487fbaf93807d5b401914f0237c606538

代码检视摘要「测试用例变更」行改为同时显示文件数与登记用例总数：基线可用或旧报告显示「文件新增/修改/删除」并按 testCases.total 追加「已登记用例共 T 条」，缺开发基线改显示「缺少开发基线，无法统计」；i18n.js 同步英文词条（静态 + EN_DYNAMIC 插值）。本单 3 例 + 修订既有 21 例全绿，i18n 护栏 7 例绿，改动文件 eslint --max-warnings 0 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T12:18:55.181Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-009 · dbeb7aa487fbaf93807d5b401914f0237c606538 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T12:19:59.739Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-009 · dbeb7aa487fbaf93807d5b401914f0237c606538 · `node --test --test-name-pattern ^(?:SC-01 基线可用时测试行显示文件数与登记用例总数|SC-02 缺开发基线时测试行不显示文件计数并保留用例总数|SC-03 无登记用例总数时测试行省略用例段)$ scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 基线可用时测试行显示文件数与登记用例总数
ok 2 - SC-02 缺开发基线时测试行不显示文件计数并保留用例总数
ok 3 - SC-03 无登记用例总数时测试行省略用例段
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T12:20:06.912Z · /Users/adichou/Documents/src/agent-team-board · ba069153cf3e0c9806de83ce3d32122b53e09b57 · `node --test --test-name-pattern ^(?:SC-01 基线可用时测试行显示文件数与登记用例总数|SC-02 缺开发基线时测试行不显示文件计数并保留用例总数|SC-03 无登记用例总数时测试行省略用例段)$ scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 基线可用时测试行显示文件数与登记用例总数
ok 2 - SC-02 缺开发基线时测试行不显示文件计数并保留用例总数
ok 3 - SC-03 无登记用例总数时测试行省略用例段
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-009/1796300335119-24e6dbf8`。
