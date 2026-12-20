# 测试报告 — BUG-20261218-019 Git 发布成功但 npm 上传被跳过后无法查询或补传

- 时间：2026-12-18T18:58:37.925Z
- 执行者：dev-loop-9
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-019
- 上报时工作区 HEAD：4b160fdcff042e416035f351e508eae0fce0e3cb

查询与补传出口打通：发布页对 Git 成功而 npm 跳过的历史运行开放「查询版本」，查询确认版本缺失后开放「补传 npm 包」（原产物按原包名/版本/仓库补传，解包核身，缺失或身份不符拦下）；待核对与验证期间入口收起。lint 通过；本单 4 条用例单跑 10 次与同族并行复核全绿；i18n 关联用例通过。引入来源：REQ-20261215-004。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:00:05.643Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-019 · 0b724d6edc418f486267162129aa3212783aeefd · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:01:34.946Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-019 · 0b724d6edc418f486267162129aa3212783aeefd · `node --test --test-name-pattern ^(?:SC-01 跳过上传的完成运行保留查询入口|SC-02 旧运行精确查到版本且没有上传|SC-03 缺失版本可发起原运行补传|SC-04 查询失败可以再次查询且不会上传)$ scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 跳过上传的完成运行保留查询入口
ok 2 - SC-02 旧运行精确查到版本且没有上传
ok 3 - SC-03 缺失版本可发起原运行补传
ok 4 - SC-04 查询失败可以再次查询且不会上传
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:01:38.105Z · /Users/adichou/Documents/src/agent-team-board · 47b1f15a081412773dd2fc28ecb73b8a39c94262 · `node --test --test-name-pattern ^(?:SC-01 跳过上传的完成运行保留查询入口|SC-02 旧运行精确查到版本且没有上传|SC-03 缺失版本可发起原运行补传|SC-04 查询失败可以再次查询且不会上传)$ scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 跳过上传的完成运行保留查询入口
ok 2 - SC-02 旧运行精确查到版本且没有上传
ok 3 - SC-03 缺失版本可发起原运行补传
ok 4 - SC-04 查询失败可以再次查询且不会上传
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-019/1797624005519-beeff4fb`。
