# 测试报告 — BUG-20261213-008 全量测试回归：发布预检「依赖版本是否存在」在既有用例未 mock 时真实查询 npm，致 REQ-20261116-003「干净 main 放行」断言失败

- 时间：2026-12-13T14:53:05.887Z
- 执行者：bug-202613-008
- 测试框架：node:test + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-008
- 上报时工作区 HEAD：39feaaea7ce149d5bc9f2f09d3a46ce8cea228bd

复工核验：分析轮 f_stubNpmView 修订完整在位（既有用例补 npm view 打桩，业务源码零改动，scripts/lib/ 相对 dev 无差异）；npm run lint 0 错误 0 警告；build-local-deps-req-20261116-003.test.mjs 15 例全绿（修订前 1 败）；护栏 dep-versions-req-20261213-004.test.mjs 9 例全绿，REQ-202613-004 拦截行为不弱化。引入来源 REQ-202613-004。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T14:53:33.301Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-008 · 39feaaea7ce149d5bc9f2f09d3a46ce8cea228bd · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261213-008/1797173613250-a52c46ca`。
