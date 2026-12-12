# 测试报告 — BUG-20261211-002 beta 看板应能查看和使用所有项目（方便开发调试），当前选中普通项目页面空白；默认模式应只列出非 agent-team-board 项目

- 时间：2026-12-12T01:23:44.373Z
- 执行者：zcode-dev-loop1212
- 测试框架：node:test（node --test）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002
- 上报时工作区 HEAD：b9e6ce6a3bebb62dc4e33f0edc85325d31e62614

复工收口轮：完成与 dev 的来源分支同步（解 server.mjs 合并冲突，本单语义在 BUG-20261211-003 的 lib/project-resolve 收敛后落位：lib 唯一闸门删除 beta 拒绝分支并拆出共享判定 i_isAtbProjectRoot，server 保留按模式过滤下发 f_visibleProjectsByMode）；修复一处合并回归（注册表路径装配期注入 i_setProjectRegistryPath——spawn 看板请求期读不到入口 env，逐请求读误落主目录并播种 cwd 污染下发列表）。用例零改动，关联用例复跑全绿：本单 4 文件 16 例（serve-project-scope 2、beta-board-ui 3、project-scope-ui 2、serve-beta-mode 9）+ 反馈渠道 12 例 + i18n 接线 4 例与词典 3 例 + lib 波及面 deep-link-removed 6 例与 demo-embed-routes 8 例；npm run lint 0 错误 0 警告。输出留痕 runtime/dispatch/runs/run-20261212-947/。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T01:23:50.839Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002 · b9e6ce6a3bebb62dc4e33f0edc85325d31e62614 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T01:25:27.335Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002 · b9e6ce6a3bebb62dc4e33f0edc85325d31e62614 · `node --test --test-name-pattern ^(?:SC-BUG-20261211-002-01 beta 看板普通项目全程可用|SC-BUG-20261211-002-02 默认看板只下发非 agent-team-board 项目且不动注册表)$ scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261211-002-01 beta 看板普通项目全程可用
ok 2 - SC-BUG-20261211-002-02 默认看板只下发非 agent-team-board 项目且不动注册表
````

- 2026-12-12T01:25:27.970Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002 · b9e6ce6a3bebb62dc4e33f0edc85325d31e62614 · `node --test --test-name-pattern ^(?:SC-BUG-20261211-002-05 beta 看板深链直开普通项目正常渲染|SC-BUG-20261211-002-06 beta 徽标悬停提示与语言同步|SC-BUG-20261211-002-07 beta 反馈入口显隐与提交落单)$ scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261211-002-05 beta 看板深链直开普通项目正常渲染
ok 2 - SC-BUG-20261211-002-06 beta 徽标悬停提示与语言同步
ok 3 - SC-BUG-20261211-002-07 beta 反馈入口显隐与提交落单
````

- 2026-12-12T01:25:29.919Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002 · b9e6ce6a3bebb62dc4e33f0edc85325d31e62614 · `node --test --test-name-pattern ^(?:SC-04 beta 模式开放普通项目)$ scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 beta 模式开放普通项目
````

- 2026-12-12T01:25:30.456Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002 · b9e6ce6a3bebb62dc4e33f0edc85325d31e62614 · `node --test --test-name-pattern ^(?:SC-BUG-20261211-002-03 默认看板下拉框不出现 agent-team-board 项目|SC-BUG-20261211-002-04 默认看板过滤后空态引导与导入恢复)$ scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261211-002-03 默认看板下拉框不出现 agent-team-board 项目
ok 2 - SC-BUG-20261211-002-04 默认看板过滤后空态引导与导入恢复
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T01:25:32.051Z · /Users/adichou/Documents/src/agent-team-board · 89c32a5941990fe3bfd6361b2f5069eca54e6cde · `node --test --test-name-pattern ^(?:SC-BUG-20261211-002-01 beta 看板普通项目全程可用|SC-BUG-20261211-002-02 默认看板只下发非 agent-team-board 项目且不动注册表)$ scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261211-002-01 beta 看板普通项目全程可用
ok 2 - SC-BUG-20261211-002-02 默认看板只下发非 agent-team-board 项目且不动注册表
````

- 2026-12-12T01:25:32.660Z · /Users/adichou/Documents/src/agent-team-board · 89c32a5941990fe3bfd6361b2f5069eca54e6cde · `node --test --test-name-pattern ^(?:SC-BUG-20261211-002-05 beta 看板深链直开普通项目正常渲染|SC-BUG-20261211-002-06 beta 徽标悬停提示与语言同步|SC-BUG-20261211-002-07 beta 反馈入口显隐与提交落单)$ scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261211-002-05 beta 看板深链直开普通项目正常渲染
ok 2 - SC-BUG-20261211-002-06 beta 徽标悬停提示与语言同步
ok 3 - SC-BUG-20261211-002-07 beta 反馈入口显隐与提交落单
````

- 2026-12-12T01:25:34.448Z · /Users/adichou/Documents/src/agent-team-board · 89c32a5941990fe3bfd6361b2f5069eca54e6cde · `node --test --test-name-pattern ^(?:SC-04 beta 模式开放普通项目)$ scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 beta 模式开放普通项目
````

- 2026-12-12T01:25:35.028Z · /Users/adichou/Documents/src/agent-team-board · 89c32a5941990fe3bfd6361b2f5069eca54e6cde · `node --test --test-name-pattern ^(?:SC-BUG-20261211-002-03 默认看板下拉框不出现 agent-team-board 项目|SC-BUG-20261211-002-04 默认看板过滤后空态引导与导入恢复)$ scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261211-002-03 默认看板下拉框不出现 agent-team-board 项目
ok 2 - SC-BUG-20261211-002-04 默认看板过滤后空态引导与导入恢复
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-002/1797038630727-cbd3eaa0`。
