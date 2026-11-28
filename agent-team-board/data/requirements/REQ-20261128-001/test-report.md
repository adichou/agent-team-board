# 测试报告 — REQ-20261128-001 条目现场双闸自动落盘：移入计划时提交条目文档，report 收口收编现场后自动合回 dev

- 时间：2026-11-28T10:14:41.285Z
- 执行者：zcode-batch-137-21
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261128-001
- 上报时工作区 HEAD：0c422467e06d0d29c93a7756536fd11f22a73e64

双闸自动落盘落地。源头闸：accepted→planned 时系统先提交条目目录文档差异（doc: 标题 单号），提交失败阻止移入计划、状态保持已接受；兜底闸：report 同步前按停放待遇保存工作区现场，合回前补交主仓条目目录内本单文档（doc 组）。TDD：SC-PLAN-01/02、SC-05、SC-SAVE-01 先红后绿；worktree-lifecycle 40 例全绿，bin/agent 79 例全绿，其余关联组经 HEAD 基线对照零回归（11+2 失败为既有）。npm run lint 全量 0 诊断。未测量覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T10:49:57.625Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261128-001 · 042fddd857712a737629c7227f18a1e763cd28d5 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T10:50:04.952Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261128-001 · 042fddd857712a737629c7227f18a1e763cd28d5 · `node --test --test-name-pattern ^(?:SC-PLAN-01 移入计划只提交条目文档|SC-PLAN-02 文档提交失败保留已接受状态|SC-05 在工作区开发时看板目录不出现本单改动；看板目录的本单草稿随上报保存|SC-SAVE-01 上报同步前保存条目工作区文档)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 在工作区开发时看板目录不出现本单改动；看板目录的本单草稿随上报保存
ok 2 - SC-PLAN-01 移入计划只提交条目文档
ok 3 - SC-PLAN-02 文档提交失败保留已接受状态
ok 4 - SC-SAVE-01 上报同步前保存条目工作区文档
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261128-001/1795862997480-36d355a2`。
