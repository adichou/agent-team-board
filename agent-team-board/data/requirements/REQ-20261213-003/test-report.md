# 测试报告 — REQ-20261213-003 允许条目开发的根目录 Markdown 随独立工作区收口

- 时间：2026-12-13T09:28:04.126Z
- 执行者：zcode-dev-1213-d
- 测试框架：node:test + litenvi-node（lite-fs/lite-cmd-git 内存 Git 世界跑真实 atb CLI）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-003
- 上报时工作区 HEAD：3559f7cf6783e2b76920fd8054cf681ca1be9737

登记标记行生效：条目 README 独占一行 <!-- atb:root-docs …> 列出的根第一层 Markdown 随收口 doc 组提交进 dev；未登记与带目录分隔的登记项维持既有行为；同步自 dev 的登记文档不计入本单提交；主工作区同文档冲突按现行合回失败流程处理后重试可落实文档提交。lint 0 错 0 警；本单 5 例全绿；护栏 76 例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T09:28:06.801Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-003 · 3559f7cf6783e2b76920fd8054cf681ca1be9737 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T09:31:31.222Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-003 · 3559f7cf6783e2b76920fd8054cf681ca1be9737 · `node --test --test-name-pattern ^(?:SC-01 登记文档与源码一起随收口提交进 dev|SC-02 仅改登记文档时收口照常并提交文档|SC-03 未登记路径与带目录分隔的登记项不受登记影响|SC-04 同步自 dev 的文档内容不计入本单文档提交|SC-05 主工作区同文档改动使收口失败，处理后重试完成文档提交)$ scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 登记文档与源码一起随收口提交进 dev
ok 2 - SC-02 仅改登记文档时收口照常并提交文档
ok 3 - SC-03 未登记路径与带目录分隔的登记项不受登记影响
ok 4 - SC-04 同步自 dev 的文档内容不计入本单文档提交
ok 5 - SC-05 主工作区同文档改动使收口失败，处理后重试完成文档提交
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T09:31:32.941Z · /Users/adichou/Documents/src/agent-team-board · 5e391ab5ca5be9fde313b438dc45563b976b8340 · `node --test --test-name-pattern ^(?:SC-01 登记文档与源码一起随收口提交进 dev|SC-02 仅改登记文档时收口照常并提交文档|SC-03 未登记路径与带目录分隔的登记项不受登记影响|SC-04 同步自 dev 的文档内容不计入本单文档提交|SC-05 主工作区同文档改动使收口失败，处理后重试完成文档提交)$ scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 登记文档与源码一起随收口提交进 dev
ok 2 - SC-02 仅改登记文档时收口照常并提交文档
ok 3 - SC-03 未登记路径与带目录分隔的登记项不受登记影响
ok 4 - SC-04 同步自 dev 的文档内容不计入本单文档提交
ok 5 - SC-05 主工作区同文档改动使收口失败，处理后重试完成文档提交
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261213-003/1797154086673-d3418b23`。
