# 测试报告 — BUG-20261205-001 认领重建工作区后测试基线不校正：dev 上他单改过的用例被误判为本单修改，上报被拦

- 时间：2026-12-06T00:00:57.204Z
- 执行者：sess_subagent_agent_77f3a2f1-82f3-438f-85f2-ab1390bb8c07
- 测试框架：node:test + litenvi-node lite 环境

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-001
- 上报时工作区 HEAD：e27650bac654c86e4a3001d812892b83449dee03

重建认领分支（worktree.mjs 新建/重建路径）同步成功后返回 baselineSync，与复用分支共用 f_refreshSyncedFiles 校正：dev 带入的他单用例改动随目标分支校正、已删除条目移出清单，本单真实改动仍被拦且只点本单用例。3 条本单用例由红转绿，lint 0 错 0 警，相邻基线/用例保护与 worktree 既有用例 99 条回归通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T00:01:14.603Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-001 · e27650bac654c86e4a3001d812892b83449dee03 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T00:02:20.634Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-001 · e27650bac654c86e4a3001d812892b83449dee03 · `node --test --test-name-pattern ^(?:SC-01 重建认领后 dev 带入的他单用例改动不算本单改动|SC-02 重建认领后 dev 已删除的用例文件条目移出基线清单|SC-03 重建认领后基线校正不包庇本单改动的已确认用例)$ scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重建认领后 dev 带入的他单用例改动不算本单改动
ok 2 - SC-02 重建认领后 dev 已删除的用例文件条目移出基线清单
ok 3 - SC-03 重建认领后基线校正不包庇本单改动的已确认用例
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T00:02:21.342Z · /Users/adichou/Documents/src/agent-team-board · c4f2fc42076ef166bfc098c2e2b3e960728dec9e · `node --test --test-name-pattern ^(?:SC-01 重建认领后 dev 带入的他单用例改动不算本单改动|SC-02 重建认领后 dev 已删除的用例文件条目移出基线清单|SC-03 重建认领后基线校正不包庇本单改动的已确认用例)$ scripts/tests/bin/agent/baseline-rebuild-bug-20261205-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重建认领后 dev 带入的他单用例改动不算本单改动
ok 2 - SC-02 重建认领后 dev 已删除的用例文件条目移出基线清单
ok 3 - SC-03 重建认领后基线校正不包庇本单改动的已确认用例
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-001/1796515274535-c0fd2924`。
