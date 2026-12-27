# 测试报告 — BUG-20261222-001 合回后全量测试守卫宿主拦截测试群失败：mock-agent apply_patch 报找不到补丁上下文（约 26 条）

- 时间：2026-12-22T14:43:35.066Z
- 执行者：dev-atb-9
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-001
- 上报时工作区 HEAD：a55226e62803f7215216b0402a4581944e8f002b

夹具拷贝清单 MODULE_COPIES 补齐 scripts/lib/code-scan.mjs（引入来源 BUG-20261221-011：swift/lintest-info 新增的传递相对导入，该模块为叶子，补一项闭包即闭合）。本单 2 例红灯用例红转绿；受影响 7 个测试文件 49 例全绿（含 26 条既有拦截类用例与 BUG-20261204-005 家族防线）；直接探针修复前复现 Cannot find module code-scan.mjs、修复后 exit 0；npm run lint（eslint . --max-warnings 0）0 错误 0 警告，未改规则配置。未触碰守卫规则、litenvi-node 与既有用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T23:11:01.029Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-001 · 48fa3ca04f5b4ac9e342407f77b6ed791d7fdd43 · `npm run lint` · 通过（退出码 0）
- 2026-12-22T23:25:12.351Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-001 · 48fa3ca04f5b4ac9e342407f77b6ed791d7fdd43 · `node --test --test-name-pattern ^(?:夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写|夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误)$ scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - 夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写
ok 2 - 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T23:25:21.584Z · /Users/adichou/Documents/src/agent-team-board · c6f000ce84a85c0c0cab420413a292e63127d8e4 · `node --test --test-name-pattern ^(?:夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写|夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误)$ scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - 夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写
ok 2 - 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-001/1797981060800-b67a51c5`。
