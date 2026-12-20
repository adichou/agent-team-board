# 测试报告 — BUG-20261218-006 release-diff 用例 SC-01 与 BUG-20261217-024 的配置归类口径冲突

- 时间：2026-12-18T02:27:01.586Z
- 执行者：zcode-release-diff-sc01
- 测试框架：node:test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-006
- 上报时工作区 HEAD：a9a1fe1ba0b34d31ce5a7d88242b1f486120e762

SC-01 期望已按 BUG-20261217-024 口径校准（校准在分析轮完成并已提交条目分支 9508ae102，本单核对现状未重复改动）。引入来源：BUG-20261217-004（用例期望停在旧口径，生产行为与现行口径一致不改）。验证：该测试文件单跑 3 过 0 败，循环 3 次全绿，与同族 release-diff-config-scope-bug-20261217-024 并行 6 过 0 败；npm run lint（eslint --max-warnings 0）0 错误 0 警告。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T02:59:16.133Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-006 · d0934d3e8daf0e454848b47aaed2ef93e12399d9 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-006/1797562755945-e1968146`。
