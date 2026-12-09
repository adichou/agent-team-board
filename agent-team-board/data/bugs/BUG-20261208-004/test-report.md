# 测试报告 — BUG-20261208-004 隔离合并的依赖提交失败被吞掉：依赖它的条目被误标为已合并，修复提交从未进入 main

- 时间：2026-12-09T00:06:06.417Z
- 执行者：zcode-dev-b004r
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004
- 上报时工作区 HEAD：282cae1b7f627e23505534bc07c2f34ba6d2c571

重开轮复跑全绿：本单 SC-01~SC-08（build-merge-swallow / build-merge-recover 两文件共 8 条）、关联 SC-DEPS-01~07、build-merge-included-bug-20261208-003、build-merge-snapshot 共 25 条全部通过；eslint --max-warnings 0 检查 scripts/lib/build-git.mjs、scripts/server.mjs 与五个测试文件 0 错误 0 警告。实现要点：合并中止后为未处理所选提交补记失败行（依赖提交失败/前序提交失败未执行）、误标已合并条目重新入队自动重放、无主代码提交按 dev 原始顺序全量按序纳入、报错条目号取归属解析不再出现 undefined；引入来源 REQ-20261208-003（隔离合并依赖提交自动纳入）。SC-DEPS-04 用例交互缺陷已由分析轮补展开步骤修正，本轮断言口径未改。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T00:06:10.637Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004 · 282cae1b7f627e23505534bc07c2f34ba6d2c571 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T00:07:52.092Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004 · 282cae1b7f627e23505534bc07c2f34ba6d2c571 · `node --test --test-name-pattern ^(?:SC-01 依赖提交失败记入条目失败行|SC-02 中止后未处理提交补失败行|SC-03 报错条目号显示真实编号|SC-04 误标提交重放失败点名误标与依赖条目)$ scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 依赖提交失败记入条目失败行
ok 2 - SC-02 中止后未处理提交补失败行
ok 3 - SC-03 报错条目号显示真实编号
ok 4 - SC-04 误标提交重放失败点名误标与依赖条目
````

- 2026-12-09T00:07:55.138Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-004 · 282cae1b7f627e23505534bc07c2f34ba6d2c571 · `node --test --test-name-pattern ^(?:SC-05 误标提交重试重新入队重放|SC-06 改名链全量按序纳入|SC-07 无主代码提交全量按序纳入|SC-08 已删除条目文档不带入且混合提交不阻断)$ scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 误标提交重试重新入队重放
ok 2 - SC-06 改名链全量按序纳入
ok 3 - SC-07 无主代码提交全量按序纳入
ok 4 - SC-08 已删除条目文档不带入且混合提交不阻断
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T00:07:58.413Z · /Users/adichou/Documents/src/agent-team-board · 8424110c0977b1a3f76611d45b9d4cd6f9b5bfb4 · `node --test --test-name-pattern ^(?:SC-01 依赖提交失败记入条目失败行|SC-02 中止后未处理提交补失败行|SC-03 报错条目号显示真实编号|SC-04 误标提交重放失败点名误标与依赖条目)$ scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 依赖提交失败记入条目失败行
ok 2 - SC-02 中止后未处理提交补失败行
ok 3 - SC-03 报错条目号显示真实编号
ok 4 - SC-04 误标提交重放失败点名误标与依赖条目
````

- 2026-12-09T00:08:01.131Z · /Users/adichou/Documents/src/agent-team-board · 8424110c0977b1a3f76611d45b9d4cd6f9b5bfb4 · `node --test --test-name-pattern ^(?:SC-05 误标提交重试重新入队重放|SC-06 改名链全量按序纳入|SC-07 无主代码提交全量按序纳入|SC-08 已删除条目文档不带入且混合提交不阻断)$ scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 误标提交重试重新入队重放
ok 2 - SC-06 改名链全量按序纳入
ok 3 - SC-07 无主代码提交全量按序纳入
ok 4 - SC-08 已删除条目文档不带入且混合提交不阻断
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-004/1796774770550-a4e6319b`。
