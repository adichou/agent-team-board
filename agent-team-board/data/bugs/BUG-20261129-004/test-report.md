# 测试报告 — BUG-20261129-004 完善完成后自动转入计划时没有像人工移入计划那样提交条目目录文档，登记稿留在主工作区未提交，开发收口合回时与分析稿冲突

- 时间：2026-11-29T08:06:57.957Z
- 执行者：zcode-batch-149-2
- 测试框架：node:test（litenvi）
- 覆盖率：0%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-004
- 上报时工作区 HEAD：0be7f0cb9edf569be469437d50b3061fbc764cd7

领取分析先提交登记稿再创建工作区；自动转入计划前复用移入计划即落盘的提交，成功才流转；提交失败回执非零退出、运行退回未收尾，可用原 RUN-ID 重试。本单 6 条用例全绿（修复前 4 红），npm run lint 退出码 0。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T08:07:01.267Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-004 · 0be7f0cb9edf569be469437d50b3061fbc764cd7 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T08:07:09.363Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-004 · 0be7f0cb9edf569be469437d50b3061fbc764cd7 · `node --test --test-name-pattern ^(?:SC-01 领取分析先把登记稿提交到 dev 再创建工作区|SC-03 自动转入计划前先把条目目录的新改动提交入库|SC-04 自动转入计划提交失败保持已接受并可用原运行重试|SC-05 登记稿未提交时完善后开发收口合回不再冲突)$ scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 领取分析先把登记稿提交到 dev 再创建工作区
ok 2 - SC-03 自动转入计划前先把条目目录的新改动提交入库
ok 3 - SC-04 自动转入计划提交失败保持已接受并可用原运行重试
ok 4 - SC-05 登记稿未提交时完善后开发收口合回不再冲突
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T08:07:10.117Z · /Users/adichou/Documents/src/agent-team-board · 04969f11165c1dd9b582c5bafd614cc2b888dabf · `node --test --test-name-pattern ^(?:SC-01 领取分析先把登记稿提交到 dev 再创建工作区|SC-03 自动转入计划前先把条目目录的新改动提交入库|SC-04 自动转入计划提交失败保持已接受并可用原运行重试|SC-05 登记稿未提交时完善后开发收口合回不再冲突)$ scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 领取分析先把登记稿提交到 dev 再创建工作区
ok 2 - SC-03 自动转入计划前先把条目目录的新改动提交入库
ok 3 - SC-04 自动转入计划提交失败保持已接受并可用原运行重试
ok 4 - SC-05 登记稿未提交时完善后开发收口合回不再冲突
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-004/1795939621205-dc75a37f`。
