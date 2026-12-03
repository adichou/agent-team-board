# 测试报告 — BUG-20261202-028 定时任务变异测试跑绿：scripts/tests/lib/req-selectors.mjs

- 时间：2026-12-03T01:24:35.625Z
- 执行者：zcode-exec-1203
- 测试框架：node --test 实测 cron-mutation-bug-20261201-020.test.mjs（覆盖护栏）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-028
- 上报时工作区 HEAD：0d46489fd3120f756fb0c98e014c032f3fb586d5

变异测试误报认定条目（分析裁决）：本单所述误报与 BUG-20261201-020 同机理，缺陷已由 020 的修复提交 2d0c4886 在 dev 上覆盖；本单原登记用例与 020 的 SC-MUT-B01/B02 重复，已按分析裁决移除。开发接续实测 020 的 SC-MUT-B01/B02 在本单工作区 2/2 绿（零用例夹具不判 stable-green、真用例跑绿核验不误伤、唯一提单不关联夹具），无业务改动，无登记用例（--no-red-tests 已声明）。引入来源：REQ-20261127-001 变异测试误报（详见 design.md）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T01:43:18.315Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-028 · a1e8076343da579dda6238583d414585571d97a6 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-028/1796262198231-3e3140ca`。
