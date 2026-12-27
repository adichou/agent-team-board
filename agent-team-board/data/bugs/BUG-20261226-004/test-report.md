# 测试报告 — BUG-20261226-004 并发模式 mergeback 合回失败：Unexpected token 'p', "path: scri"... is not valid JSON（REQ-20261226-001 未能合回 dev）

- 时间：2026-12-26T03:55:05.868Z
- 执行者：dev-worker-5
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-004
- 上报时工作区 HEAD：8593fb1067d6cb624291851ab1d62dcddc618812

在停放实现上收尾，未再改源码：f_caseRefs 坏引用块跳过（EXPECT-01）；合回失败留痕 errorFull 取堆栈并在 mergeback 输出（EXPECT-02）；本轮失败条目并入未合回清单与说明（EXPECT-03）；上报三入口与 refine done 拦下坏引用块并提示写法（EXPECT-04）。引入来源 REQ-20261215-002（a8ee73c02）。lint 0 错误 0 警告；本单 6 例与点名既有用例 126 例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-26T05:03:19.998Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-004 · db92735b5d45c7da46eefa1318f8fd980be9ee21 · `npm run lint` · 通过（退出码 0）
- 2026-12-26T05:05:26.121Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-004 · db92735b5d45c7da46eefa1318f8fd980be9ee21 · `node --test --test-name-pattern ^(?:SC-01 坏引用块不阻断延迟合回|SC-02 合回失败留痕与输出保留完整堆栈|SC-03 本轮有失败条目时输出点名并说明被测 dev 不含它们|SC-04 坏引用块在上报处被拦下并提示修正|SC-05 回执前补进坏引用块时回执被拦下|SC-06 分析回执时坏引用块被拦下)$ scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 坏引用块不阻断延迟合回
ok 2 - SC-02 合回失败留痕与输出保留完整堆栈
ok 3 - SC-03 本轮有失败条目时输出点名并说明被测 dev 不含它们
ok 4 - SC-04 坏引用块在上报处被拦下并提示修正
ok 5 - SC-05 回执前补进坏引用块时回执被拦下
ok 6 - SC-06 分析回执时坏引用块被拦下
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-26T05:05:28.695Z · /Users/adichou/Documents/src/agent-team-board · a325b0e1224f246ea31b9c4ad82312a4a258d764 · `node --test --test-name-pattern ^(?:SC-01 坏引用块不阻断延迟合回|SC-02 合回失败留痕与输出保留完整堆栈|SC-03 本轮有失败条目时输出点名并说明被测 dev 不含它们|SC-04 坏引用块在上报处被拦下并提示修正|SC-05 回执前补进坏引用块时回执被拦下|SC-06 分析回执时坏引用块被拦下)$ scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 坏引用块不阻断延迟合回
ok 2 - SC-02 合回失败留痕与输出保留完整堆栈
ok 3 - SC-03 本轮有失败条目时输出点名并说明被测 dev 不含它们
ok 4 - SC-04 坏引用块在上报处被拦下并提示修正
ok 5 - SC-05 回执前补进坏引用块时回执被拦下
ok 6 - SC-06 分析回执时坏引用块被拦下
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261226-004/1798261264694-cd260e64`。
