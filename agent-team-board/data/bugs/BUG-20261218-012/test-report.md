# 测试报告 — BUG-20261218-012 合回后全量测试在 pretest lint 阶段失败时被记为通过

- 时间：2026-12-18T08:37:19.468Z
- 执行者：sess_subagent_agent_b80bf096-296f-49f1-8e5a-c2791820dcf9
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-012
- 上报时工作区 HEAD：884c5b428a20552921f9d3f166451925a7ca7c2f

修复：全量测试 pretest lint 阶段失败（非 0 退出、无任何 TAP 用例结果）时如实写明「测试未执行」——scripts/lib/batch.mjs f_runRoundFullTest 失败留痕 reason 保留「npm test 退出码 N」前缀并追加「测试未执行」说明、留痕加 testsNotRun 标记，f_fulltestNotice 在「真实失败」后附说明（unmerged 与常规两出口一致），f_writeFullTestLog 日志头加「注记：测试未执行…」行；判定口径与定时任务通路一致（输出中没有任何 ok/not ok 用例行），状态仍为 failed、申报校验与 Swift 通路不变。验证：先红后绿（2 条登记用例 SC-01/SC-02 修复前 0 过 2 红、修复后 2 过 0 红）；npm run lint 0 错误 0 警告；关联既有用例 17 个文件 73 条全绿无回归。无新增用例，无 litenvi 能力缺口。引入来源：BUG-20261212-010（合回后自动全量测试留痕）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T08:37:19.840Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-012 · 884c5b428a20552921f9d3f166451925a7ca7c2f · `npm run lint` · 通过（退出码 0）
- 2026-12-18T08:38:51.770Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-012 · 884c5b428a20552921f9d3f166451925a7ca7c2f · `node --test --test-name-pattern ^(?:SC-01 pretest失败留痕写明测试未执行|SC-02 失败轮次notice写明测试未执行且申报校验保持)$ scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 pretest失败留痕写明测试未执行
ok 2 - SC-02 失败轮次notice写明测试未执行且申报校验保持
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T08:38:52.767Z · /Users/adichou/Documents/src/agent-team-board · 1e81523cc3393fd983734b7e8670db25f5599044 · `node --test --test-name-pattern ^(?:SC-01 pretest失败留痕写明测试未执行|SC-02 失败轮次notice写明测试未执行且申报校验保持)$ scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 pretest失败留痕写明测试未执行
ok 2 - SC-02 失败轮次notice写明测试未执行且申报校验保持
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-012/1797583039725-28a2b18d`。
