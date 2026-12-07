# 测试报告 — REQ-20261207-005 atb --help 文本去掉条目编号并加回归测试

- 时间：2026-12-07T18:08:40.546Z
- 执行者：zcode-dev-w5
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-005
- 上报时工作区 HEAD：ad6a0a254e4262306903915bd220d5820740cfe6

atb --help 三入口输出去全部条目编号：删 23 行说明段落与 2 处残留空行，142 行收敛为 117 行，4 处命令说明仅去编号；apidocs 用法块 draft-prompt 行去掉「BUG-20261207-007 补登记；」，三种用法出口不变。回归 6 例（SC-01～06）全绿，关联 cli-bin 4 例、api-docs-help 2 例通过；lint 全范围 0 错 0 警。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T18:20:11.404Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-005 · 51715978eba5230ba457562bf39cb3770e6d607b · `npm run lint` · 通过（退出码 0）
- 2026-12-07T18:21:32.604Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-005 · 51715978eba5230ba457562bf39cb3770e6d607b · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-02 说明段落全部消失，命令一条不少，共 117 行|SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行|SC-03 atb apidocs 不带参数时打印完整用法块、非 0 退出且没有条目编号|SC-04 atb apidocs 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-02 说明段落全部消失，命令一条不少，共 117 行
ok 4 - SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行
ok 5 - SC-03 atb apidocs 不带参数时打印完整用法块、非 0 退出且没有条目编号
ok 6 - SC-04 atb apidocs 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T18:21:33.192Z · /Users/adichou/Documents/src/agent-team-board · a646f44bd629cbbd5a73d7c8c280ba51bfd4173f · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-02 说明段落全部消失，命令一条不少，共 117 行|SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行|SC-03 atb apidocs 不带参数时打印完整用法块、非 0 退出且没有条目编号|SC-04 atb apidocs 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-02 说明段落全部消失，命令一条不少，共 117 行
ok 4 - SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行
ok 5 - SC-03 atb apidocs 不带参数时打印完整用法块、非 0 退出且没有条目编号
ok 6 - SC-04 atb apidocs 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261207-005/1796667611333-b338e2d1`。
