# 测试报告 — BUG-20261217-014 合回失败的条目被 loop mergeback 跳过后直接进入全量测试相位，输出看似处理完实际一条未合

- 时间：2026-12-16T23:25:31.982Z
- 执行者：dev-5
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-014
- 上报时工作区 HEAD：1a0ab45c9f1809a0362b6f2f248fab8a04c010dc

修复合回失败条目被 loop mergeback 跳过后输出谎称「已逐条处理完/合回已完成」的问题：i_loopMergeback 重跑未处理任何条目且有失败运行在场时，返回与 loop check 共用的 f_fulltestNotice 点名未合回条目（unmerged 清单：条目号/运行号/原因）、给出 atb run autocommit 或任务页确认入口、说明被测 dev 不含这些条目；CLI 汇总行同步改口；不自动重试（既有口径维持）、相位流转零改动。引入来源：BUG-20261212-010（引入了处理完即进全量测试相位的流程，与失败条目不自动重试口径叠加成此缺陷）。验证：npm run lint 0 错 0 警；本单 4 例（SC-01~04）全部转绿；影响面回归 41 例（REQ-20261212-001、BUG-20261212-010、超限裁剪 bin+ui、依赖一致性、TS 收口、全量重跑×2、Swift 路由/栈）全过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T23:58:23.140Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-014 · b9a6fa8ab3cf2fe83b8e1dddbac5fe5d62c9a008 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T23:59:51.152Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-014 · b9a6fa8ab3cf2fe83b8e1dddbac5fe5d62c9a008 · `node --test --test-name-pattern ^(?:SC-01 重跑合回须点名未合回条目与处理入口|SC-04 全量已留痕的重入同样须点名未合回条目|SC-02 未合回在场时相位与 notice 不给处理完印象|SC-03 重跑输出的未合回条数与 check 计数一致)$ scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑合回须点名未合回条目与处理入口
ok 2 - SC-02 未合回在场时相位与 notice 不给处理完印象
ok 3 - SC-03 重跑输出的未合回条数与 check 计数一致
ok 4 - SC-04 全量已留痕的重入同样须点名未合回条目
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T23:59:52.175Z · /Users/adichou/Documents/src/agent-team-board · 3e92373297143cddda9d1067d507004cd24e723f · `node --test --test-name-pattern ^(?:SC-01 重跑合回须点名未合回条目与处理入口|SC-04 全量已留痕的重入同样须点名未合回条目|SC-02 未合回在场时相位与 notice 不给处理完印象|SC-03 重跑输出的未合回条数与 check 计数一致)$ scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑合回须点名未合回条目与处理入口
ok 2 - SC-02 未合回在场时相位与 notice 不给处理完印象
ok 3 - SC-03 重跑输出的未合回条数与 check 计数一致
ok 4 - SC-04 全量已留痕的重入同样须点名未合回条目
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-014/1797465503021-2753d274`。
