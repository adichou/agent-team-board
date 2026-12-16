# 测试报告 — REQ-20261215-003 「已合入」成为独立状态：状态机、看板分栏、发布自动完成、atb 命令与文档一起调整

- 时间：2026-12-16T03:10:29.346Z
- 执行者：dev-main
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003
- 上报时工作区 HEAD：76ea049f4ca747a7665065794822070ddcc1c0e8

复工第四轮（基线重留后重报）：merged 独立状态实现已在前几轮完成并经分析轮核阅入库，本轮无新增业务与用例改动——npm run lint 0 错 0 警告；本单 7 个关联测试文件 27 例全绿（board 4、drawer 3、cli 5、closeout 2、guard 2、docs 4、release-scope 7）；上轮被拦三个文件 14 例全绿（item-report 2、per-commit 2、req-detail-testcase 10），基线重留后重报。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T03:12:01.817Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T03:13:50.648Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SPEC-01-01 上报收口合回成功自动置为已合入|SPEC-01-02 重试合回成功同样自动置为已合入)$ scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01-01 上报收口合回成功自动置为已合入
ok 2 - SPEC-01-02 重试合回成功同样自动置为已合入
````

- 2026-12-16T03:13:50.943Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SPEC-02-01 状态接口拒绝把条目置为已合入|SPEC-13-01 已合入条目详情只留取消合入类操作|SPEC-12-01 已合入条目详情保留上报信息与清理解除入口)$ scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-12-01 已合入条目详情保留上报信息与清理解除入口
ok 2 - SPEC-13-01 已合入条目详情只留取消合入类操作
ok 3 - SPEC-02-01 状态接口拒绝把条目置为已合入
````

- 2026-12-16T03:13:52.442Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SPEC-02-02 终端拒绝把条目置为已合入|SPEC-03-01 终端拒绝已合入条目退回|SPEC-06-02 命令启动迁移存量已合入条目且幂等|SPEC-13-02 终端拒绝认领与上报已合入条目|SPEC-15-01 list 筛选与计数支持已合入)$ scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-02-02 终端拒绝把条目置为已合入
ok 2 - SPEC-03-01 终端拒绝已合入条目退回
ok 3 - SPEC-13-02 终端拒绝认领与上报已合入条目
ok 4 - SPEC-15-01 list 筛选与计数支持已合入
ok 5 - SPEC-06-02 命令启动迁移存量已合入条目且幂等
````

- 2026-12-16T03:13:52.753Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SPEC-17-01 Agent 执行 atb status merged 被守卫拦截|SPEC-17-02 Agent 调状态接口置已合入被守卫拦截)$ scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-17-01 Agent 执行 atb status merged 被守卫拦截
ok 2 - SPEC-17-02 Agent 调状态接口置已合入被守卫拦截
````

- 2026-12-16T03:13:52.887Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SPEC-06-01 存量已合入条目启动迁移且徽标下线|SPEC-09-01 看板分栏出现已合入档并取消待测试档|SPEC-10-01 已上报未合入条目显示为开发中|SPEC-14-01 待测试字样退出看板界面)$ scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-09-01 看板分栏出现已合入档并取消待测试档
ok 2 - SPEC-10-01 已上报未合入条目显示为开发中
ok 3 - SPEC-06-01 存量已合入条目启动迁移且徽标下线
ok 4 - SPEC-14-01 待测试字样退出看板界面
````

- 2026-12-16T03:13:54.517Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SC-3-01 发布成功后版本计划内已合入条目自动完成|SC-3-02 已完成条目不变且非已合入条目跳过不阻塞|SC-1-01 新建与添加面板只列已合入条目)$ scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 新建与添加面板只列已合入条目
ok 2 - SC-3-01 发布成功后版本计划内已合入条目自动完成
ok 3 - SC-3-02 已完成条目不变且非已合入条目跳过不阻塞
````

