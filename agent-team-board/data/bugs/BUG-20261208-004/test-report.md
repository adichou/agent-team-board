# 测试报告 — BUG-20261208-004 隔离合并的依赖提交失败被吞掉：依赖它的条目被误标为已合并，修复提交从未进入 main

- 时间：2026-12-09T08:59:34.484Z
- 执行者：BUG-20261208-004
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004
- 上报时工作区 HEAD：2ac811b852576f28f877ab00f61b8a0e68aa7a3d

合并循环中止时为未处理所选提交逐个补失败行，依赖提交失败记到被依赖条目名下，条目不再被误标已合并；报错条目号取提交归属解析，不再显示 undefined；误标（已标已合并但提交不在 main）的条目在合并或重试时重新入队自动重放，失败时报错写明误标历史与前置条目；无主依赖改为全量按序纳入，纯条目文档提交不纳入，已删除条目文档不带入 main，混合提交文档冲突经跳文档重放不阻断代码。本单 8 条用例（SC-01~08）与 SC-DEPS-04 全绿，lint 0 错误 0 警告。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T08:59:43.680Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004 · 2ac811b852576f28f877ab00f61b8a0e68aa7a3d · `npm run lint` · 通过（退出码 0）
- 2026-12-09T09:01:30.272Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004 · 2ac811b852576f28f877ab00f61b8a0e68aa7a3d · `node --test --test-name-pattern ^(?:SC-01 依赖提交失败记入条目失败行|SC-02 中止后未处理提交补失败行|SC-03 报错条目号显示真实编号|SC-04 误标提交重放失败点名误标与依赖条目)$ scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 依赖提交失败记入条目失败行
ok 2 - SC-02 中止后未处理提交补失败行
ok 3 - SC-03 报错条目号显示真实编号
ok 4 - SC-04 误标提交重放失败点名误标与依赖条目
````

- 2026-12-09T09:01:32.922Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004 · 2ac811b852576f28f877ab00f61b8a0e68aa7a3d · `node --test --test-name-pattern ^(?:SC-05 误标提交重试重新入队重放|SC-06 改名链全量按序纳入|SC-07 无主代码提交全量按序纳入|SC-08 已删除条目文档不带入且混合提交不阻断)$ scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 误标提交重试重新入队重放
ok 2 - SC-06 改名链全量按序纳入
ok 3 - SC-07 无主代码提交全量按序纳入
ok 4 - SC-08 已删除条目文档不带入且混合提交不阻断
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T09:01:36.536Z · /Users/adichou/Documents/src/agent-team-board · cb3fdf6969eb863cc35753acc41939734879d774 · `node --test --test-name-pattern ^(?:SC-01 依赖提交失败记入条目失败行|SC-02 中止后未处理提交补失败行|SC-03 报错条目号显示真实编号|SC-04 误标提交重放失败点名误标与依赖条目)$ scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 依赖提交失败记入条目失败行
ok 2 - SC-02 中止后未处理提交补失败行
ok 3 - SC-03 报错条目号显示真实编号
ok 4 - SC-04 误标提交重放失败点名误标与依赖条目
````

- 2026-12-09T09:01:39.958Z · /Users/adichou/Documents/src/agent-team-board · cb3fdf6969eb863cc35753acc41939734879d774 · `node --test --test-name-pattern ^(?:SC-05 误标提交重试重新入队重放|SC-06 改名链全量按序纳入|SC-07 无主代码提交全量按序纳入|SC-08 已删除条目文档不带入且混合提交不阻断)$ scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 误标提交重试重新入队重放
ok 2 - SC-06 改名链全量按序纳入
ok 3 - SC-07 无主代码提交全量按序纳入
ok 4 - SC-08 已删除条目文档不带入且混合提交不阻断
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-004/1796806783494-96091a14`。
