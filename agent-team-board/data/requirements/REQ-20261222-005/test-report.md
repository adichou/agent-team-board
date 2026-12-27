# 测试报告 — REQ-20261222-005 构建一致性检查的端口探测去硬编码，并优先探测 beta 模式端口

- 时间：2026-12-22T03:49:26.004Z
- 执行者：zcode-probe-beta-first
- 测试框架：node --test（npm test，node:test）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-005
- 上报时工作区 HEAD：6ed922f17f1b5c018b47274d42ccc951c4bfecd1

端口探测去硬编码并优先 beta 模式端口：探测端口改为每次现取 ATB_PORT（1-65535 合法整数时最优先）+ launch-mode 模式缺省端口（beta 在前），删除 f_BOARD_PORTS=[8888,7777] 字面量，头注释同步。新增 4 用例先红后绿（dev 版实现下 4/4 红、本单实现 4/4 绿，A/B 实测）；lint 0 错误 0 警告；本单关联用例 21/21 通过。全量 npm test 2490 例中 36 例失败，经 dev 基线同工作区 A/B 实跑比对全部为 dev 既有失败（与本单改动零交集，dev 基线还多出本单 4 例红灯），明细与建议已写入 design.md 开发轮记录。CHANGELOG 按仓库惯例不逐条目更新。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T03:49:26.390Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-005 · 6ed922f17f1b5c018b47274d42ccc951c4bfecd1 · `npm run lint` · 通过（退出码 0）
- 2026-12-22T03:51:21.001Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-005 · 6ed922f17f1b5c018b47274d42ccc951c4bfecd1 · `node --test --test-name-pattern ^(?:SC-01 端口去硬编码且 CLI 照常可用|SC-02 双模式服务并存时先比对 beta 端口上的服务|SC-03 合法 ATB_PORT 最优先探测|SC-04 不合法 ATB_PORT 被忽略且探测顺序不变)$ scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 端口去硬编码且 CLI 照常可用
ok 2 - SC-02 双模式服务并存时先比对 beta 端口上的服务
ok 3 - SC-03 合法 ATB_PORT 最优先探测
ok 4 - SC-04 不合法 ATB_PORT 被忽略且探测顺序不变
````

- 2026-12-22T03:51:21.581Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-005 · 6ed922f17f1b5c018b47274d42ccc951c4bfecd1 · `node --test --test-name-pattern ^(?:SC-04 受管项目由异构服务承载时 mergeback 被拒绝)$ scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 受管项目由异构服务承载时 mergeback 被拒绝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T03:51:22.627Z · /Users/adichou/Documents/src/agent-team-board · b79b7cfadd5861ea77718e9b40010bf762bec3ce · `node --test --test-name-pattern ^(?:SC-01 端口去硬编码且 CLI 照常可用|SC-02 双模式服务并存时先比对 beta 端口上的服务|SC-03 合法 ATB_PORT 最优先探测|SC-04 不合法 ATB_PORT 被忽略且探测顺序不变)$ scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 端口去硬编码且 CLI 照常可用
ok 2 - SC-02 双模式服务并存时先比对 beta 端口上的服务
ok 3 - SC-03 合法 ATB_PORT 最优先探测
ok 4 - SC-04 不合法 ATB_PORT 被忽略且探测顺序不变
````

- 2026-12-22T03:51:24.444Z · /Users/adichou/Documents/src/agent-team-board · b79b7cfadd5861ea77718e9b40010bf762bec3ce · `node --test --test-name-pattern ^(?:SC-04 受管项目由异构服务承载时 mergeback 被拒绝)$ scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 受管项目由异构服务承载时 mergeback 被拒绝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261222-005/1797911366298-ce36d0ba`。