- 2026-12-16T03:13:56.581Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-003 · 649c22d6dfbfd28db7369e9b92951fed57cd7f36 · `node --test --test-name-pattern ^(?:SPEC-18-01 技能文档状态机写明已合入主干|SPEC-18-02 收尾规范同步已合入口径|SPEC-18-03 仓库协作规则与已合入状态一致|SPEC-18-04 命令说明无待测试残留)$ scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-18-01 技能文档状态机写明已合入主干
ok 2 - SPEC-18-02 收尾规范同步已合入口径
ok 3 - SPEC-18-03 仓库协作规则与已合入状态一致
ok 4 - SPEC-18-04 命令说明无待测试残留
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T03:13:57.826Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SPEC-01-01 上报收口合回成功自动置为已合入|SPEC-01-02 重试合回成功同样自动置为已合入)$ scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01-01 上报收口合回成功自动置为已合入
ok 2 - SPEC-01-02 重试合回成功同样自动置为已合入
````

- 2026-12-16T03:13:58.179Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SPEC-02-01 状态接口拒绝把条目置为已合入|SPEC-13-01 已合入条目详情只留取消合入类操作|SPEC-12-01 已合入条目详情保留上报信息与清理解除入口)$ scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-12-01 已合入条目详情保留上报信息与清理解除入口
ok 2 - SPEC-13-01 已合入条目详情只留取消合入类操作
ok 3 - SPEC-02-01 状态接口拒绝把条目置为已合入
````

- 2026-12-16T03:13:59.600Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SPEC-02-02 终端拒绝把条目置为已合入|SPEC-03-01 终端拒绝已合入条目退回|SPEC-06-02 命令启动迁移存量已合入条目且幂等|SPEC-13-02 终端拒绝认领与上报已合入条目|SPEC-15-01 list 筛选与计数支持已合入)$ scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-02-02 终端拒绝把条目置为已合入
ok 2 - SPEC-03-01 终端拒绝已合入条目退回
ok 3 - SPEC-13-02 终端拒绝认领与上报已合入条目
ok 4 - SPEC-15-01 list 筛选与计数支持已合入
ok 5 - SPEC-06-02 命令启动迁移存量已合入条目且幂等
````

- 2026-12-16T03:13:59.943Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SPEC-17-01 Agent 执行 atb status merged 被守卫拦截|SPEC-17-02 Agent 调状态接口置已合入被守卫拦截)$ scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-17-01 Agent 执行 atb status merged 被守卫拦截
ok 2 - SPEC-17-02 Agent 调状态接口置已合入被守卫拦截
````

- 2026-12-16T03:14:00.086Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SPEC-06-01 存量已合入条目启动迁移且徽标下线|SPEC-09-01 看板分栏出现已合入档并取消待测试档|SPEC-10-01 已上报未合入条目显示为开发中|SPEC-14-01 待测试字样退出看板界面)$ scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-09-01 看板分栏出现已合入档并取消待测试档
ok 2 - SPEC-10-01 已上报未合入条目显示为开发中
ok 3 - SPEC-06-01 存量已合入条目启动迁移且徽标下线
ok 4 - SPEC-14-01 待测试字样退出看板界面
````

- 2026-12-16T03:14:01.756Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SC-3-01 发布成功后版本计划内已合入条目自动完成|SC-3-02 已完成条目不变且非已合入条目跳过不阻塞|SC-1-01 新建与添加面板只列已合入条目)$ scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 新建与添加面板只列已合入条目
ok 2 - SC-3-01 发布成功后版本计划内已合入条目自动完成
ok 3 - SC-3-02 已完成条目不变且非已合入条目跳过不阻塞
````

- 2026-12-16T03:14:03.825Z · /Users/adichou/Documents/src/agent-team-board · 46ac09064837042001512b7e3c4280f17c9a7767 · `node --test --test-name-pattern ^(?:SPEC-18-01 技能文档状态机写明已合入主干|SPEC-18-02 收尾规范同步已合入口径|SPEC-18-03 仓库协作规则与已合入状态一致|SPEC-18-04 命令说明无待测试残留)$ scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-18-01 技能文档状态机写明已合入主干
ok 2 - SPEC-18-02 收尾规范同步已合入口径
ok 3 - SPEC-18-03 仓库协作规则与已合入状态一致
ok 4 - SPEC-18-04 命令说明无待测试残留
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261215-003/1797390721628-056d2054`。
