## q1

答复：新登一个 Bug 实施，不回退 REQ-20261211-001；修复落在 i_openBoard 装配层（scripts/tests/lib/lite-board.mjs），不并入本单。

补充说明：
- 卡死原因：REQ-20261211-001 把 scripts/atb.mjs 里 serve 的等待（f_sleepMs）改为从 litenvi-node/lite-timer.mjs 导入 setTimeout；i_openBoard 在 spawn `atb serve` 后直接 `await liteChildProcess.waitForClose(child)`，没有驱动虚拟时钟，时钟冻结时 serve 的第一轮等待永不触发，子进程不退出，整例挂到超时。
- 修复方案：在 i_openBoard 里把 waitForClose 包一层虚拟时钟驱动，口径同 scripts/tests/lib/serve-clock.mjs——「排空 → t_advanceMs 推进 → 排空」，直到子进程关闭或轮数用尽；轮数用尽直接抛「等待未落定」，不写真实时间兜底（符合 REQ-20261202-002）。
- 归属理由：修复点在 scripts/tests/lib/ 测试共享装配层，不属于 REQ-20261210-013 的改动范围；新 Bug 以 REQ-20261211-001 为来源条目。

## q2

答复：同意。先 blocked 停放现场，待上述基建 Bug 合回 dev 后，在本单工作区同步 dev、补跑 SC-3/4/8/9/10 五例，全绿后再 atb report 收口。

补充说明：停放前把现场（工作区路径、HEAD、已绿的 6 例、SC-SR-10 红转绿的证据）写入本单 test-report.md，补跑时直接接上；补跑不过不得收口，也不得修改或跳过这 5 例。
