# 测试报告 — BUG-20261218-020 版本计划创建后才合入 dev 的条目随版本发出了，但发布后停在「已合入」不自动完成

- 时间：2026-12-18T19:29:08.868Z
- 执行者：dev-loop-25
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-020
- 上报时工作区 HEAD：dee29cda4394cc6f5acef3cf14689760179e1e3d

发布落账改为消费发布成功那一刻重算的有效范围（计划清单内已合入形态条目 ∪ 计划外提交在发布标签上的已合入条目）：items.json 固化与条目自动完成消费同一份解析，重试旁路同口径；run.frozen.items 保留留痕不参与落账。lint 通过；本单 2 个红灯用例转绿（单跑 5 轮 + 同族并行复核通过）；受影响既有发布用例 20 个全部通过。引入来源 REQ-20261215-004 经 atb list 核验存在。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:09:43.742Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-020 · 32ec1c2eb2a359ea659b9b400c8da60908594640 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:11:14.230Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-020 · 32ec1c2eb2a359ea659b9b400c8da60908594640 · `node --test --test-name-pattern ^(?:SC-01 计划外合入的条目随发布自动完成并进固化清单|SC-02 计划内无提交与提交在上一版本标签的条目补记固化清单)$ scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 计划外合入的条目随发布自动完成并进固化清单
ok 2 - SC-02 计划内无提交与提交在上一版本标签的条目补记固化清单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:11:15.940Z · /Users/adichou/Documents/src/agent-team-board · 0ee856b8f835cc1f415d51efa325342149c01015 · `node --test --test-name-pattern ^(?:SC-01 计划外合入的条目随发布自动完成并进固化清单|SC-02 计划内无提交与提交在上一版本标签的条目补记固化清单)$ scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 计划外合入的条目随发布自动完成并进固化清单
ok 2 - SC-02 计划内无提交与提交在上一版本标签的条目补记固化清单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-020/1797624583621-6837e4ba`。
