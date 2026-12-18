# 测试报告 — BUG-20261219-003 发布按钮点击后，界面没有自动刷新，需要手动刷新才能看到发布进度

- 时间：2026-12-18T19:51:25.915Z
- 执行者：dev-loop-34
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-003
- 上报时工作区 HEAD：43a26920f7cc9db2f6f1697803d0c33bfdb57c33

修复发布启动后界面不自动刷新：doPublishStart/doPublishRetry 改为启动请求发出即刷新发布数据（请求只用于错误回填，不再等十三步执行完），执行轮询在 busyStart 在途期间兜底拉取、运行进入 running 后既有 3 秒轮询接管进度。引入来源 REQ-20261215-004（git b1336ad30 重写发布页签时丢失 ensureReleasePoll 自愈入口），经 atb list 核验存在。验证：登记的 3 个红灯用例全部转绿，npm run lint 0 错 0 警；稳定性复核单跑 3 轮、同族并行 13/13 通过；既有关联用例复跑 release-info-tabs 6/6、build-published-lock 4/4。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:19:13.483Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-003 · 0b2b34f90d07e15f6423e9a2d81a49de9bd7a62f · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:20:41.767Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-003 · 0b2b34f90d07e15f6423e9a2d81a49de9bd7a62f · `node --test --test-name-pattern ^(?:SC-01 点发布后进行中的运行自动出现|SC-02 执行期间步骤进度自动更新直至终态|SC-03 从失败步骤重试后执行进度自动更新直至终态)$ scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 点发布后进行中的运行自动出现
ok 2 - SC-02 执行期间步骤进度自动更新直至终态
ok 3 - SC-03 从失败步骤重试后执行进度自动更新直至终态
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:20:50.256Z · /Users/adichou/Documents/src/agent-team-board · 423e39a99158bc16a5161d335118963c7590a08f · `node --test --test-name-pattern ^(?:SC-01 点发布后进行中的运行自动出现|SC-02 执行期间步骤进度自动更新直至终态|SC-03 从失败步骤重试后执行进度自动更新直至终态)$ scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 点发布后进行中的运行自动出现
ok 2 - SC-02 执行期间步骤进度自动更新直至终态
ok 3 - SC-03 从失败步骤重试后执行进度自动更新直至终态
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-003/1797625153339-ccdb4fd7`。
