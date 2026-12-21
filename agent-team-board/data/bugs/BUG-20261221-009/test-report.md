# 测试报告 — BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：分析阶段登记不了红灯用例，无红灯声明又与编号规格映射互斥

- 时间：2026-12-21T14:52:35.215Z
- 执行者：dev-16
- 测试框架：Node.js (node --test)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-009
- 上报时工作区 HEAD：a17e18dcc2eabd2d3c8a85ead7257e86732b1fd9

复验通过：lint 0错0警；本单4例全绿（SC-02由分析补--json后转绿）；护栏11/11；触及既有用例64/64

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:20:52.779Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-009 · 74df85c48a29d5180f70dfc38b21afbad5014460 · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:22:47.108Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-009 · 74df85c48a29d5180f70dfc38b21afbad5014460 · `node --test --test-name-pattern ^(?:SC-01 未声明且无实际 TS 测试文件的项目登记 mjs 红灯用例后 refine done 通过|SC-04 项目实际存在 \.ts 测试文件时登记 mjs 用例照旧被拒且报错写明判定依据)$ scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未声明且无实际 TS 测试文件的项目登记 mjs 红灯用例后 refine done 通过
ok 2 - SC-04 项目实际存在 .ts 测试文件时登记 mjs 用例照旧被拒且报错写明判定依据
````

- 2026-12-21T16:22:47.916Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-009 · 74df85c48a29d5180f70dfc38b21afbad5014460 · `node --test --test-name-pattern ^(?:SC-02 无红灯声明加编号规格清单的 refine done 通过并留存声明|SC-03 引用块与无红灯声明冲突时报错写明两条出路)$ scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 无红灯声明加编号规格清单的 refine done 通过并留存声明
ok 2 - SC-03 引用块与无红灯声明冲突时报错写明两条出路
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:22:49.008Z · /Users/adichou/Documents/src/agent-team-board · 052d4a30ee248f945d1e6b0daa643659e195f89c · `node --test --test-name-pattern ^(?:SC-01 未声明且无实际 TS 测试文件的项目登记 mjs 红灯用例后 refine done 通过|SC-04 项目实际存在 \.ts 测试文件时登记 mjs 用例照旧被拒且报错写明判定依据)$ scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未声明且无实际 TS 测试文件的项目登记 mjs 红灯用例后 refine done 通过
ok 2 - SC-04 项目实际存在 .ts 测试文件时登记 mjs 用例照旧被拒且报错写明判定依据
````

- 2026-12-21T16:22:49.817Z · /Users/adichou/Documents/src/agent-team-board · 052d4a30ee248f945d1e6b0daa643659e195f89c · `node --test --test-name-pattern ^(?:SC-02 无红灯声明加编号规格清单的 refine done 通过并留存声明|SC-03 引用块与无红灯声明冲突时报错写明两条出路)$ scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 无红灯声明加编号规格清单的 refine done 通过并留存声明
ok 2 - SC-03 引用块与无红灯声明冲突时报错写明两条出路
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-009/1797870052517-9d0f66c0`。
