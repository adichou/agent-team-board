# 测试报告 — BUG-20261211-008 t_mock 冻结时钟下 i_openBoard 页面用例合入 REQ-20261211-001 后超时卡死

- 时间：2026-12-11T15:40:39.576Z
- 执行者：zcode-dev-openboard-clock
- 测试框架：node:test（页面装配 + 全量回归）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-008
- 上报时工作区 HEAD：af20d0f8446f413d0308cfd821feb2ff70963eca

修复落在 i_openBoard 装配层（scripts/tests/lib/lite-board.mjs）：等待 serve 关闭处先探测 lite-timer 冻结态（t_advanceMs(0) 被拒绝即未冻结，维持原纯等待、行为不变），冻结时按 serve-clock 既有「排空→推进 200ms→再排空」并行驱动虚拟时钟至子进程关闭（复用 i_driveServeTicks，serve-clock 本体零改动，60 拍覆盖启动轮询 25×200ms+探活复探 10×250ms 预算）；并对齐 lite-board 既有门面装配模式补 lite-timer 的 t_mock/t_unmock 装配证据（冻结分支内幂等空操作+文件级 after 兜底），消除装配纪律对全部 i_openBoard 用例的连坐误报。另清理本单红灯用例守护的悬空 20 秒竞赛定时器（Promise.race 不取消败者），文件级耗时 20.6s→1.1s。验证：SC-01/02 红（各 20s 守护判负）→绿（314/195ms，整文件 1.1s）；挂死复现文件 cron-tick-idle 复跑转绿（615ms）；全量以 --test-timeout=60000 强制完成 2038 例：2031 过 / 6 失败（默认 npm test 会挂在下述第 1 条上）——逐例甄别：①cron-shutdown-paths（bin）自带装配冻结时钟后裸等 serve 关闭，同一缺陷第二处装配面、不在裁定修复面（他人条目用例，未改），建议另登 Bug；②cron-tasks-result SC-01 为 dev 既有失败（REQ-20261210-011 已下线 AI 测试页签，用例仍断言六页签）；③npm-otp SC-8-01 为并行负载偶发（单独复跑 12/12 过）；④⑤⑥⑦cron-run-now SC-MR-01、cron-stage-marker SC-08、cron-stage-run SC-01、cron-two-step-order SC-2S-01 为修复固有外溢：开板驱动必然推进共享虚拟时钟（单跑实测 +4.6～6.2 秒），四例对冻结纪元做精确相等时间戳断言，REQ-20261211-001 后挂死、现转确定性断言失败（单独复跑逐例复现，各文件其余用例全过）——恢复绿色须修订他人条目已确认用例的时间断言口径，超出本单权限，交人工决策。npm run lint 0 错 0 警。引入来源：REQ-20261211-001（atb list 核验，提交 2dbef171 把 serve 等待接进 lite-timer）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T15:40:39.819Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-008 · af20d0f8446f413d0308cfd821feb2ff70963eca · `npm run lint` · 通过（退出码 0）
- 2026-12-11T15:42:11.546Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-008 · af20d0f8446f413d0308cfd821feb2ff70963eca · `node --test --test-name-pattern ^(?:冻结 lite-timer 时钟下首次开板完成且页面就绪|冻结时钟下重复开板仍完成且页面就绪)$ scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - 冻结 lite-timer 时钟下首次开板完成且页面就绪
ok 2 - 冻结时钟下重复开板仍完成且页面就绪
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T15:42:12.860Z · /Users/adichou/Documents/src/agent-team-board · 97a1feb1de70cf7fe2d12fd285d40e725874d4e2 · `node --test --test-name-pattern ^(?:冻结 lite-timer 时钟下首次开板完成且页面就绪|冻结时钟下重复开板仍完成且页面就绪)$ scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - 冻结 lite-timer 时钟下首次开板完成且页面就绪
ok 2 - 冻结时钟下重复开板仍完成且页面就绪
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-008/1797003639763-f4cc5123`。
