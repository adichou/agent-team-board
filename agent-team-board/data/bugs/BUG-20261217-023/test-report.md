# 测试报告 — BUG-20261217-023 业务项目中 Agent 无法提交根目录需求相关文档与 SKILL 文档，收口后留在工作区

- 时间：2026-12-17T20:34:30.296Z
- 执行者：zcode-bug-20261217-023
- 测试框架：node:test + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-023
- 上报时工作区 HEAD：0069302ba6d093636df08e0e033d95433def252d

业务项目文档按位置提交与收口：仓库识别改看板凭据、SPEC-02/03 按位置与密钥排除、SPEC-05/06 合规提交通道、SPEC-07 收口 doc 组归组、SPEC-08 提示同步。续跑核验：分析修订 SC-01/SC-05 用例（行为口径未变），lint 0 错误 0 警告；本单 6 例全过；受影响既有用例 6 文件 31 例复跑全过，atb 本仓行为不变。引入来源：未定位（排查过程见 README 卡点清单）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T20:55:04.706Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-023 · ae0187fcf63b63e4f977c931b87b0e1ed717a92b · `npm run lint` · 通过（退出码 0）
- 2026-12-17T20:56:32.420Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-023 · ae0187fcf63b63e4f977c931b87b0e1ed717a92b · `node --test --test-name-pattern ^(?:SC-01 业务项目工作区内持锁合规提交根目录文档放行|SC-02 工作区内子目录文档与 SKILL 文档按位置放行|SC-03 工作区内配置文件放行、疑似密钥文件强制排除|SC-04 业务项目主仓文档合规提交放行|SC-05 拦截提示写明文档与配置的提交通道)$ scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 业务项目工作区内持锁合规提交根目录文档放行
ok 2 - SC-02 工作区内子目录文档与 SKILL 文档按位置放行
ok 3 - SC-03 工作区内配置文件放行、疑似密钥文件强制排除
ok 4 - SC-04 业务项目主仓文档合规提交放行
ok 5 - SC-05 拦截提示写明文档与配置的提交通道
````

- 2026-12-17T20:56:32.932Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-023 · ae0187fcf63b63e4f977c931b87b0e1ed717a92b · `node --test --test-name-pattern ^(?:SC-06 已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev)$ scripts/tests/bin/tasks/doc-config-closeout-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T20:56:33.758Z · /Users/adichou/Documents/src/agent-team-board · 9851227a34593670ccb2b42439a5737997a46897 · `node --test --test-name-pattern ^(?:SC-01 业务项目工作区内持锁合规提交根目录文档放行|SC-02 工作区内子目录文档与 SKILL 文档按位置放行|SC-03 工作区内配置文件放行、疑似密钥文件强制排除|SC-04 业务项目主仓文档合规提交放行|SC-05 拦截提示写明文档与配置的提交通道)$ scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 业务项目工作区内持锁合规提交根目录文档放行
ok 2 - SC-02 工作区内子目录文档与 SKILL 文档按位置放行
ok 3 - SC-03 工作区内配置文件放行、疑似密钥文件强制排除
ok 4 - SC-04 业务项目主仓文档合规提交放行
ok 5 - SC-05 拦截提示写明文档与配置的提交通道
````

- 2026-12-17T20:56:34.258Z · /Users/adichou/Documents/src/agent-team-board · 9851227a34593670ccb2b42439a5737997a46897 · `node --test --test-name-pattern ^(?:SC-06 已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev)$ scripts/tests/bin/tasks/doc-config-closeout-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-023/1797540904546-36e3ad99`。
