# 测试报告 — BUG-20261203-004 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录

- 时间：2026-12-03T11:15:40.239Z
- 执行者：zcode-dev-170-3
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004
- 上报时工作区 HEAD：cd64dbdc3dcef6d82f5d70bff5e5989ad38913e7

修复重试收口遇已注销工作区残留目录的死循环：残留仅含已入库或忽略内容（含失效 .git 指针）时直接清理并结束；含独有文件时保留现场并在反馈中指出路径（BUG-20261203-004）。同步/异步两孪生同改。验证：node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs 50/50 通过（含本单 2 个新用例），npx eslint scripts/ 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T11:15:42.270Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004 · cd64dbdc3dcef6d82f5d70bff5e5989ad38913e7 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T11:16:42.784Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004 · cd64dbdc3dcef6d82f5d70bff5e5989ad38913e7 · `node --test --test-name-pattern ^(?:注销工作区后只剩已入库残留可重试|注销工作区后有独有文件应标出路径并保留)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 注销工作区后只剩已入库残留可重试
ok 2 - 注销工作区后有独有文件应标出路径并保留
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T11:16:43.453Z · /Users/adichou/Documents/src/agent-team-board · 0642ce8cf8e17bdea3029797c6a41de8f576a077 · `node --test --test-name-pattern ^(?:注销工作区后只剩已入库残留可重试|注销工作区后有独有文件应标出路径并保留)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 注销工作区后只剩已入库残留可重试
ok 2 - 注销工作区后有独有文件应标出路径并保留
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-004/1796296542199-5951d5dd`。
