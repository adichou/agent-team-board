# 测试报告 — BUG-20261201-007 批量执行者在主仓读取条目文档而不进条目工作区，导致误判「设计为空/无用例」受阻

- 时间：2026-12-01T07:43:29.143Z
- 执行者：zcode-dev-worktree-guard
- 测试框架：node:test（litenvi 内存环境）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-007
- 上报时工作区 HEAD：5a400ca8e2558dc0f1f63dcd9c91decd739b711d

已修复：批量领取回执在条目已有有效工作区时，条目目录与文档清单改取工作区；受阻原因称「设计为空 / 无用例」而工作区对应文档存在且不是登记模板时，回执被拦下（非零退出、运行不记受阻、工作区不停放）。引入来源：REQ-20261125-005。验证：npm run lint（eslint . --max-warnings 0）退出码 0；本单用例 scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs 2/2 通过（先红后绿）；相邻套件 batch-receipt.test.mjs、worktree-lifecycle-req-20261125-005.test.mjs 共 55/55 通过。未新增用例，未改用例文档与 lint 配置。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T07:43:29.875Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-007 · 5a400ca8e2558dc0f1f63dcd9c91decd739b711d · `npm run lint` · 通过（退出码 0）
- 2026-12-01T07:45:10.057Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-007 · 5a400ca8e2558dc0f1f63dcd9c91decd739b711d · `node --test --test-name-pattern ^(?:SC-01 条目已有工作区时 batch next 给出工作区里的条目目录与文档|SC-02 受阻原因与工作区文档矛盾时拦下回执)$ scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 条目已有工作区时 batch next 给出工作区里的条目目录与文档
ok 2 - SC-02 受阻原因与工作区文档矛盾时拦下回执
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T07:45:10.995Z · /Users/adichou/Documents/src/agent-team-board · b4b2a04601fe40804241fea0b3297c7b194a6527 · `node --test --test-name-pattern ^(?:SC-01 条目已有工作区时 batch next 给出工作区里的条目目录与文档|SC-02 受阻原因与工作区文档矛盾时拦下回执)$ scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 条目已有工作区时 batch next 给出工作区里的条目目录与文档
ok 2 - SC-02 受阻原因与工作区文档矛盾时拦下回执
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-007/1796111009665-fe3a98d5`。
