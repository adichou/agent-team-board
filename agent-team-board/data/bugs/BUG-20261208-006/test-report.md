# 测试报告 — BUG-20261208-006 切到「界面演示」后迟到的文档回包覆盖加载态和画面

- 时间：2026-12-09T00:09:37.844Z
- 执行者：zcode-dev-b006
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-006
- 上报时工作区 HEAD：b4b4ac6092e50cb769ef14eb9aabbd33a255e2e6

回归测试单：修复 ab44e75e 已在分析基线内，复跑本单用例 SC-01~04 全绿（4 通过/0 失败）；复用佐证 requirements-resilience.test.mjs 实跑 9 通过（含 SC-REQ-ROBUST-03）；建议补跑相邻 req-ui-demo-embed-tab.test.mjs 8 通过；eslint --max-warnings 0 覆盖测试文件与 scripts/web/actions/items.mjs 修复文件，0 错误 0 警告。实现核对：loadDoc 的 mine() 已按 design.md 补页签复核（info/disc 放行，其余页签归一后须等于加载文档名），与演示加载 loadUiDemoFrame 同口径。引入来源 REQ-20261107-003（界面演示页签，提交 6a162361）。未新增/修改用例与业务代码，工作区干净。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T00:09:41.212Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-006 · b4b4ac6092e50cb769ef14eb9aabbd33a255e2e6 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-006/1796774981135-dc82e641`。
