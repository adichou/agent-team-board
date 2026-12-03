# 测试报告 — REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态

- 时间：2026-12-03T17:01:58.103Z
- 执行者：REQ-20261201-012-r4
- 测试框架：node --test (litenvi)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012
- 上报时工作区 HEAD：ceaf11710ea4f37adab6dde56d4777380bf09f77

r4：修复本条目功能提交 26c602fe 引入的回归——它在 core.mjs 删除了 i_localDateStamp 的导入与再导出，但本文件两处（初始化写 runtime/config.json、编号生成）仍在用，导致终端 atb new req / new bug / init 报「i_localDateStamp is not defined」、网页 POST /api/new 与 /api/init 返回 500。本轮只改业务实现：在 scripts/lib/core.mjs 从 core-base 补回该导入（附注释）；未补再导出行——全仓已无任何文件从 core.mjs 按名导入它（batch.mjs 直接从 core-base 导入，refine-store 的用法已随批次概念删除）。用例与 lint 配置零改动。先红后绿：修复前 SC-16/17/18 报 i_localDateStamp is not defined（退出码 1），SC-19 回包 500 !== 201，SC-20 回包 500 !== 200；修复后 5/5 通过，npm run lint 退出码 0。真实命令冒烟（临时目录）：init 成功、new req 返回 REQ-20261204-001、new bug 返回 BUG-20261204-001。既有用例按标题逐条核对（同工作区只切换该导入各跑一轮对照）：指定 37 条中 28 条红转绿；1 条（drawer-tabs-row SC-REQ-TABSROW-05）修复前后均绿、与回归无关；8 条未转绿，修复前后失败原因相同，均卡在已被本条目移除的批次命令（batch check / refine create 报「批次机制已移除」），属尚未执行的既有用例迁移范围，未去改：batch-autocommit 3 条、delete-worktree SC-01/02/05、refine-existing-refs SC-01、refine-autocommit SC-12。16 个文件 124 条用例对照中无任何一条由绿变红。全量测试并未转绿：剩余失败属于本单 B/C 类用例迁移尚未执行与此前已存在的失败，按用户决定本轮不处理。附加诊断（仓库外临时 no-undef + 按名导入存在性核对）：生产代码无其他同类遗漏；发现一处无关的悬空引用 scripts/web/app.js:75 f_renderBanner（REQ-20261201-005 提交 3d417870 遗留），只报告未修。详见条目 design.md 实施记录。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T17:01:58.392Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · ceaf11710ea4f37adab6dde56d4777380bf09f77 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T17:03:29.732Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · ceaf11710ea4f37adab6dde56d4777380bf09f77 · `node --test --test-name-pattern ^(?:SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次|SC-09 运行中新移入计划的条目被下一次 loop next 领到|SC-04 存量依赖不阻止领取|SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领|SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次|SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁|SC-07 loop check 返回 nextAction continue 且不带批次编号|SC-05 旧 batch 子命令只给迁移提示不再创建批次|SC-06 开发调度提示词不含批次号且含 loop check 核对入口|SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发|SC-12 终止本轮不影响在途运行并保留实施锁)$ scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` · 通过（退出码 0）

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
````

- 2026-12-03T17:03:30.423Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · ceaf11710ea4f37adab6dde56d4777380bf09f77 · `node --test --test-name-pattern ^(?:SC-10 任务面板以 loop 为中心且不再出现批次入口|SC-13 面板终止本轮需二次确认且不改写在途运行|SC-14 终止本轮且在途未收尾时可以再开一轮|SC-15 终止本轮且在途已收尾时可以再开一轮)$ scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 任务面板以 loop 为中心且不再出现批次入口
ok 2 - SC-13 面板终止本轮需二次确认且不改写在途运行
ok 3 - SC-14 终止本轮且在途未收尾时可以再开一轮
ok 4 - SC-15 终止本轮且在途已收尾时可以再开一轮
````

- 2026-12-03T17:03:33.481Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · ceaf11710ea4f37adab6dde56d4777380bf09f77 · `node --test --test-name-pattern ^(?:SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受|SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受|SC-18 全新项目 atb init 成功且初始化产物完整可用)$ scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受
ok 2 - SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受
ok 3 - SC-18 全新项目 atb init 成功且初始化产物完整可用
````

- 2026-12-03T17:03:33.777Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · ceaf11710ea4f37adab6dde56d4777380bf09f77 · `node --test --test-name-pattern ^(?:SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表|SC-20 全新项目页面初始化成功且看板产物完整)$ scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表
ok 2 - SC-20 全新项目页面初始化成功且看板产物完整
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T17:03:36.429Z · /Users/adichou/Documents/src/agent-team-board · 6ddad3708016da70fb92ca78775c20dc814ebcee · `node --test --test-name-pattern ^(?:SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次|SC-09 运行中新移入计划的条目被下一次 loop next 领到|SC-04 存量依赖不阻止领取|SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领|SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次|SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁|SC-07 loop check 返回 nextAction continue 且不带批次编号|SC-05 旧 batch 子命令只给迁移提示不再创建批次|SC-06 开发调度提示词不含批次号且含 loop check 核对入口|SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发|SC-12 终止本轮不影响在途运行并保留实施锁)$ scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` · 通过（退出码 0）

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
````

- 2026-12-03T17:03:37.110Z · /Users/adichou/Documents/src/agent-team-board · 6ddad3708016da70fb92ca78775c20dc814ebcee · `node --test --test-name-pattern ^(?:SC-10 任务面板以 loop 为中心且不再出现批次入口|SC-13 面板终止本轮需二次确认且不改写在途运行|SC-14 终止本轮且在途未收尾时可以再开一轮|SC-15 终止本轮且在途已收尾时可以再开一轮)$ scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 任务面板以 loop 为中心且不再出现批次入口
ok 2 - SC-13 面板终止本轮需二次确认且不改写在途运行
ok 3 - SC-14 终止本轮且在途未收尾时可以再开一轮
ok 4 - SC-15 终止本轮且在途已收尾时可以再开一轮
````

- 2026-12-03T17:03:40.270Z · /Users/adichou/Documents/src/agent-team-board · 6ddad3708016da70fb92ca78775c20dc814ebcee · `node --test --test-name-pattern ^(?:SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受|SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受|SC-18 全新项目 atb init 成功且初始化产物完整可用)$ scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受
ok 2 - SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受
ok 3 - SC-18 全新项目 atb init 成功且初始化产物完整可用
````

- 2026-12-03T17:03:40.623Z · /Users/adichou/Documents/src/agent-team-board · 6ddad3708016da70fb92ca78775c20dc814ebcee · `node --test --test-name-pattern ^(?:SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表|SC-20 全新项目页面初始化成功且看板产物完整)$ scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表
ok 2 - SC-20 全新项目页面初始化成功且看板产物完整
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-012/1796317318255-b76ebc73`。
