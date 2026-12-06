# 测试报告 — REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态

- 时间：2026-12-06T06:52:46.247Z
- 执行者：zcode-loop-1206b
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012
- 上报时工作区 HEAD：1fa282f8a5c72dc8603ce1a98bb989d9afeba909

r6（run-20261206-817）：按 AI 测试四个红灯补齐实现，用例与 lint 配置零改动。SC-35 分析运行记录不再写恒为 null 的 batchId 字段（refine-store f_newRefineRun 改为传了才写，存量旧记录保留可读）；SC-37/38 面板首帧补「读取中…/读取失败：原因+重试」状态机（state.batch/refine.error + 占位渲染 + 重试绑定，进入任务模块预取当前轮数据保证失败态确定性，AI 开发与 AI 分析两分区对称）；SC-39 复制调度提示词成功后按钮短暂显示「已复制」。本单四个用例文件 40/40 全绿，npm run lint 0 错 0 警；回归对照 tasks.test.mjs 22/22、ui/batch 28/28、refine 相关 12 套件 103/103、force-closeout 7/7、i18n-wiring 4/4 等均绿，无由绿变红；dispatch-draft SC-10 与 dev 基线同为红属既有失败只报告不修。i18n 新增 3 词条中英同步。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T06:52:48.880Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 235cce9baeb9038df776e10fe60f76b4ecd2fb53 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T06:54:05.012Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 235cce9baeb9038df776e10fe60f76b4ecd2fb53 · `node --test --test-name-pattern ^(?:SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次|SC-09 运行中新移入计划的条目被下一次 loop next 领到|SC-04 存量依赖不阻止领取|SC-27 已认领的已计划条目不被领取且不阻断后面的条目|SC-28 状态文件损坏的条目被跳过且不阻断领取|SC-32 主仓工作区脏不影响领取且快照写入运行记录|SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领|SC-29 退回已计划的失败条目可被 loop next 再领|SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次|SC-36 运行中新接受的条目被下一次_refine_next_领到|SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁|SC-07 loop check 返回 nextAction continue 且不带批次编号|SC-35 分析运行记录不带批次编号且不新建分析批次目录|SC-23 其余旧_batch_子命令都只给迁移提示|SC-05 旧 batch 子命令只给迁移提示不再创建批次|SC-34 旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录|SC-06 开发调度提示词不含批次号且含 loop check 核对入口|SC-33 队列有两百条可领条目时核对输出仍不超过两千字节|SC-21 磁盘上的旧批次账本不再影响 loop next 领取|SC-22 在途运行不被重复派发且不产生新运行记录|SC-30 在途未收尾时核对返回待关注且领取返回等待回执|SC-24 分析挂起与在途的条目不重复领取|SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发|SC-12 终止本轮不影响在途运行并保留实施锁|SC-31 重复终止幂等且在途收尾后仍保持终止不派发)$ scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` · 通过（退出码 0）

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
ok 16 - SC-27 已认领的已计划条目不被领取且不阻断后面的条目
ok 17 - SC-28 状态文件损坏的条目被跳过且不阻断领取
ok 18 - SC-29 退回已计划的失败条目可被 loop next 再领
ok 19 - SC-30 在途未收尾时核对返回待关注且领取返回等待回执
ok 20 - SC-31 重复终止幂等且在途收尾后仍保持终止不派发
ok 21 - SC-32 主仓工作区脏不影响领取且快照写入运行记录
ok 22 - SC-33 队列有两百条可领条目时核对输出仍不超过两千字节
ok 23 - SC-34 旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录
ok 24 - SC-35 分析运行记录不带批次编号且不新建分析批次目录
ok 25 - SC-36 运行中新接受的条目被下一次_refine_next_领到
````

- 2026-12-06T06:54:05.704Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 235cce9baeb9038df776e10fe60f76b4ecd2fb53 · `node --test --test-name-pattern ^(?:SC-10 任务面板以 loop 为中心且不再出现批次入口|SC-25 队列已空时点开始不进入运行态|SC-26 已有一轮在运行时重复启动被拒绝|SC-13 面板终止本轮需二次确认且不改写在途运行|SC-14 终止本轮且在途未收尾时可以再开一轮|SC-15 终止本轮且在途已收尾时可以再开一轮|SC-40 分析分区以_loop_为中心且不再出现批次入口|SC-37 面板读取期间显示读取中且按钮可见不可点|SC-38 面板读取失败时显示原因与重试且不误显示运行中|SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制)$ scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 任务面板以 loop 为中心且不再出现批次入口
ok 2 - SC-13 面板终止本轮需二次确认且不改写在途运行
ok 3 - SC-14 终止本轮且在途未收尾时可以再开一轮
ok 4 - SC-15 终止本轮且在途已收尾时可以再开一轮
ok 5 - SC-25 队列已空时点开始不进入运行态
ok 6 - SC-26 已有一轮在运行时重复启动被拒绝
ok 7 - SC-37 面板读取期间显示读取中且按钮可见不可点
ok 8 - SC-38 面板读取失败时显示原因与重试且不误显示运行中
ok 9 - SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制
ok 10 - SC-40 分析分区以_loop_为中心且不再出现批次入口
````

- 2026-12-06T06:54:09.781Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 235cce9baeb9038df776e10fe60f76b4ecd2fb53 · `node --test --test-name-pattern ^(?:SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受|SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受|SC-18 全新项目 atb init 成功且初始化产物完整可用)$ scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受
ok 2 - SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受
ok 3 - SC-18 全新项目 atb init 成功且初始化产物完整可用
````

