# 测试报告 — BUG-20261215-008 合并拒绝本地依赖的用例偶发失败：等待条件在合并开始前即成立

- 时间：2026-12-15T23:28:22.479Z
- 执行者：dev-g1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-008
- 上报时工作区 HEAD：162845d8841927fe017bd858281c7a2ccd4a2586

复工复核（dev-g1）：修复 f_runMerge 等待条件竞态（BUG-20261215-008），not.toBe('merging') 改为等终态 toMatch(/^(merged|failed)$/)，与仓库主流写法一致；引入来源 REQ-20261116-003。代码与文档沿用上一轮现场，本轮重新验证：npm run lint 通过（0 错 0 警），SC-01 单跑通过，全文件 16 pass / 0 fail，SC-01 循环单跑 5 次全过，同族 4 文件并行 30 pass / 0 fail。既有用例断言逐字未动，未触业务源码。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:06:32.564Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-008 · a7b8e85cd5d05fea1fa161bcfa0ce29f2bd70178 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:08:21.812Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-008 · a7b8e85cd5d05fea1fa161bcfa0ce29f2bd70178 · `node --test --test-name-pattern ^(?:合并请求在途时等待到终态后才读取)$ scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - 合并请求在途时等待到终态后才读取
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:08:23.950Z · /Users/adichou/Documents/src/agent-team-board · 12a5fc251496446e138443e32b4fcfc20fee9b84 · `node --test --test-name-pattern ^(?:合并请求在途时等待到终态后才读取)$ scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - 合并请求在途时等待到终态后才读取
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-008/1797379592438-d9085571`。
