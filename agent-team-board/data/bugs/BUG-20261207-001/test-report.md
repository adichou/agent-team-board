# 测试报告 — BUG-20261207-001 同步 dev 带入的测试改动被「已确认用例保护」当成本单改了用例，上报永远过不去

- 时间：2026-12-07T11:21:02.561Z
- 执行者：dev-loop-1207a
- 测试框架：node:test（litenvi 内存环境）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-001
- 上报时工作区 HEAD：5fd00f8fbc1545accc3ae143f34443e84443121e

已修复：条目开发期间别的条目在目标分支（dev）合入的用例改动经同步进入本单工作区后，已确认用例保护不再算成本单修改——文件相对认领基线有变化时先与目标分支最新版本对照，工作区与 dev 逐字一致（差异全部来自同步）就放行；不一致时按「工作区对目标分支」拆用例，只拦本单自己的改动；目标分支引用读不到时照旧拦截并在反馈写明无法对照的原因。引入来源：REQ-20261125-001。验证：ESLint（scripts/lib/case-protection.mjs 与本单测试文件，--max-warnings 0）退出码 0；本单用例 scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs 5/5 通过（SC-01、SC-02、SC-03、SC-05 先红后绿，SC-04 护栏保持绿）；受影响既有用例（report-confirmed-cases-req-20261125-001、receipt-dev-deleted-baseline-bug-20261129-002、deleted-case-file-bug-20261129-003、requeue-baseline-bug-20261128-007、baseline-presync-bug-20261201-006）合计 20/20 通过。未新增用例，未改 lint 配置，未删改已确认用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T11:21:07.238Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-001 · 5fd00f8fbc1545accc3ae143f34443e84443121e · `npm run lint` · 通过（退出码 0）
- 2026-12-07T11:22:31.195Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-001 · 5fd00f8fbc1545accc3ae143f34443e84443121e · `node --test --test-name-pattern ^(?:SC-01 工作区同步 dev 后上报不被 dev 带入的用例改动拦下|SC-02 上报同步 dev 后回执不被 dev 带入的用例改动拦下|SC-03 dev 改动与本单改动并存时只拦本单改动|SC-05 目标分支内容读不到时照旧拦下且提示写明原因)$ scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 工作区同步 dev 后上报不被 dev 带入的用例改动拦下
ok 2 - SC-02 上报同步 dev 后回执不被 dev 带入的用例改动拦下
ok 3 - SC-03 dev 改动与本单改动并存时只拦本单改动
ok 4 - SC-05 目标分支内容读不到时照旧拦下且提示写明原因
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T11:22:31.829Z · /Users/adichou/Documents/src/agent-team-board · 9ff2fa2b45b6e5883587323e9740b56ec0588d8c · `node --test --test-name-pattern ^(?:SC-01 工作区同步 dev 后上报不被 dev 带入的用例改动拦下|SC-02 上报同步 dev 后回执不被 dev 带入的用例改动拦下|SC-03 dev 改动与本单改动并存时只拦本单改动|SC-05 目标分支内容读不到时照旧拦下且提示写明原因)$ scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 工作区同步 dev 后上报不被 dev 带入的用例改动拦下
ok 2 - SC-02 上报同步 dev 后回执不被 dev 带入的用例改动拦下
ok 3 - SC-03 dev 改动与本单改动并存时只拦本单改动
ok 4 - SC-05 目标分支内容读不到时照旧拦下且提示写明原因
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-001/1796642467156-cd7991ea`。
