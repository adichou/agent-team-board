# 测试报告 — BUG-20261222-007 自建守卫夹具的 node_modules 链接指向仓库根：条目工作区布局下悬空，守卫拦截类用例 fail-open

- 时间：2026-12-22T14:46:27.711Z
- 执行者：dev-atb-12
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007
- 上报时工作区 HEAD：2dc76d1608deedaa6740c3bd295ec26b1f8f54e3

自建守卫夹具装配修复：8 个文件世界根 node_modules 链接目标改 i_dependencyRoot()（EXPECT-01），6 个经模拟 Agent 的文件排除清单补 i_dependencyExcludeRoots()（EXPECT-02）；守卫源码与用例断言未动、无新增用例。验证：条目工作区布局 node --test 逐个跑 8 个文件 41 例全绿（EXPECT-03，Cannot find package litenvi-node 与「依赖未准备：cron-parser」两处旧报错消失）；主仓布局等价复跑（git archive dev 导出 + 主仓 node_modules 软链，不写主仓源码）41 例全绿不回归（EXPECT-04）；npx eslint 8 个修订文件 0 错 0 警。引入来源：REQ-20261125-005 + BUG-20261212-011（design.md 已归因）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T23:25:44.731Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `npm run lint` · 通过（退出码 0）
- 2026-12-22T23:47:09.226Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-01 带 2>&1 的只读测试命令在主仓会话下放行)$ scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 2>&1 的只读测试命令在主仓会话下放行
````

- 2026-12-22T23:47:09.392Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整)$ scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整
````

- 2026-12-22T23:47:09.538Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-25 工作区里没有该条目的认领锁时，写源码被拦截)$ scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-25 工作区里没有该条目的认领锁时，写源码被拦截
````

- 2026-12-22T23:47:09.956Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径)$ scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径
````

- 2026-12-22T23:47:10.384Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截)$ scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截
````

- 2026-12-22T23:47:10.787Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认)$ scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认
````

- 2026-12-22T23:47:11.322Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-01 主仓无锁修改新增产品文档放行|SC-04 主仓通道②接受产品文档全集合规提交)$ scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓无锁修改新增产品文档放行
ok 2 - SC-04 主仓通道②接受产品文档全集合规提交
````

- 2026-12-22T23:47:11.539Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-007 · bccd9e24487c3942f9627778f47b24da0085124a · `node --test --test-name-pattern ^(?:SC-04 业务项目主仓文档合规提交放行)$ scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 业务项目主仓文档合规提交放行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T23:47:12.374Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-01 带 2>&1 的只读测试命令在主仓会话下放行)$ scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 2>&1 的只读测试命令在主仓会话下放行
````

- 2026-12-22T23:47:12.594Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整)$ scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整
````

- 2026-12-22T23:47:12.763Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-25 工作区里没有该条目的认领锁时，写源码被拦截)$ scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-25 工作区里没有该条目的认领锁时，写源码被拦截
````

- 2026-12-22T23:47:13.226Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径)$ scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径
````

- 2026-12-22T23:47:13.712Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截)$ scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截
````

- 2026-12-22T23:47:14.152Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认)$ scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认
````

- 2026-12-22T23:47:18.926Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-01 主仓无锁修改新增产品文档放行|SC-04 主仓通道②接受产品文档全集合规提交)$ scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓无锁修改新增产品文档放行
ok 2 - SC-04 主仓通道②接受产品文档全集合规提交
````

- 2026-12-22T23:47:19.140Z · /Users/adichou/Documents/src/agent-team-board · bc66a19c4beda61fb7d9e3b0610588be6361827b · `node --test --test-name-pattern ^(?:SC-04 业务项目主仓文档合规提交放行)$ scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 业务项目主仓文档合规提交放行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-007/1797981943172-9597b538`。
