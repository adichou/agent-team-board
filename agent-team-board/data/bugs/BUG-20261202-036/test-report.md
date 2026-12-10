# 测试报告 — BUG-20261202-036 定时任务变异测试按文件判定：一条断言失败就让同文件里跑绿的用例不再复跑、不提 Bug

- 时间：2026-12-03T00:34:20.678Z
- 执行者：zcode-exec-1203-main
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路；界面用例 Playwright 断言）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-036
- 上报时工作区 HEAD：56a381c1700d1ee4196d5b6717c3780726de8ef5

变异阶段改为逐用例判定（scripts/lib/cron-tasks.mjs）：①每轮 TAP 按 ok/not ok 合并后的出现顺序给每条用例算识别键（用例名#同名序），跨轮按识别键归并，结论为 failed / unstable / unverified / stable-green；②复跑条件改为「核验范围内还有未定案的用例且未满三轮」，全部定案可提前结束；③账本新增 caseVerdicts 与 bugIds，文件级 status 取最严，含跑绿用例的文件不再记成 failed，运行记录 bugIds 汇总全部跑绿 Bug；④每条稳定跑绿用例各自提单或追加，去重按识别键整行相等匹配；⑤运行详情新增「变异测试逐用例结论」段，复制文本同步，i18n 补词条。TDD：本单 6 例全绿；关联回归 40 例全绿（首轮 4 例回归——逐用例提单未排除迁移跑绿文件——已修正）；i18n 4 例绿；eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T00:37:05.050Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-036 · 06739685514937d1d7171711a509b85a48fb518a · `npm run lint` · 通过（退出码 0）
- 2026-12-03T00:41:05.240Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-036 · 06739685514937d1d7171711a509b85a48fb518a · `node --test --test-name-pattern ^(?:SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug|SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug|SC-C05 范围内用例全部定案后不再复跑|SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug|SC-C03 同名用例按识别键区分各自提 Bug|SC-C06 运行详情按用例逐条显示结论并可复制)$ scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug
ok 2 - SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug
ok 3 - SC-C03 同名用例按识别键区分各自提 Bug
ok 4 - SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug
ok 5 - SC-C05 范围内用例全部定案后不再复跑
ok 6 - SC-C06 运行详情按用例逐条显示结论并可复制
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T00:41:10.228Z · /Users/adichou/Documents/src/agent-team-board · 4cdbaf0273a1a3ed268a656a56a50b7bfedfbb1b · `node --test --test-name-pattern ^(?:SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug|SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug|SC-C05 范围内用例全部定案后不再复跑|SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug|SC-C03 同名用例按识别键区分各自提 Bug|SC-C06 运行详情按用例逐条显示结论并可复制)$ scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug
ok 2 - SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug
ok 3 - SC-C03 同名用例按识别键区分各自提 Bug
ok 4 - SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug
ok 5 - SC-C05 范围内用例全部定案后不再复跑
ok 6 - SC-C06 运行详情按用例逐条显示结论并可复制
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-036/1796258061067-3a55854f`。
