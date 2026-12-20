# 测试报告 — REQ-20261217-008 看板装配等待改为「空闲且有时钟在等才拨时钟」，去掉固定拍数

- 时间：2026-12-17T13:19:42.992Z
- 执行者：zcode-serve-wait-realboot
- 测试框架：node:test + @playwright/test（litenvi v2：lint + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261217-008
- 上报时工作区 HEAD：bf290d4631e8bf777dc2399b3aed7802e761108d

看板装配等待改为真实时钟下启动看板、启动后再冻结时钟，拨动循环退役。完成：serve-clock 删 i_driveServeTicks/两处拨动分支/20 秒真实预算/放弃竞速，新增解冻窗口原语（i_waitForServeClose 重写 + i_runServeOnRealClock）；lite-board f_ensureServer 改为解冻→真实时钟 spawn serve→waitForClose→重冻结（起点用 liteTimer.now 记录），导出 i_ensureServer 支持独立项目根（只启动一次按根区分、不开页面），f_waitForServeClose 删除；10 个等待 serve 的用例文件按新等法调整（护栏意图不变、断言随新失败形态调整），deferred-mergeback 改用共享装配；回退 BUG-20261217-005 的 atb.mjs 启动轮询真实预算与 ATB_SERVE_BOOT_REAL_BUDGET_MS（恢复只按 25 次探测）。三点核实实跑通过（探针）：cron 自排链是唯一常驻真实定时器且冻结下不破坏稳定性；startedAt 与磁盘 mtime 同轴、冻结态再 serve 走复用不误重启；解冻窗口前后虚拟定时器数均为 0（该观察经分析轮二轮更正口径：t_pendingCount 只在未发版 litenvi 有，npm 版 1.2.0 无，不作为本单用例守护）。关键时序：解冻窗口必须先于 spawn（HTTP 下发触发的 spawn 也在窗口内），否则 serve 首轮定时器被 t_unmock 丢弃挂死。新增红灯用例 SC-01（serve-realtime-boot-req-20261217-008）登记于 test-cases.md，两轮用例修订（12 例既有 + SC-01 删 t_pendingCount 断言）经分析轮 run-20261217-200628-b32f 与 run-20261217-210348-2ce7 登记确认。验证（npm 版 litenvi-node 1.2.0，与主仓一致，无本地链接）：11 个关联测试文件逐个 node --test 单跑 27 例 0 失败；npm run lint 本单改动文件 0 错 0 警、本工作区全仓 0 错 0 警（REQ-20261212-004 迁移改动已随 merge 在工作区，其 fix-timer 主仓检出当前 67 条属该单收口后清零）；8 个归属条目 test-cases.md 修订说明在位。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T14:28:44.050Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261217-008 · b2e965a6fc4079be7dc7e3f3ae59e363c235d22d · `npm run lint` · 通过（退出码 0）
- 2026-12-17T14:30:17.386Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261217-008 · b2e965a6fc4079be7dc7e3f3ae59e363c235d22d · `node --test --test-name-pattern ^(?:冻结时钟开板后时钟仍在用例设定的起点)$ scripts/tests/ui/board/serve-realtime-boot-req-20261217-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - 冻结时钟开板后时钟仍在用例设定的起点
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T14:30:18.968Z · /Users/adichou/Documents/src/agent-team-board · 3c14078a5d4b071a44019568d2763cf5ef4ea464 · `node --test --test-name-pattern ^(?:冻结时钟开板后时钟仍在用例设定的起点)$ scripts/tests/ui/board/serve-realtime-boot-req-20261217-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - 冻结时钟开板后时钟仍在用例设定的起点
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261217-008/1797517723943-5c371b44`。
