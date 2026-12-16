# 测试报告 — BUG-20261215-021 dep-baseline 用例同款合并等待反模式：等待条件在合并开始前即成立，偶发读到 draft 失败

- 时间：2026-12-15T23:54:10.163Z
- 执行者：dev-t1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-021
- 上报时工作区 HEAD：befbd72fb4f12e10c95e2d2a08b35505f155c907

修复 dep-baseline 用例 f_runMerge 合并等待反模式：等待条件从 not.toBe('merging') 改为等终态 toMatch(/^(merged|failed)$/)，draft 不再提前放行。引入来源 REQ-20261213-004（经 atb list 核验）。修复前 SC-01 稳定红，修复后全文件 3 条用例全绿、SC-01 单跑 5 次与相邻同族并行 10 条全绿；npm run lint 通过（0 错误 0 警告）。只改等待条件一行及注释，既有用例断言逐字未动，未触业务源码。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:23:15.301Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-021 · be3dbe3903fdd494a9a0a78b7d51e72bd77fd491 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:24:55.238Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-021 · be3dbe3903fdd494a9a0a78b7d51e72bd77fd491 · `node --test --test-name-pattern ^(?:合并请求在途时等待到终态后才读取)$ scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 合并请求在途时等待到终态后才读取
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:24:57.388Z · /Users/adichou/Documents/src/agent-team-board · 36402d1adcf6c2fe7c6d56bfbc862297a6647fac · `node --test --test-name-pattern ^(?:合并请求在途时等待到终态后才读取)$ scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 合并请求在途时等待到终态后才读取
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-021/1797380594994-26cbabc2`。
