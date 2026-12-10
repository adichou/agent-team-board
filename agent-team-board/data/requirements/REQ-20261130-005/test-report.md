# 测试报告 — REQ-20261130-005 条目详情页面的提交状态默认不展开显示，只有点击才显示，这样子打开详情页面就不用去获取 git 数据

- 时间：2026-11-30T19:40:23.576Z
- 执行者：zcode-batch-164-3
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-005
- 上报时工作区 HEAD：dfb1a13c4800453ceed109c15fd32b2a380eab05

详情提交状态默认收起、点击展开才读取（SPEC-01/02 落地）：抽屉「提交状态」改为可点击开关，展开态存 state.drawer.commitOpen，打开/切换条目重置回收起，轮询重建不自行展开；toggleCommitStatus 收起只重绘、展开清签名置读取中后走既有 refreshCommitStatusData，失败态与重试沿用既有错误面；抽屉重建统一经 renderDrawerKeepDoc 重载当前文档；列表徽标与轮询节奏不变。验证：新增 SC-01/SC-02 先红后绿，与受影响既有用例（requirements-associations、project-init）三文件合跑 11/11 通过；相邻 drawer-tabs-row、card-commit-hash 12/12 通过；npm run lint（eslint . --max-warnings 0）0 诊断。新发现 W1c（app.js 注释含 i18n 标识）为 REQ-20261127-001 既有红灯，与本单无关，已登记 BUG-20261201-002。未测量覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-30T19:40:57.302Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-005 · dfb1a13c4800453ceed109c15fd32b2a380eab05 · `npm run lint` · 通过（退出码 0）
- 2026-11-30T19:41:45.989Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-005 · dfb1a13c4800453ceed109c15fd32b2a380eab05 · `node --test --test-name-pattern ^(?:SC-01 打开详情无查询，展开关联提交|SC-02 展开查询失败，重试后显示空状态)$ scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 打开详情无查询，展开关联提交
ok 2 - SC-02 展开查询失败，重试后显示空状态
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-30T19:41:50.836Z · /Users/adichou/Documents/src/agent-team-board · 70392a95bebdd0fc5fe9596772beb3b48b0744fe · `node --test --test-name-pattern ^(?:SC-01 打开详情无查询，展开关联提交|SC-02 展开查询失败，重试后显示空状态)$ scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 打开详情无查询，展开关联提交
ok 2 - SC-02 展开查询失败，重试后显示空状态
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261130-005/1796067657255-102bff5e`。
