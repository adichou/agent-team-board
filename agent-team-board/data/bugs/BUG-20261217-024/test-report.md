# 测试报告 — BUG-20261217-024 配置文件范围统一：代码检视分类与发布清单对比采用 BUG-20261217-023 定下的配置文件扩展名清单

- 时间：2026-12-17T20:39:27.672Z
- 执行者：sess_subagent_agent_0e29866e-6ffd-4d82-a8d4-8b8879fc2efd
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-024
- 上报时工作区 HEAD：1443647933062b52181ad459a3f22c88d93fac23

配置文件范围统一复核通过：共享模块 config-scope.mjs 单点清单已接入代码检视分类与发布清单对比，排除规则强制生效且优先于手动声明；上一轮 SC-03 排序断言缺陷已由分析修订为实际可达顺序（conf/* 在前），本轮回访仅核实用例，无新增实现。验证：npm run lint 0 错误 0 警告；本单关联用例 code-changes 2/2、release-diff-config-scope 3/3、修订的既有用例 SC-09/SC-17 2/2 全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T20:56:36.487Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-024 · e8936fd73c7b17a1f692d21debaca31a9e59c871 · `npm run lint` · 通过（退出码 0）
- 2026-12-17T20:58:02.657Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-024 · e8936fd73c7b17a1f692d21debaca31a9e59c871 · `node --test --test-name-pattern ^(?:SC-01 共享清单新扩展名归配置变更且 Markdown 分组不变|SC-02 排除模式文件不归配置变更)$ scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 共享清单新扩展名归配置变更且 Markdown 分组不变
ok 2 - SC-02 排除模式文件不归配置变更
````

- 2026-12-17T20:58:04.306Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-024 · e8936fd73c7b17a1f692d21debaca31a9e59c871 · `node --test --test-name-pattern ^(?:SC-03 清单对比共享扩展名归配置分组且 Markdown 分组不变|SC-05 排除文件优先于手动声明不列入对比|SC-04 无清单文件项目自动识别共享扩展名配置)$ scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 清单对比共享扩展名归配置分组且 Markdown 分组不变
ok 2 - SC-04 无清单文件项目自动识别共享扩展名配置
ok 3 - SC-05 排除文件优先于手动声明不列入对比
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T20:58:05.791Z · /Users/adichou/Documents/src/agent-team-board · 47e7fa50ee716205394f500a266add966740a2c0 · `node --test --test-name-pattern ^(?:SC-01 共享清单新扩展名归配置变更且 Markdown 分组不变|SC-02 排除模式文件不归配置变更)$ scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 共享清单新扩展名归配置变更且 Markdown 分组不变
ok 2 - SC-02 排除模式文件不归配置变更
````

- 2026-12-17T20:58:07.150Z · /Users/adichou/Documents/src/agent-team-board · 47e7fa50ee716205394f500a266add966740a2c0 · `node --test --test-name-pattern ^(?:SC-03 清单对比共享扩展名归配置分组且 Markdown 分组不变|SC-05 排除文件优先于手动声明不列入对比|SC-04 无清单文件项目自动识别共享扩展名配置)$ scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 清单对比共享扩展名归配置分组且 Markdown 分组不变
ok 2 - SC-04 无清单文件项目自动识别共享扩展名配置
ok 3 - SC-05 排除文件优先于手动声明不列入对比
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-024/1797540996341-3a4d774a`。
