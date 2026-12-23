# 测试报告 — BUG-20261223-001 CLI 用法行数守卫基准过期：BUG-20261222-016 新增 deps sync 命令行后 atb --help 共 114 行，SC-02 仍断言 113

- 时间：2026-12-23T07:12:37.457Z
- 执行者：dev-atb-34
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261223-001
- 上报时工作区 HEAD：abb0aff8279180d14106a71237911f6a39e5de5d

基准校准完成：SC-02 行数基准 113→114（BUG-20261222-016 修复提交 7bf5b9fbd 新增 deps sync 用法一行，用例债校准，生产代码零改动）。验证：npm run lint 0 错误 0 警告（exit 0）；关联用例 help-no-item-ids-req-20261207-005 8/8 绿；连带核查 cli-bin-req-20261116-001 与 cli-bin-bug-20261127-001 5/5 绿；node scripts/atb.mjs --help 共 114 行、第 61 行为 deps sync 命令行，符合 EXPECT-01。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T08:53:52.376Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261223-001 · 7565367803629fdcbd670248bf4b61664e7b631b · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261223-001/1798016032192-e4936436`。
