# 测试报告 — BUG-20261225-009 检视归类先走项目目录 catalog 配置默认行，看板数据目录附件 JSON 重新漏进配置变更

- 时间：2026-12-25T06:04:30.402Z
- 执行者：worker-k7d2
- 测试框架：node:test + Playwright（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-009
- 上报时工作区 HEAD：d25a6c685acf3fff344891a6ae203b9cf48f5192

看板数据目录退出检视归类：case-dev-changes 逐笔在 catalogHit 前整目录排除 agent-team-board/data（f_isBoardDataPath，条目 README 经 f_isItemDoc 保留 docs 通道），project-dirs-store config 默认谓词同步排除看板路径对齐 f_SKIP_DIRS 口径。引入来源 REQ-20261221-004（提交 4a31c4a9b，catalogHit 先于看板排除且共享扩展名谓词命中任意目录）。验证：lint 0 错 0 警；本单 SC-01 转绿、既有 SC-04 恢复（config-classify 4/4）；护栏 project-dirs-review 3/3、config-scope 2/2、dev-changes-protected 3/3、product-docs 4/4；新增界面用例单跑 5 遍+同族并行全过。item-report SC-ITEM-REPORT-01 为修复前既有红灯（BUG-20261225-008 已登记跟踪），与本单无关未修。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T06:14:56.421Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-009 · 430b476749176dfde561b62325dccaba8cdcf5be · `npm run lint` · 通过（退出码 0）
- 2026-12-25T06:16:41.973Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-009 · 430b476749176dfde561b62325dccaba8cdcf5be · `node --test --test-name-pattern ^(?:SC-01 看板数据目录其他条目文件不进检视配置归类)$ scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 看板数据目录其他条目文件不进检视配置归类
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T06:16:43.932Z · /Users/adichou/Documents/src/agent-team-board · 50e58ca863b8d3f18c2caa36788ef1e97672a6ba · `node --test --test-name-pattern ^(?:SC-01 看板数据目录其他条目文件不进检视配置归类)$ scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 看板数据目录其他条目文件不进检视配置归类
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-009/1798179296266-30d1b509`。
