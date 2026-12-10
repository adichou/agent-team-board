# 测试报告 — BUG-20261129-002 条目没有退回重排时，认领后 dev 删除的基准测试文件在回执的已确认用例检查里被算成本单删除，回执被拦

- 时间：2026-11-29T06:30:11.539Z
- 执行者：zcode-batch-146-3
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-002
- 上报时工作区 HEAD：4743439fc71ea5868cf8d019e6e75c9386e8c542

回执的已确认用例检查不再把目标分支（dev）上已被别的条目删除的测试文件算成本单删除：检查时按四项证据（工作区没有、工作分支 HEAD 没有、认领起点提交有、目标分支最新提交没有）识别随同步被删除的文件，排除在删除清单之外并在通过与回执里注明；本单自己删除或修改的用例照常拦截。本单用例 3/3、关联既有用例 18/18 通过，lint 0 错 0 警；未统计覆盖率。未新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T06:30:13.742Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-002 · 4743439fc71ea5868cf8d019e6e75c9386e8c542 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T06:30:21.774Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-002 · 4743439fc71ea5868cf8d019e6e75c9386e8c542 · `node --test --test-name-pattern ^(?:SC-01 dev 删除的测试文件不算本单删除，回执正常通过|SC-02 dev 删除与本单改动并存时只拦本单改动)$ scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 dev 删除的测试文件不算本单删除，回执正常通过
ok 2 - SC-02 dev 删除与本单改动并存时只拦本单改动
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T06:30:22.374Z · /Users/adichou/Documents/src/agent-team-board · 942abaceaae80cd06e326ccd4bcdb75ce5abe285 · `node --test --test-name-pattern ^(?:SC-01 dev 删除的测试文件不算本单删除，回执正常通过|SC-02 dev 删除与本单改动并存时只拦本单改动)$ scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 dev 删除的测试文件不算本单删除，回执正常通过
ok 2 - SC-02 dev 删除与本单改动并存时只拦本单改动
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-002/1795933813682-da1d8d37`。
