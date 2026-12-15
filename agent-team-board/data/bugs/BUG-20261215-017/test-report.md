# 测试报告 — BUG-20261215-017 Package.swift 测试 target 名解析取到依赖的 product 名（Yams），Swift 关联用例仍零匹配

- 时间：2026-12-15T10:02:49.994Z
- 执行者：zcode-worker-20261215-1
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-017
- 上报时工作区 HEAD：dfd2bb07c354f4d8abbdb638a28ab2627804773b

清单标签提取改只认实参位置（swift-cases.mjs f_labeledArgValue），多行声明取声明名、嵌套 product 名不再误取；本单 4 例全绿、lint 0 错 0 警，既有 015/002 夹具新旧实现等价核对一致；引入来源 BUG-20261215-015（经 atb list 核验）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-15T10:03:22.084Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-017 · dfd2bb07c354f4d8abbdb638a28ab2627804773b · `npm run lint` · 通过（退出码 0）
- 2026-12-15T10:05:03.260Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-017 · dfd2bb07c354f4d8abbdb638a28ab2627804773b · `node --test --test-name-pattern ^(?:SC-01 多行声明的目标名取自己的 name 不取依赖 product 名|SC-02 合回路径目标名同样取声明名|SC-03 解析不出名字时退化为仅方法名不返回依赖名)$ scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 多行声明的目标名取自己的 name 不取依赖 product 名
ok 2 - SC-02 合回路径目标名同样取声明名
ok 3 - SC-03 解析不出名字时退化为仅方法名不返回依赖名
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-15T10:05:03.949Z · /Users/adichou/Documents/src/agent-team-board · 642c01626cc70f1a69d5b92de5f1b77ac20bcdc7 · `node --test --test-name-pattern ^(?:SC-01 多行声明的目标名取自己的 name 不取依赖 product 名|SC-02 合回路径目标名同样取声明名|SC-03 解析不出名字时退化为仅方法名不返回依赖名)$ scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 多行声明的目标名取自己的 name 不取依赖 product 名
ok 2 - SC-02 合回路径目标名同样取声明名
ok 3 - SC-03 解析不出名字时退化为仅方法名不返回依赖名
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-017/1797329002019-795a50e3`。
