# 测试报告 — REQ-20261220-010 发布模块的发布前检查需要检查当前目录是否有未提交的非条目文档

- 时间：2026-12-20T18:37:54.403Z
- 执行者：sess_subagent_agent_dc56967c-1750-4f2f-bf90-3d83628a5cec
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-010
- 上报时工作区 HEAD：2cdf51d5f30dbb75baa0052adf7c10d8626d7f5b

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:15:00.575Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-010 · ba8ad13a0b3caa63382588fba531ba8f8197f4e5 · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:16:42.752Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-010 · ba8ad13a0b3caa63382588fba531ba8f8197f4e5 · `node --test --test-name-pattern ^(?:SC-01 未提交的非条目文档拦住第④步并点名文件|SC-04 并存脏路径只点名非条目文档|SC-02 条目目录内的未提交改动不阻塞发布|SC-03 合并前复核拦住运行中途出现的未提交文档|SC-05 git 状态取不到时跳过未提交文档检查不阻塞)$ scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未提交的非条目文档拦住第④步并点名文件
ok 2 - SC-02 条目目录内的未提交改动不阻塞发布
ok 3 - SC-03 合并前复核拦住运行中途出现的未提交文档
ok 4 - SC-04 并存脏路径只点名非条目文档
ok 5 - SC-05 git 状态取不到时跳过未提交文档检查不阻塞
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:16:44.960Z · /Users/adichou/Documents/src/agent-team-board · d4f0352f8bf5f0f9e1ccb9589ace25ffe1552761 · `node --test --test-name-pattern ^(?:SC-01 未提交的非条目文档拦住第④步并点名文件|SC-04 并存脏路径只点名非条目文档|SC-02 条目目录内的未提交改动不阻塞发布|SC-03 合并前复核拦住运行中途出现的未提交文档|SC-05 git 状态取不到时跳过未提交文档检查不阻塞)$ scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未提交的非条目文档拦住第④步并点名文件
ok 2 - SC-02 条目目录内的未提交改动不阻塞发布
ok 3 - SC-03 合并前复核拦住运行中途出现的未提交文档
ok 4 - SC-04 并存脏路径只点名非条目文档
ok 5 - SC-05 git 状态取不到时跳过未提交文档检查不阻塞
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261220-010/1797794100443-ecd51371`。
