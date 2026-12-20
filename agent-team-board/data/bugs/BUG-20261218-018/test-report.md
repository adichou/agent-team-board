# 测试报告 — BUG-20261218-018 BUG-20261218-013 合回后 worktree-cleanup 命令恒报成功且退出码为 0，主干全量测试新增 31 条失败

- 时间：2026-12-18T14:48:42.220Z
- 执行者：zcode-bug18-rework
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-018
- 上报时工作区 HEAD：4efb301fbded226066a10a6ceee2542e3eb7781f

复工上报：修复与 7 条已确认用例修订均已在停放工作区完成并验证（停放提交 a54736cd4，登记版即本轮认领基线，本轮未再动任何用例正文），产品代码仅 scripts/atb.mjs:579 一处补 await。重新认领后系统自动同步 fix-timer（合并 fcd075ed2，无冲突；REQ-20261125-004、REQ-20261201-003 的 test-cases.md 主干修订备注与本单修订登记自动并集保留，无残留冲突标记）。验证结果：npm run lint 0 错 0 警；新用例 scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs 4/4 全绿；31 条既有用例全部恢复——第一类 24 条（产品回归随 await 修复转绿）：worktree-lifecycle-req-20261125-005 69/69（含 17）、worktree-reverify-bug-20261129-008 7/7（含 SC-01～05）、worktree-cleanup-release-bug-20261204-004 20/20（含 SC-09）、closeout-lock-dead-holder-bug-20261217-011 2/2（含 SC-1）；第二类 6 条（夹具清单 name 覆盖）：dev-report-spec-mapping-req-20261201-003 9/9（含 SC-01/04）、case-registration-req-20261125-004 16/16（含 SC-01/04）、spec-mapping-no-dedicated-case-req-20260916-008 24/24（含用例 12）、autoplan-doc-commit-bug-20261129-004 6/6（含 SC-05）；第三类 1 条：worktree-reverify-async-bug-20261202-007 8/8（含修订版 SC-13 真杀第一实例：liteProcess.kill 结束收口锁持有者、ESRCH 接管，断言意图不变）。工作区全量 npm test：2281 条，通过 2278、失败 3——均为范围外已知失败：scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs 1 条（litenvi-node 1.2.0 缺 liteTimer.t_pendingCount）、scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs SC-07/SC-08 偶发（「检视中」文案竞态，单跑通过）；BUG-20261218-017 合回的 11 条全绿，无本单引入失败。引入来源：BUG-20261218-013（提交 39ee05b7c，收口锁异步化后调用处漏 await）。修订授权依据：本单 test-cases.md「已确认用例修订登记」（SC-13 及 4 处夹具 name 覆盖）。git 不可用时同仓合回被误拒的边界经评估不纳入本单，见 README「待人工确认」。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T14:48:42.616Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-018 · 4efb301fbded226066a10a6ceee2542e3eb7781f · `npm run lint` · 通过（退出码 0）
- 2026-12-18T14:50:12.519Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-018 · 4efb301fbded226066a10a6ceee2542e3eb7781f · `node --test --test-name-pattern ^(?:SC-01 无清理记录时如实拒绝并提示，不伪报成功|SC-02 无清理记录时 --json 不输出空成功对象|SC-03 清理失败时如实回报原因并非 0 退出|SC-04 清理成功后关闭待人工确认提交的挂起)$ scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 无清理记录时如实拒绝并提示，不伪报成功
ok 2 - SC-02 无清理记录时 --json 不输出空成功对象
ok 3 - SC-03 清理失败时如实回报原因并非 0 退出
ok 4 - SC-04 清理成功后关闭待人工确认提交的挂起
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T14:50:13.444Z · /Users/adichou/Documents/src/agent-team-board · 89d347e58153465ce8533b507563da5c681cc8b5 · `node --test --test-name-pattern ^(?:SC-01 无清理记录时如实拒绝并提示，不伪报成功|SC-02 无清理记录时 --json 不输出空成功对象|SC-03 清理失败时如实回报原因并非 0 退出|SC-04 清理成功后关闭待人工确认提交的挂起)$ scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 无清理记录时如实拒绝并提示，不伪报成功
ok 2 - SC-02 无清理记录时 --json 不输出空成功对象
ok 3 - SC-03 清理失败时如实回报原因并非 0 退出
ok 4 - SC-04 清理成功后关闭待人工确认提交的挂起
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-018/1797605322466-9026be0d`。
