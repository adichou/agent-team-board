# 测试报告 — BUG-20261128-004 条目进入已计划时，待人工确认分析的活动记录没有随完成闭环，已完成的单仍显示在待人工确认里

- 时间：2026-11-28T23:33:09.429Z
- 执行者：zcode-batch-143-main
- 测试框架：node:test
- 覆盖率：0%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-004
- 上报时工作区 HEAD：b73ead31ba8ccf9ac8fb7ee92a9f8409dcb84360

条目进入已计划三条路（人工置为已计划/开发中退回已计划/待人工决策复工）统一接入分析确认记录处理：waiting 未作答记录前置拦截拒绝进入已计划（零附带变化），confirmed 已确认续跑记录随进入已计划闭环 closed-done 并留痕；网页端重复移入已计划幂等放行；确认续跑交接形态（retryItems 指向的 interrupted 运行）允许补记失败回执且不改写已闭环记录。本单 13 用例全绿（先跑红 12 失败），lint 通过，相关 confirm/refine/transitions/holds/scheduling 回归通过；已解决与 dev 的 README 冲突（保留分析轮版本）后重新上报。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T23:33:17.341Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-004 · b73ead31ba8ccf9ac8fb7ee92a9f8409dcb84360 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T23:33:25.212Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-004 · b73ead31ba8ccf9ac8fb7ee92a9f8409dcb84360 · `node --test --test-name-pattern ^(?:看板移入已计划后已确认续跑的分析记录随计划闭环|终端置为已计划后分析记录闭环且确认清单不再列出|开发中退回已计划后已确认续跑的分析记录随计划闭环|看板详情页移入计划后任务页不再显示该待人工确认卡片|移入已计划只闭环本条目的分析记录|重复移入已计划不重复闭环|记录随计划闭环后分析运行失败收尾不改写该记录|未作答的分析记录阻止待人工决策复工且补答后可复工|未作答的分析记录阻止终端置为已计划且不留附带变化|未作答的分析记录阻止看板移入计划并显示同样的提示|仅有作答草稿未确认继续时仍阻止置为已计划|未作答的分析记录阻止开发中退回已计划)$ scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 看板移入已计划后已确认续跑的分析记录随计划闭环
ok 2 - 终端置为已计划后分析记录闭环且确认清单不再列出
ok 3 - 开发中退回已计划后已确认续跑的分析记录随计划闭环
ok 4 - 看板详情页移入计划后任务页不再显示该待人工确认卡片
ok 5 - 移入已计划只闭环本条目的分析记录
ok 6 - 重复移入已计划不重复闭环
ok 7 - 记录随计划闭环后分析运行失败收尾不改写该记录
ok 8 - 未作答的分析记录阻止终端置为已计划且不留附带变化
ok 9 - 未作答的分析记录阻止看板移入计划并显示同样的提示
ok 10 - 仅有作答草稿未确认继续时仍阻止置为已计划
ok 11 - 未作答的分析记录阻止开发中退回已计划
ok 12 - 未作答的分析记录阻止待人工决策复工且补答后可复工
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-004/1795908797242-a5e53ac8`。
