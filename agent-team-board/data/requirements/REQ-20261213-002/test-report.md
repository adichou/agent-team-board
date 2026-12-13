# 测试报告 — REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true

- 时间：2026-12-13T05:51:41.647Z
- 执行者：REQ-20261213-002
- 测试框架：Node.js node:test / ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-002
- 上报时工作区 HEAD：91e87aeaca442989ba79dc5bd55b2ba510309571

按项目清单识别 litenvi-node 与 litenvi-swift 库自身并启用对应技术栈的 v2 指引；相似 Swift 名称维持 v1，原有依赖触发行为通过回归。npm run lint 通过，本单 3/3 与既有 SC-12 1/1 通过。未运行全量用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T05:57:51.996Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-002 · 91e87aeaca442989ba79dc5bd55b2ba510309571 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T06:01:30.140Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-002 · 91e87aeaca442989ba79dc5bd55b2ba510309571 · `node --test --test-name-pattern ^(?:SC-01 Node 库自身收到 v2 指引|SC-02 名称带相同前缀的 Swift 包仍用 v1)$ scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Node 库自身收到 v2 指引
ok 2 - SC-02 名称带相同前缀的 Swift 包仍用 v1
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T06:01:31.225Z · /Users/adichou/Documents/src/agent-team-board · 3662874ad11195a3e3019940415c1aa9bc918692 · `node --test --test-name-pattern ^(?:SC-01 Node 库自身收到 v2 指引|SC-02 名称带相同前缀的 Swift 包仍用 v1)$ scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Node 库自身收到 v2 指引
ok 2 - SC-02 名称带相同前缀的 Swift 包仍用 v1
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261213-002/1797141471874-2bfa8c0e`。
