# 测试报告 — BUG-20261219-004 设置页已识别 NPM 但发布仍要求手动保存上架目标

- 时间：2026-12-18T19:01:08.418Z
- 执行者：dev-loop-16
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-004
- 上报时工作区 HEAD：6304c3cb1a73ec060407ff5105048e330e364b40

有效上架目标统一解析落地（引入来源 REQ-20261210-009）：npm 发布配置有效时设置页查询 GET config 直接返回 npm、发布第⑬步进入 npm 上传，未保存 releaseTargets 映射不再分叉跳过；未配置 npm 项目沿用存量映射与缺省行为。分析轮 3 例红灯（SC-01/02/03）全转绿；EXPECT-03 回归（release-run-steps、settings-release-target-npm）12 例与同族发布夹具 6 例通过；lint 全仓 0 错误 0 警告；界面用例单跑循环 10 遍全过、与同族并行 10/10 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:39:43.513Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-004 · f8a008dbc8766c702f2e5d6d3889b17b7f8d0dfc · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:41:55.273Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-004 · f8a008dbc8766c702f2e5d6d3889b17b7f8d0dfc · `node --test --test-name-pattern ^(?:SC-01 已配置npm未保存目标时查询返回有效NPM目标|SC-02 已配置npm未保存目标时发布进入npm上传|SC-03 存量目标与npm配置不同时查询与发布都以npm为准)$ scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已配置npm未保存目标时查询返回有效NPM目标
ok 2 - SC-02 已配置npm未保存目标时发布进入npm上传
ok 3 - SC-03 存量目标与npm配置不同时查询与发布都以npm为准
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:41:57.227Z · /Users/adichou/Documents/src/agent-team-board · bd52058d720c456d00bd44dc5b2039563e409549 · `node --test --test-name-pattern ^(?:SC-01 已配置npm未保存目标时查询返回有效NPM目标|SC-02 已配置npm未保存目标时发布进入npm上传|SC-03 存量目标与npm配置不同时查询与发布都以npm为准)$ scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已配置npm未保存目标时查询返回有效NPM目标
ok 2 - SC-02 已配置npm未保存目标时发布进入npm上传
ok 3 - SC-03 存量目标与npm配置不同时查询与发布都以npm为准
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-004/1797626201221-e83adee9`。
