# 测试报告 — BUG-20261208-003 隔离合并把内容已在 main 的提交报成冲突：补丁已随发布文档进入 main，但只认提交 hash，重试永远失败

- 时间：2026-12-07T19:51:28.669Z
- 执行者：zcode-dev-w12
- 测试框架：Node.js node:test + litenvi-node 内存 Git/UI 装配

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-003
- 上报时工作区 HEAD：642a323d9c3c707379abd70cddd9a18c5ca89fae

复查第二次开发：停放实现（build-git 已包含探测+via:content 证据、build-store 聚合、build.js 徽标、i18n 中英同步）经 dev 合并后完好；分析修订后的 4 用例实测 4/4 绿（exit 0），目标文件 lint 0/0，同族回归 27/27。引入来源：REQ-20260920-003（经 git log -S 与 atb list 双向核验，已补 design.md/README 归因）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T19:51:30.560Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-003 · 642a323d9c3c707379abd70cddd9a18c5ca89fae · `npm run lint` · 通过（退出码 0）
- 2026-12-07T19:52:52.740Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-003 · 642a323d9c3c707379abd70cddd9a18c5ca89fae · `node --test --test-name-pattern ^(?:内容已在 main 的提交按已包含合并且后续提交继续重放|内容已在main的提交已包含而互不兼容提交照常报冲突|已包含条目展示合并依据且重试不重复处理|已包含合并后发布包含性核验认可证据)$ scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - 内容已在 main 的提交按已包含合并且后续提交继续重放
ok 2 - 内容已在main的提交已包含而互不兼容提交照常报冲突
ok 3 - 已包含条目展示合并依据且重试不重复处理
ok 4 - 已包含合并后发布包含性核验认可证据
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T19:52:56.186Z · /Users/adichou/Documents/src/agent-team-board · 8b012542a4bbf18d3b379192726ae2e934d9a507 · `node --test --test-name-pattern ^(?:内容已在 main 的提交按已包含合并且后续提交继续重放|内容已在main的提交已包含而互不兼容提交照常报冲突|已包含条目展示合并依据且重试不重复处理|已包含合并后发布包含性核验认可证据)$ scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - 内容已在 main 的提交按已包含合并且后续提交继续重放
ok 2 - 内容已在main的提交已包含而互不兼容提交照常报冲突
ok 3 - 已包含条目展示合并依据且重试不重复处理
ok 4 - 已包含合并后发布包含性核验认可证据
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-003/1796673090494-bcf47f97`。
