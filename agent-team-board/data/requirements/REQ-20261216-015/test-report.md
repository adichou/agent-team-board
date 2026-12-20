# 测试报告 — REQ-20261216-015 版本计划中的需求和 bug 详情不可点击，是灰化的。

- 时间：2026-12-16T17:55:49.286Z
- 执行者：dev-e
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-015
- 上报时工作区 HEAD：8522b1d9aa04e0f27e72471bbb1e8dc4e6e8bb07

第二轮：解决 build.js 收口冲突（dev 侧 REQ-20261216-016 清单对比新绑定与本单详情修复两边都保留，全仓无冲突标记），修复内容沿用首轮方案——写锁清单摘除 data-goto-item、点击链路改走 f_applicationActions().app.openDrawer。验证：lint 0错0警；本单 3 例全绿、单跑 3 次稳定；同族并跑 11/11、release-info-tabs 单独 6/6（只读锁护栏无回归）；冲突区相邻 dev 用例 7/7。未新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:33:14.728Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-015 · 6a610ee31a6dc26c69f179da26e4f8896bd267b3 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:34:38.891Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-015 · 6a610ee31a6dc26c69f179da26e4f8896bd267b3 · `node --test --test-name-pattern ^(?:SC-01 未发布版本点详情打开条目详情抽屉|SC-02 已发布版本详情不被只读锁禁用且点击打开详情|SC-03 已删除条目的详情提示找不到且抽屉保持关闭)$ scripts/tests/ui/build/release-items-detail-req-20261216-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未发布版本点详情打开条目详情抽屉
ok 2 - SC-02 已发布版本详情不被只读锁禁用且点击打开详情
ok 3 - SC-03 已删除条目的详情提示找不到且抽屉保持关闭
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:34:41.417Z · /Users/adichou/Documents/src/agent-team-board · c77579d56bed447a8a7e4c0f4e27561a5cee8a4a · `node --test --test-name-pattern ^(?:SC-01 未发布版本点详情打开条目详情抽屉|SC-02 已发布版本详情不被只读锁禁用且点击打开详情|SC-03 已删除条目的详情提示找不到且抽屉保持关闭)$ scripts/tests/ui/build/release-items-detail-req-20261216-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未发布版本点详情打开条目详情抽屉
ok 2 - SC-02 已发布版本详情不被只读锁禁用且点击打开详情
ok 3 - SC-03 已删除条目的详情提示找不到且抽屉保持关闭
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-015/1797445994570-97c69b92`。
