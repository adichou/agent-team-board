# 测试报告 — BUG-20261222-002 REQ-20261221-005 合回后 lint 接线与文档断言不一致（3 条）

- 时间：2026-12-22T15:19:33.192Z
- 执行者：dev-atb-20
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-002
- 上报时工作区 HEAD：09d5c903b7be55af5d2e1141b75655ee2c544dff

分析轮落定基线后复核复工：豁免集合与两用例修订已在位（工作区提交 f9bff48a8），本轮零代码改动。实测 config 守护 37/0、SC-20 文字守护 6/0、REQ-20261221-005 SC-04 形态守护 11/0 全绿，npm run lint 0 错 0 警。引入来源 REQ-20261221-005（接线块未同步比较口径）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T00:18:57.362Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-002 · a593198c8963d9215603a1656a10296f296d17bf · `npm run lint` · 通过（退出码 0）
- 2026-12-23T00:20:39.266Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-002 · a593198c8963d9215603a1656a10296f296d17bf · `node --test --test-name-pattern ^(?:BUG-20261222-002 SC-01 清单一致性接线块未纳入自有追加豁免（现状红灯）)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261222-002 SC-01 清单一致性接线块未纳入自有追加豁免（现状红灯）
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T00:20:40.101Z · /Users/adichou/Documents/src/agent-team-board · 6a7fd90fe5e328a94b009d0641ee521a85a3ff96 · `node --test --test-name-pattern ^(?:BUG-20261222-002 SC-01 清单一致性接线块未纳入自有追加豁免（现状红灯）)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261222-002 SC-01 清单一致性接线块未纳入自有追加豁免（现状红灯）
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-002/1797985137205-69b65fb7`。
