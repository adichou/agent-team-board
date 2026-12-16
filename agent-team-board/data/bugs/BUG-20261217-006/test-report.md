# 测试报告 — BUG-20261217-006 发布打包门禁红灯：skills/references/stack-support.md 含完整单号与 ut-swift 引用

- 时间：2026-12-16T23:22:37.965Z
- 执行者：dev-1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-006
- 上报时工作区 HEAD：bbbb9054de4119e9d4b95a2b3565270895bc1c07

改写随包分发的 skills/references/stack-support.md：12 处完整单号改为不带单号说法、教训三删 ut-swift 名字，维护规则与三条教训内容保留；引入来源 REQ-20261216-002。本单 2 例红转绿（2 pass），SC-PACK-01 与 swift-tech-refs SC-03 两道门禁转绿（各 1 pass），守护 stack-support-doc 11 pass（SC-10 工作区根文档既有现象与本单无关），npm run lint 退出码 0（0 错误 0 警告）。未新增用例、未改测试与 lint 配置。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T23:53:51.855Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-006 · bbbb9054de4119e9d4b95a2b3565270895bc1c07 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T23:55:19.045Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-006 · bbbb9054de4119e9d4b95a2b3565270895bc1c07 · `node --test --test-name-pattern ^(?:SC-01 技术栈接入指南全文不含完整条目单号|SC-02 技术栈接入指南全文不含 ut-swift 字样)$ scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 技术栈接入指南全文不含完整条目单号
ok 2 - SC-02 技术栈接入指南全文不含 ut-swift 字样
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T23:55:19.842Z · /Users/adichou/Documents/src/agent-team-board · 483a560d3fdfd6ea99f5b8e8c23b7fc49ab2e819 · `node --test --test-name-pattern ^(?:SC-01 技术栈接入指南全文不含完整条目单号|SC-02 技术栈接入指南全文不含 ut-swift 字样)$ scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 技术栈接入指南全文不含完整条目单号
ok 2 - SC-02 技术栈接入指南全文不含 ut-swift 字样
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-006/1797465231795-ab19dc93`。
