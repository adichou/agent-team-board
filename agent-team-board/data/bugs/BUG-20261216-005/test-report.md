# 测试报告 — BUG-20261216-005 用例保护检查把认领基线已留存的修订误判为本单改动：本单与 dev 并发改同一测试文件时按工作区对 dev 逐用例归因

- 时间：2026-12-16T07:06:19.484Z
- 执行者：dev-main
- 测试框架：node:test（Node 内置测试，litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-005
- 上报时工作区 HEAD：ca10ddfed4da05e2e91586e35b91dafd0502d0eb

三向逐用例归因已实现并通过验证：引入来源 BUG-20261207-001（其「工作区对 dev」两向对照未与认领基线核对差异内容，基线已留存的修订被误判为本单改动）。实现 scripts/lib/case-protection.mjs 的 f_attributeByBaseline / f_explainedByBaseline / f_lineCounts：dev 对工作区配对出的被修改用例逐个取认领基线留存版本核对（逐字一致或逐行差异全部来自基线的不算本单修改，其余照拦，删除判定不放宽），整文件无本单改动的按 targetSynced 同口径注明数量与来源。验证：npm run lint 退出码 0；本单 3 例关联用例全绿（连跑 5 遍 + 与相邻同族并行 1 次均全绿）；同族既有用例 9 文件 42 例全部通过，保护语义无回归。已验证：lint、3 例新增红灯用例转绿、42 例既有用例回归；未验证：真实多条目并发合回的端到端现场（由合回后人工测试覆盖）；无阻塞项。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T07:07:19.089Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-005 · ca10ddfed4da05e2e91586e35b91dafd0502d0eb · `npm run lint` · 通过（退出码 0）
- 2026-12-16T07:08:41.142Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-005 · ca10ddfed4da05e2e91586e35b91dafd0502d0eb · `node --test --test-name-pattern ^(?:SC-01 基线与工作区逐字一致的用例修订不拦上报|SC-02 基线修订与 dev 改动并存的合并用例不拦上报|SC-03 拦截清单只列本单真实改动不混入基线修订)$ scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 基线与工作区逐字一致的用例修订不拦上报
ok 2 - SC-02 基线修订与 dev 改动并存的合并用例不拦上报
ok 3 - SC-03 拦截清单只列本单真实改动不混入基线修订
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T07:08:41.798Z · /Users/adichou/Documents/src/agent-team-board · 0d043ffc61ad4304f490e5118a55a2ac4ca5a669 · `node --test --test-name-pattern ^(?:SC-01 基线与工作区逐字一致的用例修订不拦上报|SC-02 基线修订与 dev 改动并存的合并用例不拦上报|SC-03 拦截清单只列本单真实改动不混入基线修订)$ scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 基线与工作区逐字一致的用例修订不拦上报
ok 2 - SC-02 基线修订与 dev 改动并存的合并用例不拦上报
ok 3 - SC-03 拦截清单只列本单真实改动不混入基线修订
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-005/1797404839028-5020fd8d`。
