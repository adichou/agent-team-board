# 测试报告 — BUG-20261202-034 批量开发沿用旧执行规范，将新日志写入 docs 旧目录

- 时间：2026-12-02T23:18:57.598Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board 界面黑盒 + i_createMockAgent 经真实 atb batch create CLI）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-034
- 上报时工作区 HEAD：c0caf7a20fc8c42351b115ae2140dd8fa1b34d34

修复：批次数据目录初始化时执行规范副本从「缺失才复制」改为「每次从插件当前规范刷新覆盖」（scripts/lib/batch.mjs）——存量项目指向 docs/agent-team-board 旧布局的旧副本不再永远不刷新，新批次提示词与运行材料路径统一指向 agent-team-board/runtime/dispatch；批次内快照与历史批次账本不受影响（SC-WS-03 护栏）。旧目录清理：主仓 docs/agent-team-board/ 下 43 个历史运行目录的证据文件已不覆盖式并入 agent-team-board/runtime/dispatch/runs/（同名目录合并、仅补缺失文件），确认后整个 docs/agent-team-board/ 已删除；既有 migrate 子命令口径不受影响。TDD：本单 3 例（SC-WS-01 存量旧副本刷新 / SC-WS-02 首次初始化取插件当前规范 / SC-WS-03 历史快照不覆盖）先红后绿；邻接 batch-agent/batch-lifecycle 套件复跑，其中「长标题在 Agent 自动收口提交中完整保留」在主仓 dev 上同样失败（BUG-20261201-008 在途条目自身问题，非本单引入）；eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T23:19:00.323Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-034 · c0caf7a20fc8c42351b115ae2140dd8fa1b34d34 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T23:20:00.101Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-034 · c0caf7a20fc8c42351b115ae2140dd8fa1b34d34 · `node --test --test-name-pattern ^(?:SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本)$ scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T23:20:01.585Z · /Users/adichou/Documents/src/agent-team-board · 25cd3edad2bf5b83c20102a0441221329d0a4450 · `node --test --test-name-pattern ^(?:SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本)$ scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-034/1796253540269-c347414f`。
