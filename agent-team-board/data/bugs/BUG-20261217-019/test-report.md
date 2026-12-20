# 测试报告 — BUG-20261217-019 开发代码变更报告写死 scripts/tests/，不认项目声明的测试目录

- 时间：2026-12-18T19:41:14.285Z
- 执行者：dev-loop-31
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-019
- 上报时工作区 HEAD：af967d790e369be7c10569e5d2567c458f5f94b6

修复开发代码变更报告写死 scripts/tests/：新增统一测试目录解析（项目配置声明 ∪ 任务设置，都解析不到回落 scripts/tests），报告分类、提交分组、确认复验、worktree 归组、基线留存与清理共用同一解析；Node 走 ESLint 配置 createConfig testDir 静态 AST 解析，SwiftPM 读 Package.swift testTarget 路径（缺省 Tests/<目标名>）。新增 3 条用例登记并全绿；按交回分析裁决修订 REQ-20261203-001 回归用例 SC-TR-10；lint 0 错 0 警；本单界面用例单跑 5 遍与同族并行复核均通过。引入来源 REQ-20261203-001（经 atb list 核验）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:16:04.602Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-019 · 0201fedb3f8f459db79231a653da2c51fd8812f3 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:17:32.779Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-019 · 0201fedb3f8f459db79231a653da2c51fd8812f3 · `node --test --test-name-pattern ^(?:SC-01 项目声明和任务设置合并分类|SC-02 Swift 测试目标路径进入报告|SC-03 项目声明缺失时采用任务设置)$ scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 项目声明和任务设置合并分类
ok 2 - SC-02 Swift 测试目标路径进入报告
ok 3 - SC-03 项目声明缺失时采用任务设置
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:17:35.054Z · /Users/adichou/Documents/src/agent-team-board · 06cf8e239e686a2e388f499ae12d38f0df55f3c5 · `node --test --test-name-pattern ^(?:SC-01 项目声明和任务设置合并分类|SC-02 Swift 测试目标路径进入报告|SC-03 项目声明缺失时采用任务设置)$ scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 项目声明和任务设置合并分类
ok 2 - SC-02 Swift 测试目标路径进入报告
ok 3 - SC-03 项目声明缺失时采用任务设置
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-019/1797624964469-9e235d06`。
