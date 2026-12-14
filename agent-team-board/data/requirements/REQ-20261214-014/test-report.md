# 测试报告 — REQ-20261214-014 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.2.0

- 时间：2026-12-14T15:55:53.890Z
- 执行者：sess_subagent_agent_0b7aac6d-4d8d-42db-96dc-fce8c90e444c
- 测试框架：node:test（Node 内置测试运行器）+ ESLint 9（atb-eslint-plugin 工厂配置）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-014
- 上报时工作区 HEAD：78ec8004a6828a65563916411374d6fc9f747e8c

两生态依赖 1.1.0→1.2.0 三处一致（清单/锁/登记键，npm latest 核验），根配置独立块关闭 atb/no-missing-bin-tests（SPEC-01），真实引擎生效为 off、npm run lint 0 错误 0 警告（SPEC-02），误删/破坏形态由 SC-01/SC-02 与修订后 SC-4.1/SC-05 守护报红（SPEC-03，红灯已于 2026-12-14 复验）；关联用例 eslint.config.test.mjs + package.test.mjs 38 条全过

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-14T16:21:05.820Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-014 · ff72d21f8c9f4414e7bf50dbc5d7968d3eb145ad · `npm run lint` · 通过（退出码 0）
- 2026-12-14T16:22:53.804Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-014 · ff72d21f8c9f4414e7bf50dbc5d7968d3eb145ad · `node --test --test-name-pattern ^(?:REQ-20261214-014 SC-01 根配置恰好用一个块关闭 bin 覆盖守护|REQ-20261214-014 SC-02 生效配置中 bin 覆盖守护为 off)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261214-014 SC-01 根配置恰好用一个块关闭 bin 覆盖守护
ok 2 - REQ-20261214-014 SC-02 生效配置中 bin 覆盖守护为 off
````


## 合回后复验

- 2026-12-14T16:22:54.395Z · /Users/adichou/Documents/src/agent-team-board · 63b1aebc11251978a587643dec3732e6ce92dc5d · `npm install` · 通过（退出码 0）

- 2026-12-14T16:22:55.127Z · /Users/adichou/Documents/src/agent-team-board · 63b1aebc11251978a587643dec3732e6ce92dc5d · `node --test --test-name-pattern ^(?:REQ-20261214-014 SC-01 根配置恰好用一个块关闭 bin 覆盖守护|REQ-20261214-014 SC-02 生效配置中 bin 覆盖守护为 off)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261214-014 SC-01 根配置恰好用一个块关闭 bin 覆盖守护
ok 2 - REQ-20261214-014 SC-02 生效配置中 bin 覆盖守护为 off
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261214-014/1797265265704-96eb2013`。
