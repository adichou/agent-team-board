# 测试报告 — BUG-20261217-016 浏览器页签标题去掉 ATB 和 beta，仅保留当前项目

- 时间：2026-12-18T19:36:32.689Z
- 执行者：dev-loop-29
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-016
- 上报时工作区 HEAD：c98571df0ace9286b880378405516e8f1333f1c7

复工续跑：SC-01 断言笔误已按分析裁决（run-20261219-032902-3f8f）修订为格式标记级否定（无「ATB · 」前缀、不以「 beta」结尾、无旧品牌字样），实现不变。本单 7 例全绿（4+3），npm run lint 0 错误 0 警告；稳定性复核：两用例文件各单跑 3 次全过、同族并行 7/7 过。引入来源 REQ-20261216-010 与 REQ-20261210-007 已核验。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:14:22.705Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-016 · e9e9f9e1a42a9eeef1f3d206e8069a74ceedfcec · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:15:51.235Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-016 · e9e9f9e1a42a9eeef1f3d206e8069a74ceedfcec · `node --test --test-name-pattern ^(?:SC-01 beta 看板页签标题仅「beta-board」（BUG-20261217-016 修订）|SC-02 切换项目后页签标题仅显示新项目名（BUG-20261217-016 修订）|SC-03 中英文切换后页签标题不变（BUG-20261217-016 修订）|SC-04 无选中项目标题为「Agent Team Board」且静态首页标题同步（BUG-20261217-016 修订）)$ scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 beta 看板页签标题仅「beta-board」（BUG-20261217-016 修订）
ok 2 - SC-02 切换项目后页签标题仅显示新项目名（BUG-20261217-016 修订）
ok 3 - SC-03 中英文切换后页签标题不变（BUG-20261217-016 修订）
ok 4 - SC-04 无选中项目标题为「Agent Team Board」且静态首页标题同步（BUG-20261217-016 修订）
````

- 2026-12-18T20:15:54.182Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-016 · e9e9f9e1a42a9eeef1f3d206e8069a74ceedfcec · `node --test --test-name-pattern ^(?:SC-01/SC-02 beta 与默认看板页签标题均为项目名（BUG-20261217-016 修订）|SC-03 beta 看板语言切换后页签标题不变（BUG-20261217-016 修订）|SC-04 健康读取失败与恢复期间页签标题仅跟随当前项目（BUG-20261217-016 修订）)$ scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01/SC-02 beta 与默认看板页签标题均为项目名（BUG-20261217-016 修订）
ok 2 - SC-03 beta 看板语言切换后页签标题不变（BUG-20261217-016 修订）
ok 3 - SC-04 健康读取失败与恢复期间页签标题仅跟随当前项目（BUG-20261217-016 修订）
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:15:56.986Z · /Users/adichou/Documents/src/agent-team-board · 8511a8733192b244a399e8425d67d74dbd1bb2ed · `node --test --test-name-pattern ^(?:SC-01 beta 看板页签标题仅「beta-board」（BUG-20261217-016 修订）|SC-02 切换项目后页签标题仅显示新项目名（BUG-20261217-016 修订）|SC-03 中英文切换后页签标题不变（BUG-20261217-016 修订）|SC-04 无选中项目标题为「Agent Team Board」且静态首页标题同步（BUG-20261217-016 修订）)$ scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 beta 看板页签标题仅「beta-board」（BUG-20261217-016 修订）
ok 2 - SC-02 切换项目后页签标题仅显示新项目名（BUG-20261217-016 修订）
ok 3 - SC-03 中英文切换后页签标题不变（BUG-20261217-016 修订）
ok 4 - SC-04 无选中项目标题为「Agent Team Board」且静态首页标题同步（BUG-20261217-016 修订）
````

- 2026-12-18T20:15:59.712Z · /Users/adichou/Documents/src/agent-team-board · 8511a8733192b244a399e8425d67d74dbd1bb2ed · `node --test --test-name-pattern ^(?:SC-01/SC-02 beta 与默认看板页签标题均为项目名（BUG-20261217-016 修订）|SC-03 beta 看板语言切换后页签标题不变（BUG-20261217-016 修订）|SC-04 健康读取失败与恢复期间页签标题仅跟随当前项目（BUG-20261217-016 修订）)$ scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01/SC-02 beta 与默认看板页签标题均为项目名（BUG-20261217-016 修订）
ok 2 - SC-03 beta 看板语言切换后页签标题不变（BUG-20261217-016 修订）
ok 3 - SC-04 健康读取失败与恢复期间页签标题仅跟随当前项目（BUG-20261217-016 修订）
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-016/1797624862561-606323ad`。
