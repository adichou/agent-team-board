# 测试报告 — BUG-20261218-005 合回后依赖安装会把本地调试模式的库换回 npm 版本，安装后应按设置自动恢复

- 时间：2026-12-18T10:06:55.383Z
- 执行者：zcode-depdebug-restore-resume
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-005
- 上报时工作区 HEAD：f13a1a512609d9183b4961a84ca29389ef775651

复工收口：合回后复验依赖安装自动恢复本地调试链接。两处安装调用点（同步 f_verifyMergedWorktree 与异步孪生 f_verifyMergedWorktreeAsync，两体同步维护）在安装前经 i_depDebugView 取 Node 栈调试库清单（磁盘形态为准，必须安装前取），安装成功且清单非空时经 i_applyDepDebug 统一通道单条 npm install --no-save 恢复全部开发目录并回读校验，恢复先于复验；恢复失败与依赖安装失败同口径留痕、点名库并跳过复验，不静默放过；未改清单或锁文件不安装不恢复（installRequired 判定不变）。复工同步 fix-timer：与 BUG-20261218-013 的构建同源校验改动在 scripts/lib/worktree.mjs 重叠产生 1 处冲突（import 区），按两侧都保留解决——安装与恢复照旧，i_assertDispatchBuildConsistency 仍在合回前验证通过后、即将写 dev 的位置（同步/异步合回体各一处）。引入来源：REQ-20261216-004（依赖本地调试模式使链接态成为受支持的日常状态）与 REQ-20261127-002（合回后依赖安装）组合暴露。验证（复工同步主干后实测）：npm run lint 0 错 0 警；本单 3 条登记用例 SC-01/02/03 全绿（观测辅助函数 f_isDebugLinked 已按分析轮修订为 statSync 穿链接口径）；关联既有用例 14 个测试文件 40 例全绿（dep-debug 4 文件 16 例；mergeback/worktree bin 4 文件 8 例——mergeback-env-atbdir 同步与异步、mergeback-rerun-failed、status-accepted-return-worktree；013 构建同源校验 bin 与 UI 2 文件 9 例——build-consistency、build-consistency-health；worktree 记录与异步合回 UI 4 文件 7 例——worktree-records、worktree-records-refresh、deferred-mergeback-async、cron-manual-dev-mergeback）；主干已知稳定失败 deferred-mergeback-server-timer（REQ-20261218-006 遗留、BUG-20261218-017 范围）修复前后各跑一次均 1 条失败，失败数未变化。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T10:06:55.778Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-005 · f13a1a512609d9183b4961a84ca29389ef775651 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T10:08:32.921Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-005 · f13a1a512609d9183b4961a84ca29389ef775651 · `node --test --test-name-pattern ^(?:SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验|SC-03 确认并继续异步合回后依赖安装自动恢复调试链接|SC-02 恢复失败时清理待处理点名库且复验不继续)$ scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验
ok 2 - SC-02 恢复失败时清理待处理点名库且复验不继续
ok 3 - SC-03 确认并继续异步合回后依赖安装自动恢复调试链接
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T10:08:34.439Z · /Users/adichou/Documents/src/agent-team-board · 09a6a266a70f621cbd83622c0e8e1230a8240abe · `node --test --test-name-pattern ^(?:SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验|SC-03 确认并继续异步合回后依赖安装自动恢复调试链接|SC-02 恢复失败时清理待处理点名库且复验不继续)$ scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验
ok 2 - SC-02 恢复失败时清理待处理点名库且复验不继续
ok 3 - SC-03 确认并继续异步合回后依赖安装自动恢复调试链接
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-005/1797588415654-ed15958d`。
