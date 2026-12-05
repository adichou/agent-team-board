# 测试报告 — BUG-20261204-010 设置页上架目标分区读取与保存全部不可用（release 域被删后残留调用）

- 时间：2026-12-05T23:43:33.566Z
- 执行者：sess_subagent_agent_2d9252b2-1fc2-4a53-b2c1-546c46ffbb31
- 测试框架：Node.js (node:test + Playwright UI)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-010
- 上报时工作区 HEAD：dc67fcc611b87cf63432f322edf19f2e1b4029a5

本单登记的缺陷（上架目标分区读取/保存调用已删除的 window.ATBActions.release 域抛 TypeError）在本工作区已被修复：BUG-20261204-005 的修复提交 773f78ea 已把 settings.mjs 两处残留调用恢复为直接 i_fetchApi('/api/build-publish/config') 通道（f_fetchPublishConfig / f_savePublishConfig，与被删薄壳逐字等价），并经合并提交 2314026d（Merge branch 'dev'）进入本工作区分支，开发轮无需再改代码。验证：本单 3 个新用例 SC-RT-01/02/03 全绿；6 个受影响既有用例 SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02 全部转绿；npx eslint 对 settings.mjs 与新用例文件 --max-warnings 0 通过。未改任何用例断言、未动 lint 配置。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T23:43:58.343Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-010 · dc67fcc611b87cf63432f322edf19f2e1b4029a5 · `npm run lint` · 通过（退出码 0）
- 2026-12-05T23:45:06.550Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-010 · dc67fcc611b87cf63432f322edf19f2e1b4029a5 · `node --test --test-name-pattern ^(?:SC-RT-01 上架目标面板真实读取并回显当前项目配置|SC-RT-02 上架目标保存真实落盘并刷新回显|SC-RT-03 上架目标保存失败保留草稿重试落盘)$ scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-RT-01 上架目标面板真实读取并回显当前项目配置
ok 2 - SC-RT-02 上架目标保存真实落盘并刷新回显
ok 3 - SC-RT-03 上架目标保存失败保留草稿重试落盘
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T23:45:09.106Z · /Users/adichou/Documents/src/agent-team-board · 796aaca6031a1b9c49a08dd3835caab73691fb44 · `node --test --test-name-pattern ^(?:SC-RT-01 上架目标面板真实读取并回显当前项目配置|SC-RT-02 上架目标保存真实落盘并刷新回显|SC-RT-03 上架目标保存失败保留草稿重试落盘)$ scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-RT-01 上架目标面板真实读取并回显当前项目配置
ok 2 - SC-RT-02 上架目标保存真实落盘并刷新回显
ok 3 - SC-RT-03 上架目标保存失败保留草稿重试落盘
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-010/1796514238285-5d25020d`。
