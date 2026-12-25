# 测试报告 — REQ-20261221-011 arch 目录纳入受保护路径，代码检视与发布清单对比标出受保护文件

- 时间：2026-12-24T19:29:57.477Z
- 执行者：agent-team-board-dev-1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-011
- 上报时工作区 HEAD：aa099348d5f268c9eab370fe71c8a2f313d5eea5

本仓库登记受保护路径清单 arch/protected-paths.json（arch/**）；代码检视「配置变更」三处落点（载荷 protected 布尔、落盘 md 受保护排前带（受保护）标记、摘要行「受保护 N」段与弹层徽标排前）与发布清单对比（行 protected 布尔、「受保护」徽标、「只看受保护」筛选开关）按项目自己清单判定，复用 protected-paths.mjs 与收口拦截同一判定语义；i18n 登记「受保护」「只看受保护」双语文案。验证：本单 7 例全绿（4 文件 node --test 单跑；UI 用例单跑循环 5 轮 + 同族并行复核全过），npm run lint 0 错误 0 警告。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T00:44:02.160Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-011 · 8043efb1c88b3f728b09bdd75d8ac5276174e5f2 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T01:00:19.347Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-011 · 8043efb1c88b3f728b09bdd75d8ac5276174e5f2 · `node --test --test-name-pattern ^(?:SC-01 本仓库受保护路径清单文件存在且形状合法|SC-02 清单登记 arch/\*\* 保护全部架构文件)$ scripts/tests/bin/commands/protected-paths-arch-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 本仓库受保护路径清单文件存在且形状合法
ok 2 - SC-02 清单登记 arch/** 保护全部架构文件
````

- 2026-12-25T01:00:43.654Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-011 · 8043efb1c88b3f728b09bdd75d8ac5276174e5f2 · `node --test --test-name-pattern ^(?:SC-03 检视报告配置变更标出受保护文件（数据/落盘/摘要/弹层）|SC-05 项目自己的清单（hooks/\*\*）在检视报告同样生效|SC-06 无清单项目检视报告与现在完全一致)$ scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 检视报告配置变更标出受保护文件（数据/落盘/摘要/弹层）
ok 2 - SC-05 项目自己的清单（hooks/**）在检视报告同样生效
ok 3 - SC-06 无清单项目检视报告与现在完全一致
````

- 2026-12-25T01:01:14.497Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-011 · 8043efb1c88b3f728b09bdd75d8ac5276174e5f2 · `node --test --test-name-pattern ^(?:SC-04 清单对比标出受保护文件并可只看受保护)$ scripts/tests/ui/build/release-diff-protected-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 清单对比标出受保护文件并可只看受保护
````

- 2026-12-25T01:01:59.613Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-011 · 8043efb1c88b3f728b09bdd75d8ac5276174e5f2 · `node --test --test-name-pattern ^(?:SC-07 新增受保护文案中英文同步)$ scripts/tests/ui/site/i18n-protected-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 新增受保护文案中英文同步
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T01:02:33.356Z · /Users/adichou/Documents/src/agent-team-board · 4d1c7b31a852f22e51146bfab3cdaed39996db1b · `node --test --test-name-pattern ^(?:SC-01 本仓库受保护路径清单文件存在且形状合法|SC-02 清单登记 arch/\*\* 保护全部架构文件)$ scripts/tests/bin/commands/protected-paths-arch-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 本仓库受保护路径清单文件存在且形状合法
ok 2 - SC-02 清单登记 arch/** 保护全部架构文件
````

- 2026-12-25T01:03:04.417Z · /Users/adichou/Documents/src/agent-team-board · 4d1c7b31a852f22e51146bfab3cdaed39996db1b · `node --test --test-name-pattern ^(?:SC-03 检视报告配置变更标出受保护文件（数据/落盘/摘要/弹层）|SC-05 项目自己的清单（hooks/\*\*）在检视报告同样生效|SC-06 无清单项目检视报告与现在完全一致)$ scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 检视报告配置变更标出受保护文件（数据/落盘/摘要/弹层）
ok 2 - SC-05 项目自己的清单（hooks/**）在检视报告同样生效
ok 3 - SC-06 无清单项目检视报告与现在完全一致
````

- 2026-12-25T01:03:58.925Z · /Users/adichou/Documents/src/agent-team-board · 4d1c7b31a852f22e51146bfab3cdaed39996db1b · `node --test --test-name-pattern ^(?:SC-04 清单对比标出受保护文件并可只看受保护)$ scripts/tests/ui/build/release-diff-protected-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 清单对比标出受保护文件并可只看受保护
````

- 2026-12-25T01:04:57.138Z · /Users/adichou/Documents/src/agent-team-board · 4d1c7b31a852f22e51146bfab3cdaed39996db1b · `node --test --test-name-pattern ^(?:SC-07 新增受保护文案中英文同步)$ scripts/tests/ui/site/i18n-protected-req-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 新增受保护文案中英文同步
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261221-011/1798159441721-214a94f6`。
