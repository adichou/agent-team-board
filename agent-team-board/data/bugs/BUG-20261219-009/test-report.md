# 测试报告 — BUG-20261219-009 版本计划同步检查 Git 阻塞看板，条目详情持续加载

- 时间：2026-12-19T06:31:58.817Z
- 执行者：sess_subagent_agent_841a7fe8-5b56-4cb7-99db-4e4576706270
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-009
- 上报时工作区 HEAD：03c9363c922f0cf9d25a9d6393eae9cb9ca30bb6

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T06:51:51.480Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-009 · d0dbbaa8f4db8e364da2190eedd831b270ac2890 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T06:56:06.206Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-009 · d0dbbaa8f4db8e364da2190eedd831b270ac2890 · `node --test --test-name-pattern ^(?:SC-1 读取版本清单的合入判定 Git 查询次数有界且不随版本与条目数增长|SC-6 新建条目接口在稳定性判定等待 Git 期间即可返回，条目详情同时可读|SC-6 状态流转接口在稳定性判定等待 Git 期间即可返回且判定口径保持)$ scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 读取版本清单的合入判定 Git 查询次数有界且不随版本与条目数增长
ok 2 - SC-6 新建条目接口在稳定性判定等待 Git 期间即可返回，条目详情同时可读
ok 3 - SC-6 状态流转接口在稳定性判定等待 Git 期间即可返回且判定口径保持
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T07:13:13.143Z · /Users/adichou/Documents/src/agent-team-board · 611cb6cdf79200a18fbb18889c85f126338504c5 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T07:15:01.641Z · /Users/adichou/Documents/src/agent-team-board · 611cb6cdf79200a18fbb18889c85f126338504c5 · `node --test --test-name-pattern ^(?:SC-1 读取版本清单的合入判定 Git 查询次数有界且不随版本与条目数增长|SC-6 新建条目接口在稳定性判定等待 Git 期间即可返回，条目详情同时可读|SC-6 状态流转接口在稳定性判定等待 Git 期间即可返回且判定口径保持)$ scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 读取版本清单的合入判定 Git 查询次数有界且不随版本与条目数增长
ok 2 - SC-6 新建条目接口在稳定性判定等待 Git 期间即可返回，条目详情同时可读
ok 3 - SC-6 状态流转接口在稳定性判定等待 Git 期间即可返回且判定口径保持
````


已合回，代码检视失败：复验期间 dev 已前进（本次选定 611cb6cdf79200a18fbb18889c85f126338504c5，现为 87bbf39e52fddd74b9bb4e9d1932ed2489f61b9a），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-009/1797662637986-24fe9fd7`。
