# 测试报告 — BUG-20261215-002 场景登记的「对应」标记只认 SPEC 编号，Bug 条目的已覆盖场景无法登记为对应到用例

- 时间：2026-12-15T23:21:59.421Z
- 执行者：dev-d1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-002
- 上报时工作区 HEAD：9e1beba818cb4912d1c347012228c4bc5f1fdf90

复工复核轮：实现沿用上一轮已保存现场（分支提交 aa394624，无新增改动）；场景登记「对应」核验按条目类型分口径，Bug 条目认 EXPECT 编号、报错与提示按 Bug 出文案、SKILL.md 补 Bug 写法。npm run lint 通过（0 错误 0 警告），本单关联用例 24/24 通过（bug gate 4 例 + 技能守护 14 例 + 需求口径回归 6 例）。引入来源：REQ-20261212-003。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:01:17.482Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-002 · 69468645fa5736b63323b7df74ffeed973affe88 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:02:56.365Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-002 · 69468645fa5736b63323b7df74ffeed973affe88 · `node --test --test-name-pattern ^(?:BUG 对应 EXPECT 与 SC 完成成功|BUG 对应引用预期编号落空完成被拒|BUG 对应引用用例编号落空完成被拒|BUG 缺预期编号按 EXPECT 写法提示)$ scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG 对应 EXPECT 与 SC 完成成功
ok 2 - BUG 对应引用预期编号落空完成被拒
ok 3 - BUG 对应引用用例编号落空完成被拒
ok 4 - BUG 缺预期编号按 EXPECT 写法提示
````

- 2026-12-16T00:02:56.788Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-002 · 69468645fa5736b63323b7df74ffeed973affe88 · `node --test --test-name-pattern ^(?:SC-14 分析技能写明 Bug 条目对应 EXPECT 预期行为的标记写法)$ scripts/tests/config/atb-refine.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-14 分析技能写明 Bug 条目对应 EXPECT 预期行为的标记写法
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:02:57.296Z · /Users/adichou/Documents/src/agent-team-board · 5b4509ce042d8d36bcfe3fc72b8c275fcfce3903 · `node --test --test-name-pattern ^(?:BUG 对应 EXPECT 与 SC 完成成功|BUG 对应引用预期编号落空完成被拒|BUG 对应引用用例编号落空完成被拒|BUG 缺预期编号按 EXPECT 写法提示)$ scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG 对应 EXPECT 与 SC 完成成功
ok 2 - BUG 对应引用预期编号落空完成被拒
ok 3 - BUG 对应引用用例编号落空完成被拒
ok 4 - BUG 缺预期编号按 EXPECT 写法提示
````

- 2026-12-16T00:02:57.699Z · /Users/adichou/Documents/src/agent-team-board · 5b4509ce042d8d36bcfe3fc72b8c275fcfce3903 · `node --test --test-name-pattern ^(?:SC-14 分析技能写明 Bug 条目对应 EXPECT 预期行为的标记写法)$ scripts/tests/config/atb-refine.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-14 分析技能写明 Bug 条目对应 EXPECT 预期行为的标记写法
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-002/1797379277376-1dbc777f`。
