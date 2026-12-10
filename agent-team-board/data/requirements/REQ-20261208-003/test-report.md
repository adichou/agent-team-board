# 测试报告 — REQ-20261208-003 版本计划合并入 main 时，所选提交依赖的无条目归属提交自动纳入计划一并合入，未被依赖的不纳入

- 时间：2026-12-07T19:00:13.364Z
- 执行者：sess_subagent_agent_f38eb3c6-999c-4d2a-93ed-ba976da30fa6
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-003
- 上报时工作区 HEAD：c4a50ed99da7e660148d593c9d642ce543496df0

依赖判定叠加隔离合并重放循环：冲突时按冲突文件∩无条目归属自动纳入（祖先序插队重放、dep 行留账 merge.replays、merge.depsIncluded 按 hash 去重累积）；有条目归属前置不纳入并点名诊断；合并页新增只读 bld-iso-auto 区块、i18n 中英同步。本单 7 例红灯先行实现后 7/7 绿；lint 改动文件 --max-warnings 0 退出 0；既有 merge-snapshot 6/6、workflows 21/21、local-deps 15/15、publish 10/10、service-contract 9/9、i18n-wiring 4/4 保持绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T19:00:16.028Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-003 · c4a50ed99da7e660148d593c9d642ce543496df0 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T19:01:38.011Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-003 · c4a50ed99da7e660148d593c9d642ce543496df0 · `node --test --test-name-pattern ^(?:SC-DEPS-01 试重放判定并自动纳入被依赖提交|SC-DEPS-02 依赖纳入留账与重放证据|SC-DEPS-03 合并页依赖纳入区块展示|SC-DEPS-04 不被依赖的未选祖先不纳入|SC-DEPS-05 重试幂等不重复执行|SC-DEPS-06 有条目归属前置点名诊断|SC-DEPS-07 执行隔离与工作区不受影响)$ scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DEPS-01 试重放判定并自动纳入被依赖提交
ok 2 - SC-DEPS-02 依赖纳入留账与重放证据
ok 3 - SC-DEPS-03 合并页依赖纳入区块展示
ok 4 - SC-DEPS-04 不被依赖的未选祖先不纳入
ok 5 - SC-DEPS-05 重试幂等不重复执行
ok 6 - SC-DEPS-06 有条目归属前置点名诊断
ok 7 - SC-DEPS-07 执行隔离与工作区不受影响
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T19:01:42.239Z · /Users/adichou/Documents/src/agent-team-board · 069db1cf9bbb7f4b62be54d8bdd2c533167a5efd · `node --test --test-name-pattern ^(?:SC-DEPS-01 试重放判定并自动纳入被依赖提交|SC-DEPS-02 依赖纳入留账与重放证据|SC-DEPS-03 合并页依赖纳入区块展示|SC-DEPS-04 不被依赖的未选祖先不纳入|SC-DEPS-05 重试幂等不重复执行|SC-DEPS-06 有条目归属前置点名诊断|SC-DEPS-07 执行隔离与工作区不受影响)$ scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DEPS-01 试重放判定并自动纳入被依赖提交
ok 2 - SC-DEPS-02 依赖纳入留账与重放证据
ok 3 - SC-DEPS-03 合并页依赖纳入区块展示
ok 4 - SC-DEPS-04 不被依赖的未选祖先不纳入
ok 5 - SC-DEPS-05 重试幂等不重复执行
ok 6 - SC-DEPS-06 有条目归属前置点名诊断
ok 7 - SC-DEPS-07 执行隔离与工作区不受影响
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261208-003/1796670015966-2b9805ac`。
