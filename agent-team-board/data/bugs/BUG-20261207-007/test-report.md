# 测试报告 — BUG-20261207-007 atb apidocs 命令组没写进总 --help，也没登记到看板命令注册表

- 时间：2026-12-07T16:27:48.236Z
- 执行者：sess_f9c8cb96-3d47-4b54-838c-c28b5118f2fd
- 测试框架：命令行黑盒（litenvi 人工终端 atb 入口）+ 命令页浏览器黑盒（lite 链）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-007
- 上报时工作区 HEAD：473b2fd8236e82ec607e2f265cacd452a21c2274

apidocs 三处补登记：总帮助 USAGE 在 skillscheck 段后插入组段（组说明含独立锁 apidocs.lock + 7 条用法行，写法同 docscheck/skillscheck）；API_DOCS_USAGE 补 draft-prompt 行；cli-registry 登记 apidocs 组（组级 agentOnly，7 子命令与 CLI 原文一致）。不改任何 apidocs 命令行为。SC-APR-01/02/03 红灯转绿（总帮助可检索、用法含 draft-prompt 且未知子命令退出码 1 不回归、看板隐藏 + 网页下发 400 拒绝文案点名 Agent 工作流命令），commands/api-docs 相关回归 33/33 绿，lint 过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T16:31:08.047Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-007 · 549df9e17944bce099096995ba046fd673e8e2b3 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T16:33:41.995Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-007 · 549df9e17944bce099096995ba046fd673e8e2b3 · `node --test --test-name-pattern ^(?:SC-APR-01 总帮助列出apidocs命令组|SC-APR-02 apidocs用法列出全部子命令)$ scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-APR-01 总帮助列出apidocs命令组
ok 2 - SC-APR-02 apidocs用法列出全部子命令
````

- 2026-12-07T16:33:42.313Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-007 · 549df9e17944bce099096995ba046fd673e8e2b3 · `node --test --test-name-pattern ^(?:SC-APR-03 注册表登记apidocs组且看板隐藏)$ scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-APR-03 注册表登记apidocs组且看板隐藏
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T16:33:44.503Z · /Users/adichou/Documents/src/agent-team-board · 40e06b98b238b775e2feb495e9b0fa7b8603f31a · `node --test --test-name-pattern ^(?:SC-APR-01 总帮助列出apidocs命令组|SC-APR-02 apidocs用法列出全部子命令)$ scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-APR-01 总帮助列出apidocs命令组
ok 2 - SC-APR-02 apidocs用法列出全部子命令
````

- 2026-12-07T16:33:44.762Z · /Users/adichou/Documents/src/agent-team-board · 40e06b98b238b775e2feb495e9b0fa7b8603f31a · `node --test --test-name-pattern ^(?:SC-APR-03 注册表登记apidocs组且看板隐藏)$ scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-APR-03 注册表登记apidocs组且看板隐藏
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-007/1796660872125-e4754775`。
