# 测试报告 — REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态

- 时间：2026-12-04T18:12:39.315Z
- 执行者：zcode-dev-1205-4
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012
- 上报时工作区 HEAD：8cfb68aa8ec4cf5a9738b175ba5ed31cc85d3536

复工轮（run-20261205-767）：复用第5轮停放现场（改动 scripts/lib/batch.mjs 新增 i_loopStart 收敛开新一轮判定、实现 SPEC-03-2 重复启动拒绝，scripts/server.mjs /api/batch/create 改调它；i_loopReset 按降级约定转文件私有 f_loopReset），用例与 lint 配置零改动。复跑本单关联用例 26/26 全绿：loop-panel 6/6（SC-26 重复启动返回 400 且 loop.json 起点标记不变、SC-25 队列空不进入运行态）、loop-next 15/15（SC-21~SC-24）、new-init-entry 3/3（SC-16~SC-18）、new-form-entry 2/2（SC-19/SC-20）；npm run lint 退出码 0。上轮上报曾被用例保护检查误拦（BUG-20261205-001，基线陈旧），人工已批准按 BUG-20261201-006 口径校正基线，本轮认领走工作区复用分支后正常上报。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T18:12:42.375Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 8cfb68aa8ec4cf5a9738b175ba5ed31cc85d3536 · `npm run lint` · 通过（退出码 0）
- 2026-12-04T18:13:53.781Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 8cfb68aa8ec4cf5a9738b175ba5ed31cc85d3536 · `node --test --test-name-pattern ^(?:SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次|SC-09 运行中新移入计划的条目被下一次 loop next 领到|SC-04 存量依赖不阻止领取|SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领|SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次|SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁|SC-07 loop check 返回 nextAction continue 且不带批次编号|SC-23 其余旧_batch_子命令都只给迁移提示|SC-05 旧 batch 子命令只给迁移提示不再创建批次|SC-06 开发调度提示词不含批次号且含 loop check 核对入口|SC-21 磁盘上的旧批次账本不再影响 loop next 领取|SC-22 在途运行不被重复派发且不产生新运行记录|SC-24 分析挂起与在途的条目不重复领取|SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发|SC-12 终止本轮不影响在途运行并保留实施锁)$ scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次
ok 2 - SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领
ok 3 - SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁
ok 4 - SC-04 存量依赖不阻止领取
ok 5 - SC-05 旧 batch 子命令只给迁移提示不再创建批次
ok 6 - SC-06 开发调度提示词不含批次号且含 loop check 核对入口
ok 7 - SC-07 loop check 返回 nextAction continue 且不带批次编号
ok 8 - SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次
ok 9 - SC-09 运行中新移入计划的条目被下一次 loop next 领到
ok 10 - SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发
ok 11 - SC-12 终止本轮不影响在途运行并保留实施锁
ok 12 - SC-21 磁盘上的旧批次账本不再影响 loop next 领取
ok 13 - SC-22 在途运行不被重复派发且不产生新运行记录
ok 14 - SC-23 其余旧_batch_子命令都只给迁移提示
ok 15 - SC-24 分析挂起与在途的条目不重复领取
````

- 2026-12-04T18:13:54.276Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 8cfb68aa8ec4cf5a9738b175ba5ed31cc85d3536 · `node --test --test-name-pattern ^(?:SC-10 任务面板以 loop 为中心且不再出现批次入口|SC-25 队列已空时点开始不进入运行态|SC-26 已有一轮在运行时重复启动被拒绝|SC-13 面板终止本轮需二次确认且不改写在途运行|SC-14 终止本轮且在途未收尾时可以再开一轮|SC-15 终止本轮且在途已收尾时可以再开一轮)$ scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 任务面板以 loop 为中心且不再出现批次入口
ok 2 - SC-13 面板终止本轮需二次确认且不改写在途运行
ok 3 - SC-14 终止本轮且在途未收尾时可以再开一轮
ok 4 - SC-15 终止本轮且在途已收尾时可以再开一轮
ok 5 - SC-25 队列已空时点开始不进入运行态
ok 6 - SC-26 已有一轮在运行时重复启动被拒绝
````

