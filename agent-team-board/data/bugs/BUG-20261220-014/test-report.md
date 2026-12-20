# 测试报告 — BUG-20261220-014 清单对比界面的左栏在对列表做操作后，界面感觉都会刷新一下，然后会滚动到最上面。

- 时间：2026-12-20T19:31:33.915Z
- 执行者：sess_subagent_agent_49674ddb-3ed0-4a2a-922c-ab0cabe85926
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-014
- 上报时工作区 HEAD：ac01d38ebd2c603f44ed962bd79b00901a39723e

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:44:43.786Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-014 · 5e29db9e5bad88d30128a335cf0058687a232cfc · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:46:30.785Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-014 · 5e29db9e5bad88d30128a335cf0058687a232cfc · `node --test --test-name-pattern ^(?:SC-01 添加文件成功后左栏不跳顶|SC-02 移出补充文件成功后左栏不跳顶)$ scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 添加文件成功后左栏不跳顶
ok 2 - SC-02 移出补充文件成功后左栏不跳顶
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:46:33.159Z · /Users/adichou/Documents/src/agent-team-board · 1c96d189cb87a92a90500115ff177d17825f2e86 · `node --test --test-name-pattern ^(?:SC-01 添加文件成功后左栏不跳顶|SC-02 移出补充文件成功后左栏不跳顶)$ scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 添加文件成功后左栏不跳顶
ok 2 - SC-02 移出补充文件成功后左栏不跳顶
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-014/1797795883647-351ed8ed`。
