# 测试报告 — BUG-20261203-004 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录

- 时间：2026-12-04T18:28:06.703Z
- 执行者：zcode-dev-1205-6
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004
- 上报时工作区 HEAD：09faddcb1aefb7b5a71ce4cec9bf3012d2a4eaf0

复工轮：复跑本单 6 个登记用例全绿（含失效 .git 指针残留清理用例），npm run lint 通过。修复 f_isValidWorktreeDir：.git 指针须指向主仓 .git/worktrees/ 下仍存在的登记目录才算有效工作区，登记已注销的残留不再被误判，重试清理可按残留口径删除或点名保留。引入来源：未定位（排查线索见 design.md）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T18:28:09.647Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004 · 09faddcb1aefb7b5a71ce4cec9bf3012d2a4eaf0 · `npm run lint` · 通过（退出码 0）
- 2026-12-04T18:29:23.759Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004 · 09faddcb1aefb7b5a71ce4cec9bf3012d2a4eaf0 · `node --test --test-name-pattern ^(?:注销工作区后只剩已入库残留可重试|注销工作区后 Git 忽略项可随重试清除|注销工作区后失效 git 指针文件不应挡住清理|注销工作区后已入库文件被改动应保留且恢复后可重试|注销工作区后嵌套独有文件与软链接应带路径点名并保留|注销工作区后有独有文件应标出路径并保留)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 注销工作区后只剩已入库残留可重试
ok 2 - 注销工作区后有独有文件应标出路径并保留
ok 3 - 注销工作区后 Git 忽略项可随重试清除
ok 4 - 注销工作区后失效 git 指针文件不应挡住清理
ok 5 - 注销工作区后已入库文件被改动应保留且恢复后可重试
ok 6 - 注销工作区后嵌套独有文件与软链接应带路径点名并保留
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T18:29:24.763Z · /Users/adichou/Documents/src/agent-team-board · bb5c0844e5f84fe78841e8f17526f6018acd1cfc · `node --test --test-name-pattern ^(?:注销工作区后只剩已入库残留可重试|注销工作区后 Git 忽略项可随重试清除|注销工作区后失效 git 指针文件不应挡住清理|注销工作区后已入库文件被改动应保留且恢复后可重试|注销工作区后嵌套独有文件与软链接应带路径点名并保留|注销工作区后有独有文件应标出路径并保留)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 注销工作区后只剩已入库残留可重试
ok 2 - 注销工作区后有独有文件应标出路径并保留
ok 3 - 注销工作区后 Git 忽略项可随重试清除
ok 4 - 注销工作区后失效 git 指针文件不应挡住清理
ok 5 - 注销工作区后已入库文件被改动应保留且恢复后可重试
ok 6 - 注销工作区后嵌套独有文件与软链接应带路径点名并保留
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-004/1796408889511-f7e0219a`。
