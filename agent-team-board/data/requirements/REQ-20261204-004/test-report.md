# 测试报告 — REQ-20261204-004 AI  测试支持指定条目

- 时间：2026-12-05T15:09:34.157Z
- 执行者：zcode-loop-w9
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-004
- 上报时工作区 HEAD：3a23bf719254122701c8b4db118968c4ae00efa0

10 条关联用例全部转绿（CLI 指定领取 8、看板按条目发起 1、指定轮收尾 1），邻区自动模式用例 30/30、i18n 4/4 无回归，lint 0 错 0 警。核对确认指定条目能力已随母单 REQ-20260908-024 落地 dev（a88517b1 实现、b3a2cf2a 合入本单用例），本轮逐规格核对实现落点并留档 design.md，未改实现与测试。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T15:15:02.738Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-004 · 4e5fb3374241f69d478c22a68395a5ce94cd0065 · `npm run lint` · 通过（退出码 0）
- 2026-12-05T15:16:08.747Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-004 · 4e5fb3374241f69d478c22a68395a5ce94cd0065 · `node --test --test-name-pattern ^(?:SPEC-01 SC-01 指定领取只领到该条目|SPEC-02 SC-02 指定提示词带条目编号与指定指令|SPEC-05 SC-03 不在待测试队列或不存在时明确报错|SPEC-05 SC-04 挂起待人工的条目明确报错|SPEC-05 SC-05 认领锁被持有的条目明确报错|SPEC-05 SC-06 在途运行中指定领取明确报错|SPEC-05 SC-07 本轮已终止后指定领取明确报错|SPEC-06 SC-08 定时测试运行中指定领取暂缓并写明编号)$ scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01 SC-01 指定领取只领到该条目
ok 2 - SPEC-02 SC-02 指定提示词带条目编号与指定指令
ok 3 - SPEC-05 SC-03 不在待测试队列或不存在时明确报错
ok 4 - SPEC-05 SC-04 挂起待人工的条目明确报错
ok 5 - SPEC-05 SC-05 认领锁被持有的条目明确报错
ok 6 - SPEC-05 SC-06 在途运行中指定领取明确报错
ok 7 - SPEC-05 SC-07 本轮已终止后指定领取明确报错
ok 8 - SPEC-06 SC-08 定时测试运行中指定领取暂缓并写明编号
````

- 2026-12-05T15:16:09.349Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-004 · 4e5fb3374241f69d478c22a68395a5ce94cd0065 · `node --test --test-name-pattern ^(?:SPEC-03 SC-09 队列行按条目发起并复制指定提示词)$ scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-03 SC-09 队列行按条目发起并复制指定提示词
````

- 2026-12-05T15:16:10.692Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-004 · 4e5fb3374241f69d478c22a68395a5ce94cd0065 · `node --test --test-name-pattern ^(?:SPEC-04 SC-10 指定条目收尾后本轮自动结束)$ scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-04 SC-10 指定条目收尾后本轮自动结束
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T15:16:12.214Z · /Users/adichou/Documents/src/agent-team-board · bf849cc4ab19458dcc8e1309e7c25a6e1e19c83f · `node --test --test-name-pattern ^(?:SPEC-01 SC-01 指定领取只领到该条目|SPEC-02 SC-02 指定提示词带条目编号与指定指令|SPEC-05 SC-03 不在待测试队列或不存在时明确报错|SPEC-05 SC-04 挂起待人工的条目明确报错|SPEC-05 SC-05 认领锁被持有的条目明确报错|SPEC-05 SC-06 在途运行中指定领取明确报错|SPEC-05 SC-07 本轮已终止后指定领取明确报错|SPEC-06 SC-08 定时测试运行中指定领取暂缓并写明编号)$ scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01 SC-01 指定领取只领到该条目
ok 2 - SPEC-02 SC-02 指定提示词带条目编号与指定指令
ok 3 - SPEC-05 SC-03 不在待测试队列或不存在时明确报错
ok 4 - SPEC-05 SC-04 挂起待人工的条目明确报错
ok 5 - SPEC-05 SC-05 认领锁被持有的条目明确报错
ok 6 - SPEC-05 SC-06 在途运行中指定领取明确报错
ok 7 - SPEC-05 SC-07 本轮已终止后指定领取明确报错
ok 8 - SPEC-06 SC-08 定时测试运行中指定领取暂缓并写明编号
````

- 2026-12-05T15:16:12.739Z · /Users/adichou/Documents/src/agent-team-board · bf849cc4ab19458dcc8e1309e7c25a6e1e19c83f · `node --test --test-name-pattern ^(?:SPEC-03 SC-09 队列行按条目发起并复制指定提示词)$ scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-03 SC-09 队列行按条目发起并复制指定提示词
````

- 2026-12-05T15:16:13.818Z · /Users/adichou/Documents/src/agent-team-board · bf849cc4ab19458dcc8e1309e7c25a6e1e19c83f · `node --test --test-name-pattern ^(?:SPEC-04 SC-10 指定条目收尾后本轮自动结束)$ scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-04 SC-10 指定条目收尾后本轮自动结束
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261204-004/1796483702658-58bb8678`。
