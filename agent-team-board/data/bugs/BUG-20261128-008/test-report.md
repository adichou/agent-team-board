# 测试报告 — BUG-20261128-008 旧格式失败运行的空清单被沿用，既有登记被误要求红灯，开发交回后的重新分析无法回执

- 时间：2026-11-29T06:26:23.045Z
- 执行者：zcode-batch-146-2
- 测试框架：node:test + litenvi-node
- 覆盖率：0%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-008
- 上报时工作区 HEAD：71cad5b3021dc052f04ec8d3ba2aa9eedd232358

修复 f_existingCaseRefsForClaim：领取时从新到旧找最近一次记过清单的领取，旧格式（无 existingCaseRefs 字段）的未完成记录不再当空清单；带清单的未完成运行仍沿用、未核验登记仍核验。验证：node --test scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs 4/4 通过（修前 4 失败）；关联 case-registration-req-20261125-004 19 例中 15 通过，SC-07/17/18/19 为分析文档已记录的既有失败（样本缺单号被 atb/no-missing-test-comment 拦下，与本单无关）；npm run lint 退出码 0。未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T06:26:26.274Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-008 · 71cad5b3021dc052f04ec8d3ba2aa9eedd232358 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T06:26:33.731Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-008 · 71cad5b3021dc052f04ec8d3ba2aa9eedd232358 · `node --test --test-name-pattern ^(?:SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯|SC-02 从未记过清单时旧格式记录不作为续接基准|SC-03 旧格式记录不盖过更早那轮带清单的未完成运行|SC-04 回退之后本轮新登记的绿用例仍被拒绝)$ scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯
ok 2 - SC-02 从未记过清单时旧格式记录不作为续接基准
ok 3 - SC-03 旧格式记录不盖过更早那轮带清单的未完成运行
ok 4 - SC-04 回退之后本轮新登记的绿用例仍被拒绝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T06:26:34.444Z · /Users/adichou/Documents/src/agent-team-board · 26a1558455ce47d16b46b4f56c0d7bc0ee02e988 · `node --test --test-name-pattern ^(?:SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯|SC-02 从未记过清单时旧格式记录不作为续接基准|SC-03 旧格式记录不盖过更早那轮带清单的未完成运行|SC-04 回退之后本轮新登记的绿用例仍被拒绝)$ scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯
ok 2 - SC-02 从未记过清单时旧格式记录不作为续接基准
ok 3 - SC-03 旧格式记录不盖过更早那轮带清单的未完成运行
ok 4 - SC-04 回退之后本轮新登记的绿用例仍被拒绝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-008/1795933586192-b1be3e6f`。
