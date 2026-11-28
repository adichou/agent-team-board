# 测试报告 — REQ-20261125-001 AI 开发上报时拦截已确认测试用例的修改和删除

- 时间：2026-11-28T11:45:26.486Z
- 执行者：zcode-batch-138-5
- 测试框架：node:test + litenvi-node
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261125-001
- 上报时工作区 HEAD：c289bedff0d3580a9941ce00b78db15247ae349b

lint 通过；本单 6 例与关联既有 12 例全部通过。业务实现上一轮已合入 dev，本轮保留分析修订的测试装配，未再改源码。详见 test-report.md

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T11:45:29.321Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261125-001 · c289bedff0d3580a9941ce00b78db15247ae349b · `npm run lint` · 通过（退出码 0）
- 2026-11-28T11:45:36.327Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261125-001 · c289bedff0d3580a9941ce00b78db15247ae349b · `node --test --test-name-pattern ^(?:SC-01 经分析修订并重新认领后保护修订版|SC-02 手工上报同时发现修改和整文件删除|SC-03 批量上报发现用例改动|SC-04 批量回执发现上报后才产生的改动，原运行能重试|SC-05 重排后继续保护第一次认领的版本|SC-06 基准读取失败时拒绝上报)$ scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 经分析修订并重新认领后保护修订版
ok 2 - SC-02 手工上报同时发现修改和整文件删除
ok 3 - SC-03 批量上报发现用例改动
ok 4 - SC-04 批量回执发现上报后才产生的改动，原运行能重试
ok 5 - SC-05 重排后继续保护第一次认领的版本
ok 6 - SC-06 基准读取失败时拒绝上报
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261125-001/1795866329238-e46910c0`。
