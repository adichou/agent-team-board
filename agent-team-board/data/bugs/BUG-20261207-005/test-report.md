# 测试报告 — BUG-20261207-005 待人工确认清单每 2 秒轮询都同步重跑历史处理证据的 git 验证，卡住整个看板服务，人工决策面板长时间停在读取中

- 时间：2026-12-07T15:56:42.284Z
- 执行者：sess_f9c8cb96-3d47-4b54-838c-c28b5118f2fd
- 测试框架：litenvi-node 真实接口黑盒（lite 内存 git/fs/http + t_calls 调用账本）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-005
- 上报时工作区 HEAD：48b89bcd310e6a0818fed7fe4925b9851359002c

i_legacyRecoveryStatus 增加进程内缓存：键 = dataDir+runId+HEAD+三份文件（运行账本/运行记录/处理证据）内容摘要，未变化轮询复用结论零验证类 git 调用，HEAD 或任一文件变化即重验，读取失败不读缓存，人工核验链路不经缓存。红灯 SC-LEGACY-POLL-01 转绿（第二轮零新增调用、清单逐字一致），护栏 G-01/G-02 通过；confirm/hold 相关回归 100/100、requirements-holds 13/13，lint 通过。承接 BUG-20261207-004 移交的 EXPECT-06 根因（i_legacyConfirmViews 逐轮询重验），不改动界面布局与人工核验口径。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T15:58:15.157Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-005 · 48b89bcd310e6a0818fed7fe4925b9851359002c · `npm run lint` · 通过（退出码 0）
- 2026-12-07T16:00:47.887Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-005 · 48b89bcd310e6a0818fed7fe4925b9851359002c · `node --test --test-name-pattern ^(?:SC-LEGACY-POLL-01 无变化重复轮询不重跑历史证据git验证)$ scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-LEGACY-POLL-01 无变化重复轮询不重跑历史证据git验证
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T16:00:49.727Z · /Users/adichou/Documents/src/agent-team-board · 824ad4b395f0cd496443c884276e1d5bf774da36 · `node --test --test-name-pattern ^(?:SC-LEGACY-POLL-01 无变化重复轮询不重跑历史证据git验证)$ scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-LEGACY-POLL-01 无变化重复轮询不重跑历史证据git验证
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-005/1796659095057-03fb4096`。
