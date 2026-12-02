# 测试报告 — BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500

- 时间：2026-12-02T05:11:23.185Z
- 执行者：zcode-release-conflict-ref
- 测试框架：node --test（Playwright 页面用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-031
- 上报时工作区 HEAD：ef4705fb17f8a365f847edf92b19140d861ce14d

根因：REQ-20261201-005 的提交 3d417870 删除发布模块后，scripts/server.mjs 留下 i_ReleaseConflictError 与 i_assertTargetFree 两处悬空引用，版本类 POST 接口的业务报错全部变成 500。修复：删去这三处引用。lint 通过；build 目录 210 条用例 179 通过、31 失败，失败的 31 条（内测 BETA 与 ASC 测试说明 WN）修复前就失败，不属于本单，需另行登记。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T05:11:23.410Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-031 · ef4705fb17f8a365f847edf92b19140d861ce14d · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-031/1796188283360-ae2965e8`。
