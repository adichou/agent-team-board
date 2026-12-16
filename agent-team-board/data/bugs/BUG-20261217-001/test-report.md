# 测试报告 — BUG-20261217-001 AI 开发 loop 核对响应超过 2048 字节时整体报错，面板读取失败且无法开新一轮

- 时间：2026-12-16T18:07:17.017Z
- 执行者：dev-n
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-001
- 上报时工作区 HEAD：1ad2f9173794e3810f599da67090c2808fa93c96

修复核对响应超 2048 字节整体报错：i_checkLoop 永远返回完整状态（去抛错），新增 i_checkLoopCli 仅命令行输出裁剪（去reason→截notice→减条→整段去掉，注明「另有 N 条」，不写回账本），atb loop check 接入；/api/batch/current 的 counts 按 README EXPECT-02 与登记用例 SC-03 补 pendingMerge/mergeFailed 两字段（不追加顶层字段、不加控件）。面板读取、开新一轮、全局简报三通道恢复。验证：5 条登记用例+1 护栏全绿，UI 用例单跑 5 轮、与同族并行 16/16 全过，npm run lint 0 错 0 警。引入来源：REQ-20261212-001（mergeQueue 加进核对响应未同步 2048 上限）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:39:25.186Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-001 · de8e320c86f757ff26063474d0d1a7932d976f13 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:40:50.390Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-001 · de8e320c86f757ff26063474d0d1a7932d976f13 · `node --test --test-name-pattern ^(?:SC-01 合回清单超限时核对输出有界且注明另有条数|SC-02 超限时文本模式核对不报错并注明另有条数)$ scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回清单超限时核对输出有界且注明另有条数
ok 2 - SC-02 超限时文本模式核对不报错并注明另有条数
````

- 2026-12-16T18:40:50.724Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-001 · de8e320c86f757ff26063474d0d1a7932d976f13 · `node --test --test-name-pattern ^(?:SC-03 超限时面板读取恢复完整状态|SC-04 超限时开新一轮按业务规则判定不再被字节错误挡住|SC-05 超限时全局简报行不再降级为错误)$ scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 超限时面板读取恢复完整状态
ok 2 - SC-04 超限时开新一轮按业务规则判定不再被字节错误挡住
ok 3 - SC-05 超限时全局简报行不再降级为错误
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:40:52.811Z · /Users/adichou/Documents/src/agent-team-board · 16c2edd8d59a0468c2b0e4e4347bfc5d80060917 · `node --test --test-name-pattern ^(?:SC-01 合回清单超限时核对输出有界且注明另有条数|SC-02 超限时文本模式核对不报错并注明另有条数)$ scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回清单超限时核对输出有界且注明另有条数
ok 2 - SC-02 超限时文本模式核对不报错并注明另有条数
````

- 2026-12-16T18:40:53.149Z · /Users/adichou/Documents/src/agent-team-board · 16c2edd8d59a0468c2b0e4e4347bfc5d80060917 · `node --test --test-name-pattern ^(?:SC-03 超限时面板读取恢复完整状态|SC-04 超限时开新一轮按业务规则判定不再被字节错误挡住|SC-05 超限时全局简报行不再降级为错误)$ scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 超限时面板读取恢复完整状态
ok 2 - SC-04 超限时开新一轮按业务规则判定不再被字节错误挡住
ok 3 - SC-05 超限时全局简报行不再降级为错误
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-001/1797446365039-210e0632`。
