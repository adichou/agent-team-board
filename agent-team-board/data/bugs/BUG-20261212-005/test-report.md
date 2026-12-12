# 测试报告 — BUG-20261212-005 定时发布提醒错过触发点的留痕原因一概写「服务未运行期间错过」，服务在运行时同样误导 zcode-dev-batch1212

- 时间：2026-12-12T07:07:02.952Z
- 执行者：zcode-dev-batch1212b
- 测试框架：node --test（真实看板服务 + 公开接口触发 + lite-timer 虚拟时钟）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-005
- 上报时工作区 HEAD：208f45f8f9fdcbb37913fa54c656734328c52ab6

见条目 test-report.md（错过留痕原因按加载时刻三态写准、不再断言服务未运行：红灯 1/1 转绿，关联回归 8/8，lint 0 错 0 警）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T07:08:50.006Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-005 · e7312f1bd9fbb5ca8b584139e0636a5d2490ca01 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T07:10:27.918Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-005 · e7312f1bd9fbb5ca8b584139e0636a5d2490ca01 · `node --test --test-name-pattern ^(?:服务运行中错过定时发布触发点时留痕原因不断言服务未运行)$ scripts/tests/ui/build/scheduled-release-skip-reason-bug-20261212-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 服务运行中错过定时发布触发点时留痕原因不断言服务未运行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T07:10:29.163Z · /Users/adichou/Documents/src/agent-team-board · e11c8252aaaeae7f794034fa9e58497bf2ce4de5 · `node --test --test-name-pattern ^(?:服务运行中错过定时发布触发点时留痕原因不断言服务未运行)$ scripts/tests/ui/build/scheduled-release-skip-reason-bug-20261212-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 服务运行中错过定时发布触发点时留痕原因不断言服务未运行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-005/1797059225245-494cfe78`。