- 2026-12-04T18:13:57.510Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 8cfb68aa8ec4cf5a9738b175ba5ed31cc85d3536 · `node --test --test-name-pattern ^(?:SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受|SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受|SC-18 全新项目 atb init 成功且初始化产物完整可用)$ scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受
ok 2 - SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受
ok 3 - SC-18 全新项目 atb init 成功且初始化产物完整可用
````

- 2026-12-04T18:13:57.738Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 8cfb68aa8ec4cf5a9738b175ba5ed31cc85d3536 · `node --test --test-name-pattern ^(?:SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表|SC-20 全新项目页面初始化成功且看板产物完整)$ scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表
ok 2 - SC-20 全新项目页面初始化成功且看板产物完整
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T18:13:59.453Z · /Users/adichou/Documents/src/agent-team-board · d1ab16212fc1b56242fb02b66a3ade40e5ba5f9c · `node --test --test-name-pattern ^(?:SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次|SC-09 运行中新移入计划的条目被下一次 loop next 领到|SC-04 存量依赖不阻止领取|SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领|SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次|SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁|SC-07 loop check 返回 nextAction continue 且不带批次编号|SC-23 其余旧_batch_子命令都只给迁移提示|SC-05 旧 batch 子命令只给迁移提示不再创建批次|SC-06 开发调度提示词不含批次号且含 loop check 核对入口|SC-21 磁盘上的旧批次账本不再影响 loop next 领取|SC-22 在途运行不被重复派发且不产生新运行记录|SC-24 分析挂起与在途的条目不重复领取|SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发|SC-12 终止本轮不影响在途运行并保留实施锁)$ scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次
ok 2 - SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领
ok 3 - SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁
ok 4 - SC-04 存量依赖不阻止领取
ok 5 - SC-05 旧 batch 子命令只给迁移提示不再创建批次
ok 6 - SC-06 开发调度提示词不含批次号且含 loop check 核对入口
ok 7 - SC-07 loop check 返回 nextAction continue 且不带批次编号
ok 8 - SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次
ok 9 - SC-09 运行中新移入计划的条目被下一次 loop next 领到
ok 10 - SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发
ok 11 - SC-12 终止本轮不影响在途运行并保留实施锁
ok 12 - SC-21 磁盘上的旧批次账本不再影响 loop next 领取
ok 13 - SC-22 在途运行不被重复派发且不产生新运行记录
ok 14 - SC-23 其余旧_batch_子命令都只给迁移提示
ok 15 - SC-24 分析挂起与在途的条目不重复领取
````

- 2026-12-04T18:13:59.935Z · /Users/adichou/Documents/src/agent-team-board · d1ab16212fc1b56242fb02b66a3ade40e5ba5f9c · `node --test --test-name-pattern ^(?:SC-10 任务面板以 loop 为中心且不再出现批次入口|SC-25 队列已空时点开始不进入运行态|SC-26 已有一轮在运行时重复启动被拒绝|SC-13 面板终止本轮需二次确认且不改写在途运行|SC-14 终止本轮且在途未收尾时可以再开一轮|SC-15 终止本轮且在途已收尾时可以再开一轮)$ scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 任务面板以 loop 为中心且不再出现批次入口
ok 2 - SC-13 面板终止本轮需二次确认且不改写在途运行
ok 3 - SC-14 终止本轮且在途未收尾时可以再开一轮
ok 4 - SC-15 终止本轮且在途已收尾时可以再开一轮
ok 5 - SC-25 队列已空时点开始不进入运行态
ok 6 - SC-26 已有一轮在运行时重复启动被拒绝
````

- 2026-12-04T18:14:02.977Z · /Users/adichou/Documents/src/agent-team-board · d1ab16212fc1b56242fb02b66a3ade40e5ba5f9c · `node --test --test-name-pattern ^(?:SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受|SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受|SC-18 全新项目 atb init 成功且初始化产物完整可用)$ scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受
ok 2 - SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受
ok 3 - SC-18 全新项目 atb init 成功且初始化产物完整可用
````

- 2026-12-04T18:14:03.214Z · /Users/adichou/Documents/src/agent-team-board · d1ab16212fc1b56242fb02b66a3ade40e5ba5f9c · `node --test --test-name-pattern ^(?:SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表|SC-20 全新项目页面初始化成功且看板产物完整)$ scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表
ok 2 - SC-20 全新项目页面初始化成功且看板产物完整
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-012/1796407962211-410a6387`。
