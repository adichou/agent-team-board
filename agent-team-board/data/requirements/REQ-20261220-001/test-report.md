# 测试报告 — REQ-20261220-001 AI 开发合回后跑全量用例，需要在已合入的条目上显示全量测试中。

- 时间：2026-12-24T19:29:52.549Z
- 执行者：agent-team-board-dev-6
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-001
- 上报时工作区 HEAD：55bd518ba0571e255f3762113e23ead2da1399b0

已合入条目随全量测试运行显示「全量测试中」：/api/board 轻量直读 runtime/dispatch/loop.json，fulltestRun.status=running 时载荷带 fulltestRunning；已合入档卡片顶部与详情状态行「已合入」旁显示同款标注（data-fulltest-flag，蓝色 info-flag，悬停说明含义与消失时机，纯展示无控件），列表签名纳入该字段保证随轮询出现/消失；i18n 静态词典登记中英词条。验证：npm run lint 通过（0 错 0 警）；本单关联用例 5 例全绿，单跑循环 5 轮全过，与同族 merged-status 两文件并行 12 例全过（退出码均 0）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T22:45:38.939Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-001 · 55bd518ba0571e255f3762113e23ead2da1399b0 · `npm run lint` · 通过（退出码 0）
- 2026-12-24T22:55:52.220Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-001 · 55bd518ba0571e255f3762113e23ead2da1399b0 · `node --test --test-name-pattern ^(?:SPEC-01-01 运行中已合入卡片显示全量测试中且结束后消失|SPEC-02-01 运行中详情显示全量测试中且非运行态不显示|SPEC-04-01 全量测试中标注只属于已合入条目|SPEC-05-01 失败用例重跑进行中标注保持显示|SPEC-06-01 英文界面标注显示 Full test running)$ scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01-01 运行中已合入卡片显示全量测试中且结束后消失
ok 2 - SPEC-02-01 运行中详情显示全量测试中且非运行态不显示
ok 3 - SPEC-04-01 全量测试中标注只属于已合入条目
ok 4 - SPEC-05-01 失败用例重跑进行中标注保持显示
ok 5 - SPEC-06-01 英文界面标注显示 Full test running
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-24T22:56:01.675Z · /Users/adichou/Documents/src/agent-team-board · 2dda587f07b6c7172675505f4c3624a73fcf43c6 · `node --test --test-name-pattern ^(?:SPEC-01-01 运行中已合入卡片显示全量测试中且结束后消失|SPEC-02-01 运行中详情显示全量测试中且非运行态不显示|SPEC-04-01 全量测试中标注只属于已合入条目|SPEC-05-01 失败用例重跑进行中标注保持显示|SPEC-06-01 英文界面标注显示 Full test running)$ scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01-01 运行中已合入卡片显示全量测试中且结束后消失
ok 2 - SPEC-02-01 运行中详情显示全量测试中且非运行态不显示
ok 3 - SPEC-04-01 全量测试中标注只属于已合入条目
ok 4 - SPEC-05-01 失败用例重跑进行中标注保持显示
ok 5 - SPEC-06-01 英文界面标注显示 Full test running
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261220-001/1798152338765-106c9760`。
