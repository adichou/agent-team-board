# 测试报告 — BUG-20261215-016 Swift 技术栈指引引用未随插件分发的 ut-swift 技能

- 时间：2026-12-15T23:45:30.909Z
- 执行者：dev-p1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-016
- 上报时工作区 HEAD：d73399a20ccc081dc1634d32c7d2f7d1d5b27ca9

复工复验后上报：删除两份 Swift 技术栈指引（skills/atb-refine/tech/swift.md、skills/atb-dev/tech/swift.md）对个人技能 ut-swift 的三处「环境有则先读」引用，保留各句其余内容（分析侧「关键边界如下，不依赖另一台开发机的安装路径」；开发侧「遵循已有的执行授权」及真实 UI 自动化约束），指引不再依赖插件外文件。上一轮实施被人工退回撤单重排，本轮复用原工作区（分支已同步 dev）复验：本单 3 例用例 3 pass（修复前登记红灯实测 3 fail），既有守护 skill-reorg 12 pass、litenvi 提示词 5 pass 不回退，npm run lint 0 错误 0 警告，改动 diff 仅限三处引用句。引入来源：REQ-20261031-001。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:17:47.352Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-016 · b0d91d8c419f299db2360ce2c680125043d17e4d · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:19:35.953Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-016 · b0d91d8c419f299db2360ce2c680125043d17e4d · `node --test --test-name-pattern ^(?:SC-01 两份 Swift 技术栈指引不含 ut-swift 字样|SC-02 保留内容完整且引用与保留内容不同句|SC-03 发布包不含 ut-swift 引用)$ scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 两份 Swift 技术栈指引不含 ut-swift 字样
ok 2 - SC-02 保留内容完整且引用与保留内容不同句
ok 3 - SC-03 发布包不含 ut-swift 引用
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:19:36.754Z · /Users/adichou/Documents/src/agent-team-board · 5e5eb5622cce119393f2fb266d5f55bb54607b27 · `node --test --test-name-pattern ^(?:SC-01 两份 Swift 技术栈指引不含 ut-swift 字样|SC-02 保留内容完整且引用与保留内容不同句|SC-03 发布包不含 ut-swift 引用)$ scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 两份 Swift 技术栈指引不含 ut-swift 字样
ok 2 - SC-02 保留内容完整且引用与保留内容不同句
ok 3 - SC-03 发布包不含 ut-swift 引用
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-016/1797380267181-0ac14ade`。
