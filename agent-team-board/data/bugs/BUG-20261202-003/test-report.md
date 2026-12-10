# 测试报告 — BUG-20261202-003 看板页面的主轮询没有在途保护：上一轮请求没返回就每 2 秒再发一次，接口一变慢请求就堆积到连接上限

- 时间：2026-12-02T05:31:07.695Z
- 执行者：zcode-board-poll-guard
- 测试框架：node --test（Playwright 页面用例，真实 2 秒轮询）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-003
- 上报时工作区 HEAD：c564791ce356049343fea385fad8ffa49ff5ac95

根因：board.mjs 的主轮询用 setInterval 固定每 2 秒触发，没有在途标记，接口变慢时请求逐轮叠加；引入来源未定位（固定节拍最早见于巨型提交 6f2ead60，见 design）。修复：周期回调加在途标记，上一轮没结束跳过本次触发，并返回本轮 promise。lint 通过；本单 2 条用例通过（修复前均为断言红灯）；相关 17 个测试文件 184 条中 180 通过，4 条失败为修复前已存在的无关失败。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T05:31:07.947Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-003 · c564791ce356049343fea385fad8ffa49ff5ac95 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T05:32:06.200Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-003 · c564791ce356049343fea385fad8ffa49ff5ac95 · `node --test --test-name-pattern ^(?:testBoardPollSkipsWhileListRequestInFlight|testBoardPollResumesNormalRhythmAfterSlowPeriod)$ scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - testBoardPollSkipsWhileListRequestInFlight
ok 2 - testBoardPollResumesNormalRhythmAfterSlowPeriod
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T05:32:47.262Z · /Users/adichou/Documents/src/agent-team-board · 0a06313487ad4895e1b1873e51ed494cf6e4d43b · `node --test --test-name-pattern ^(?:testBoardPollSkipsWhileListRequestInFlight|testBoardPollResumesNormalRhythmAfterSlowPeriod)$ scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - testBoardPollSkipsWhileListRequestInFlight
ok 2 - testBoardPollResumesNormalRhythmAfterSlowPeriod
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-003/1796189467875-63cbe964`。
