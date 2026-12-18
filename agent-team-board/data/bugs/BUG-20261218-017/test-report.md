# 测试报告 — BUG-20261218-017 REQ-20261218-006 合回后主干全量测试新增 11 条稳定失败：测试替身与夹具未随栈目录改造适配

- 时间：2026-12-18T13:02:11.337Z
- 执行者：zcode-bug17-rework
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-017
- 上报时工作区 HEAD：c59919798d99342633f8a42db11b3a2e5c91f557

复工上报：修复与 7 条已确认用例修订均已在停放工作区完成并登记（登记版即本轮认领基线，本轮未再动用例正文），产品代码零改动。重新认领后系统自动同步 fix-timer（合并 99dc833ec，无冲突），复跑验证全部通过：npm run lint 0 错 0 警；11 条验收用例全绿——req-detail-testcase 10/10（SC-07～SC-10）、case-count-consistency 6/6（SC-11）、scripts/tests/bin/tasks/ 4 个文件逐文件全绿 1+1+3+1（SC-01～SC-06：替身由旧 npm 接线改接 eslint/node 栈命令、夹具补种 package.json）；关联回归抽样 REQ-20261218-006 改过的 scripts/tests/ui/tasks/ 6 个 cron 测试文件 44/44 全过。范围外已知失败不变：cron-idle-catchup-stop（litenvi 缺口）、retire-batch-settings SC-07（偶发）。引入来源：REQ-20261218-006（栈目录改造适配 48 个测试文件时漏掉 bin/tasks 下 4 个文件与 req-detail 夹具；另 2 条旧断言与其有意的展示行为变更冲突，2026-12-18 用户裁定改测试断言、产品代码不动）。

冲突解决上报（2026-12-18T14:22:45Z）：上一轮上报后，合回先被主工作区遗留未提交文档挡住；用户把那些文档提交进 fix-timer（7269636e8、38a88015c）后看板重试合回，系统在同步 fix-timer 时于 agent-team-board/data/bugs/BUG-20261204-006/test-cases.md 出现冲突——主干新补的「REQ-20261217-008 修订（2026-12-17，等待方式变更…）」备注与本单分析轮登记的「装配适配（2026-12-18，BUG-20261218-017 补修…）」段落在同一位置。工作区当时正处于该次合并中途（MERGE_HEAD=38a88015c），按并集口径解决：两段各自内容一字不丢全部保留（先 2026-12-17 等待方式修订、后 2026-12-18 替身改接适配，两段说的是不同的两件事，未合并成一段），冲突标记已全部清除；REQ-20261211-009/test-cases.md 由系统自动合并成功（仅并入主干新增 2 行），同样无残留标记。解决后复跑验证：npm run lint 0 错 0 警；11 条验收用例全绿——req-detail-testcase 10/10、case-count-consistency 6/6、scripts/tests/bin/tasks/ 4 个文件逐文件 1+1+3+1 全过。本轮只动了冲突文档文件，未改任何用例正文与测试代码。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T14:34:53.893Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-017 · d34a301c719245a5bd3186aa2e211af78c55dfe4 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-017/1797604493757-178ea5e0`。
