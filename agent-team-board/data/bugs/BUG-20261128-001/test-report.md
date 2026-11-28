# 测试报告 — BUG-20261128-001 工作区合回后复验生成的报告文档不留痕提交，残留在主工作区

- 时间：2026-11-28T15:46:58.841Z
- 执行者：zcode-batch-142-3
- 测试框架：node:test、ESLint
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-001
- 上报时工作区 HEAD：b9c11ec27bdde9490065c570f42011ce1aded660

复用停放修复：合回后分别留痕提交检视报告和测试报告，仅提交本条目文件，内容无差异跳过。复验失败仍留痕，重试只补未完成的步骤，识别人工补交或中断前未登记的报告提交。按已确认决策保留 dev 上四个无关用例和本单分析确认的修订。本轮 npm run lint 全项目通过，node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs 48/48 通过，均退出 0。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T15:47:10.894Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-001 · b9c11ec27bdde9490065c570f42011ce1aded660 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T15:47:18.257Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-001 · b9c11ec27bdde9490065c570f42011ce1aded660 · `node --test --test-name-pattern ^(?:SC-POST-REPORT-01 合回复验后的报告写入目标提交|SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交|SC-POST-REPORT-06 检视报告提交失败后人工补提交，重试不重复提交检视|SC-POST-REPORT-07 报告提交后提交号未登记时中断，重试仍完成收口)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-POST-REPORT-01 合回复验后的报告写入目标提交
ok 2 - SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交
ok 3 - SC-POST-REPORT-06 检视报告提交失败后人工补提交，重试不重复提交检视
ok 4 - SC-POST-REPORT-07 报告提交后提交号未登记时中断，重试仍完成收口
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-001/1795880830751-84e485a4`。
