# 测试报告 — BUG-20261211-005 定时任务到期检查的留痕不准也不够：跳过原因一概写「服务未运行」，且每次到期检查无记录

- 时间：2026-12-12T03:01:46.016Z
- 执行者：zcode-dev-batch1212
- 测试框架：node:test + litenvi-node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-005
- 上报时工作区 HEAD：9b3d7a8c35bdbf822483594c5f5c8b0d2cc32948

跳过原因按实际情形写准（EXPECT-01，前轮实现）：按进程加载时刻与触发分钟先后区分「服务启动前已错过/运行中未检查到」，取不到写中性表述，不再一概写「服务未运行」；文案只落账本 reason，不做页面展示（人工确认）。到期检查逐次留痕（EXPECT-02，本轮实现，载体与裁剪经 2026-12-12 人工确认）：新增 runtime/cron/ticks.log JSON 行文件，每次检查不论结果留一行（at/verdict，任务带 taskId/triggerAt，延后跳过带原因，抛错带错误信息），只追加；超约 1MB 裁剪保留最近约一半；写入失败不拖慢检查；判定行为不变。引入来源未定位（design.md 排查过程待人工认定）。验证：lint 0 错 0 警；SC-01（1/1）与 SC-02…SC-06（5/5）全绿；护栏 cron-run-trigger 10/10、cron-tick-idle、cron-manual-dev-defer 通过；tasks 目录 cron 全量 197 条 189 过 8 未过（对照 HEAD 确认与本单无关）。同款扩散另立 BUG-20261212-005。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T03:01:51.250Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-005 · 4686becdeba689e0a7a1fd7988b71749f75aeb08 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T03:03:45.748Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-005 · 4686becdeba689e0a7a1fd7988b71749f75aeb08 · `node --test --test-name-pattern ^(?:服务运行中错过触发分钟时跳过留痕不断言服务未运行)$ scripts/tests/ui/tasks/cron-skip-reason-bug-20261211-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 服务运行中错过触发分钟时跳过留痕不断言服务未运行
````

- 2026-12-12T03:03:48.000Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-005 · 4686becdeba689e0a7a1fd7988b71749f75aeb08 · `node --test --test-name-pattern ^(?:启动运行的到期检查留一行且记录只追加|没有任务到点与错过跳过的检查各留一行|延后判定留一行并带下次尝试时刻|检查自身抛错也留一行且循环继续|留痕文件超限裁剪保留最近约一半)$ scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 启动运行的到期检查留一行且记录只追加
ok 2 - 没有任务到点与错过跳过的检查各留一行
ok 3 - 延后判定留一行并带下次尝试时刻
ok 4 - 检查自身抛错也留一行且循环继续
ok 5 - 留痕文件超限裁剪保留最近约一半
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T03:03:50.848Z · /Users/adichou/Documents/src/agent-team-board · 424f134b1d06770cb96e1c539d47aedd4d9c9496 · `node --test --test-name-pattern ^(?:服务运行中错过触发分钟时跳过留痕不断言服务未运行)$ scripts/tests/ui/tasks/cron-skip-reason-bug-20261211-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 服务运行中错过触发分钟时跳过留痕不断言服务未运行
````

- 2026-12-12T03:03:52.093Z · /Users/adichou/Documents/src/agent-team-board · 424f134b1d06770cb96e1c539d47aedd4d9c9496 · `node --test --test-name-pattern ^(?:启动运行的到期检查留一行且记录只追加|没有任务到点与错过跳过的检查各留一行|延后判定留一行并带下次尝试时刻|检查自身抛错也留一行且循环继续|留痕文件超限裁剪保留最近约一半)$ scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 启动运行的到期检查留一行且记录只追加
ok 2 - 没有任务到点与错过跳过的检查各留一行
ok 3 - 延后判定留一行并带下次尝试时刻
ok 4 - 检查自身抛错也留一行且循环继续
ok 5 - 留痕文件超限裁剪保留最近约一半
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-005/1797044511129-636c7fa2`。
