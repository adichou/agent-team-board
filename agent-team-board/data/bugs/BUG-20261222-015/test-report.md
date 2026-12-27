# 测试报告 — BUG-20261222-015 删除根文档「暂不进 dev」反向声明（atb:root-docs-hold）：带回主仓的路径连同卡死风险一并下线

- 时间：2026-12-22T15:27:05.555Z
- 执行者：dev-atb-21
- 测试框架：Node.js (node:test + ESLint)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015
- 上报时工作区 HEAD：669370e7f5d9d546b669c511edbbbf180b323d0f

按分析轮重落基线复工续跑：删除 atb:root-docs-hold 反向声明与旧登记标记 atb:root-docs 及根文档带回主仓路径（引入来源 BUG-20261221-008）。源码 scripts/lib/worktree.mjs 删 f_heldRootDocsOf/f_registeredRootDocsOf/groups.rootDocs 及消费点，i_rootDocDestinationsOf 保留并收窄签名恒 dev-doc-group，batch.mjs 调用点同步；根 AGENTS 中英文与 atb-req 三份分发文档说明检索归零；6 个受影响测试文件按新行为改写（17 例改写已经分析轮确认入基线，本次零新增用例）。真实验证：npm run lint（eslint . --max-warnings 0）0 错误 0 警告；本单关联 7 个测试文件单跑 103/103 全绿（红灯 2 + 008 单 3 + 003 单 5 + 文档守护 4 + 清理 20 + 生命周期 69）。未跑全量（v2 口径）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T01:41:51.515Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `npm run lint` · 通过（退出码 0）
- 2026-12-23T01:43:52.156Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `node --test --test-name-pattern ^(?:EXPECT-02 反向声明不再把根文档挡在 dev 外，去向清单无 held)$ scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-02 反向声明不再把根文档挡在 dev 外，去向清单无 held
````

- 2026-12-23T01:43:52.607Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `node --test --test-name-pattern ^(?:BUG-20261203-006 整理后根文档随组提交与退回文件不拦截合回|BUG-20261203-006 遗留路径与已分组根文档并存时只点名遗留并停下合回)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261203-006 整理后根文档随组提交与退回文件不拦截合回
ok 2 - BUG-20261203-006 遗留路径与已分组根文档并存时只点名遗留并停下合回
````

- 2026-12-23T01:43:53.056Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `node --test --test-name-pattern ^(?:EXPECT-04 执行规范写明根文档一律随收口进 dev（声明下线）|EXPECT-04 收尾规则写明一律进 dev、无暂不进 dev 出口)$ scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-04 执行规范写明根文档一律随收口进 dev（声明下线）
ok 2 - EXPECT-04 收尾规则写明一律进 dev、无暂不进 dev 出口
````

- 2026-12-23T01:43:53.441Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `node --test --test-name-pattern ^(?:SC-02 写明根文档一律进 dev、无暂不进 dev 出口)$ scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 写明根文档一律进 dev、无暂不进 dev 出口
````

- 2026-12-23T01:43:53.727Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `node --test --test-name-pattern ^(?:SC-01 根文档与源码一起随收口提交进 dev|SC-02 仅改根文档时收口照常并提交文档|SC-03 未写标记的根文档随收口进 dev，子目录文档维持业务归组)$ scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 根文档与源码一起随收口提交进 dev
ok 2 - SC-02 仅改根文档时收口照常并提交文档
ok 3 - SC-03 未写标记的根文档随收口进 dev，子目录文档维持业务归组
````

- 2026-12-23T01:43:54.274Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-015 · 8f53c40fa2016160ed309e1dd4c85ea191f3a8d5 · `node --test --test-name-pattern ^(?:SC-01 写了反向声明的根文档改动照常进 dev|SC-02 反向声明与旧登记标记同写不再有 hold 优先)$ scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 写了反向声明的根文档改动照常进 dev
ok 2 - SC-02 反向声明与旧登记标记同写不再有 hold 优先
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T01:43:55.329Z · /Users/adichou/Documents/src/agent-team-board · ec3081cd8caf66eb4feecaeb46fcec94ed521196 · `node --test --test-name-pattern ^(?:EXPECT-02 反向声明不再把根文档挡在 dev 外，去向清单无 held)$ scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-02 反向声明不再把根文档挡在 dev 外，去向清单无 held
````

- 2026-12-23T01:43:59.241Z · /Users/adichou/Documents/src/agent-team-board · ec3081cd8caf66eb4feecaeb46fcec94ed521196 · `node --test --test-name-pattern ^(?:BUG-20261203-006 整理后根文档随组提交与退回文件不拦截合回|BUG-20261203-006 遗留路径与已分组根文档并存时只点名遗留并停下合回)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261203-006 整理后根文档随组提交与退回文件不拦截合回
ok 2 - BUG-20261203-006 遗留路径与已分组根文档并存时只点名遗留并停下合回
````

- 2026-12-23T01:44:02.968Z · /Users/adichou/Documents/src/agent-team-board · ec3081cd8caf66eb4feecaeb46fcec94ed521196 · `node --test --test-name-pattern ^(?:EXPECT-04 执行规范写明根文档一律随收口进 dev（声明下线）|EXPECT-04 收尾规则写明一律进 dev、无暂不进 dev 出口)$ scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-04 执行规范写明根文档一律随收口进 dev（声明下线）
ok 2 - EXPECT-04 收尾规则写明一律进 dev、无暂不进 dev 出口
````

- 2026-12-23T01:44:04.523Z · /Users/adichou/Documents/src/agent-team-board · ec3081cd8caf66eb4feecaeb46fcec94ed521196 · `node --test --test-name-pattern ^(?:SC-02 写明根文档一律进 dev、无暂不进 dev 出口)$ scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 写明根文档一律进 dev、无暂不进 dev 出口
````

- 2026-12-23T01:44:05.361Z · /Users/adichou/Documents/src/agent-team-board · ec3081cd8caf66eb4feecaeb46fcec94ed521196 · `node --test --test-name-pattern ^(?:SC-01 根文档与源码一起随收口提交进 dev|SC-02 仅改根文档时收口照常并提交文档|SC-03 未写标记的根文档随收口进 dev，子目录文档维持业务归组)$ scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 根文档与源码一起随收口提交进 dev
ok 2 - SC-02 仅改根文档时收口照常并提交文档
ok 3 - SC-03 未写标记的根文档随收口进 dev，子目录文档维持业务归组
````

- 2026-12-23T01:44:09.198Z · /Users/adichou/Documents/src/agent-team-board · ec3081cd8caf66eb4feecaeb46fcec94ed521196 · `node --test --test-name-pattern ^(?:SC-01 写了反向声明的根文档改动照常进 dev|SC-02 反向声明与旧登记标记同写不再有 hold 优先)$ scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 写了反向声明的根文档改动照常进 dev
ok 2 - SC-02 反向声明与旧登记标记同写不再有 hold 优先
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-015/1797989954039-06bc6d2c`。