- 2026-12-06T06:54:10.004Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-012 · 235cce9baeb9038df776e10fe60f76b4ecd2fb53 · `node --test --test-name-pattern ^(?:SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表|SC-20 全新项目页面初始化成功且看板产物完整)$ scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表
ok 2 - SC-20 全新项目页面初始化成功且看板产物完整
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T06:54:11.741Z · /Users/adichou/Documents/src/agent-team-board · afbfc171d0e10438cad2d04c036dad30fccfd9a4 · `node --test --test-name-pattern ^(?:SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次|SC-09 运行中新移入计划的条目被下一次 loop next 领到|SC-04 存量依赖不阻止领取|SC-27 已认领的已计划条目不被领取且不阻断后面的条目|SC-28 状态文件损坏的条目被跳过且不阻断领取|SC-32 主仓工作区脏不影响领取且快照写入运行记录|SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领|SC-29 退回已计划的失败条目可被 loop next 再领|SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次|SC-36 运行中新接受的条目被下一次_refine_next_领到|SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁|SC-07 loop check 返回 nextAction continue 且不带批次编号|SC-35 分析运行记录不带批次编号且不新建分析批次目录|SC-23 其余旧_batch_子命令都只给迁移提示|SC-05 旧 batch 子命令只给迁移提示不再创建批次|SC-34 旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录|SC-06 开发调度提示词不含批次号且含 loop check 核对入口|SC-33 队列有两百条可领条目时核对输出仍不超过两千字节|SC-21 磁盘上的旧批次账本不再影响 loop next 领取|SC-22 在途运行不被重复派发且不产生新运行记录|SC-30 在途未收尾时核对返回待关注且领取返回等待回执|SC-24 分析挂起与在途的条目不重复领取|SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发|SC-12 终止本轮不影响在途运行并保留实施锁|SC-31 重复终止幂等且在途收尾后仍保持终止不派发)$ scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` · 通过（退出码 0）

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
ok 16 - SC-27 已认领的已计划条目不被领取且不阻断后面的条目
ok 17 - SC-28 状态文件损坏的条目被跳过且不阻断领取
ok 18 - SC-29 退回已计划的失败条目可被 loop next 再领
ok 19 - SC-30 在途未收尾时核对返回待关注且领取返回等待回执
ok 20 - SC-31 重复终止幂等且在途收尾后仍保持终止不派发
ok 21 - SC-32 主仓工作区脏不影响领取且快照写入运行记录
ok 22 - SC-33 队列有两百条可领条目时核对输出仍不超过两千字节
ok 23 - SC-34 旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录
ok 24 - SC-35 分析运行记录不带批次编号且不新建分析批次目录
ok 25 - SC-36 运行中新接受的条目被下一次_refine_next_领到
````

- 2026-12-06T06:54:12.418Z · /Users/adichou/Documents/src/agent-team-board · afbfc171d0e10438cad2d04c036dad30fccfd9a4 · `node --test --test-name-pattern ^(?:SC-10 任务面板以 loop 为中心且不再出现批次入口|SC-25 队列已空时点开始不进入运行态|SC-26 已有一轮在运行时重复启动被拒绝|SC-13 面板终止本轮需二次确认且不改写在途运行|SC-14 终止本轮且在途未收尾时可以再开一轮|SC-15 终止本轮且在途已收尾时可以再开一轮|SC-40 分析分区以_loop_为中心且不再出现批次入口|SC-37 面板读取期间显示读取中且按钮可见不可点|SC-38 面板读取失败时显示原因与重试且不误显示运行中|SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制)$ scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 任务面板以 loop 为中心且不再出现批次入口
ok 2 - SC-13 面板终止本轮需二次确认且不改写在途运行
ok 3 - SC-14 终止本轮且在途未收尾时可以再开一轮
ok 4 - SC-15 终止本轮且在途已收尾时可以再开一轮
ok 5 - SC-25 队列已空时点开始不进入运行态
ok 6 - SC-26 已有一轮在运行时重复启动被拒绝
ok 7 - SC-37 面板读取期间显示读取中且按钮可见不可点
ok 8 - SC-38 面板读取失败时显示原因与重试且不误显示运行中
ok 9 - SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制
ok 10 - SC-40 分析分区以_loop_为中心且不再出现批次入口
````

- 2026-12-06T06:54:16.527Z · /Users/adichou/Documents/src/agent-team-board · afbfc171d0e10438cad2d04c036dad30fccfd9a4 · `node --test --test-name-pattern ^(?:SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受|SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受|SC-18 全新项目 atb init 成功且初始化产物完整可用)$ scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受
ok 2 - SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受
ok 3 - SC-18 全新项目 atb init 成功且初始化产物完整可用
````

- 2026-12-06T06:54:16.749Z · /Users/adichou/Documents/src/agent-team-board · afbfc171d0e10438cad2d04c036dad30fccfd9a4 · `node --test --test-name-pattern ^(?:SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表|SC-20 全新项目页面初始化成功且看板产物完整)$ scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表
ok 2 - SC-20 全新项目页面初始化成功且看板产物完整
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-012/1796539968628-03c41766`。
