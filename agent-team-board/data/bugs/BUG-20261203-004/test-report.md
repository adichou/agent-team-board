# 测试报告 — BUG-20261203-004 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录

- 时间：2026-12-07T10:58:09.876Z
- 执行者：BUG-20261203-004-2
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004
- 上报时工作区 HEAD：b08b097ad44df2f7ad5a3d465210e2214fecce69

人工决策 A 基线校正后的收口重报。修复已在 dev（bb5c0844）：f_isValidWorktreeDir 要求 .git 指针指向本仓仍存在的登记目录，登记已注销的残留目录不再被误判为有效工作区，重试清理按残留口径删除或点名保留。本轮业务代码无改动，复验本单 11 个登记用例全绿（退出码 0），npm run lint 通过（退出码 0）。引入来源：未定位（排查线索见 design.md）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T10:58:15.255Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004 · b08b097ad44df2f7ad5a3d465210e2214fecce69 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T11:00:40.037Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-004 · b08b097ad44df2f7ad5a3d465210e2214fecce69 · `node --test --test-name-pattern ^(?:注销工作区后只剩已入库残留可重试|注销工作区后 Git 忽略项可随重试清除|注销工作区后失效 git 指针文件不应挡住清理|注销工作区后已入库文件被改动应保留且恢复后可重试|注销工作区后嵌套独有文件与软链接应带路径点名并保留|注销工作区后有独有文件应标出路径并保留|注销工作区后空残留目录可直接清掉|注销工作区后指向本仓已删登记的绝对路径指针不应挡住清理|注销工作区后未改动的已入库基线文件可随重试清除|注销工作区后与提交一致的二进制文件不应被误判为独有文件|注销工作区后删除残留失败时保留现场且故障排除后可重试)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 注销工作区后只剩已入库残留可重试
ok 2 - 注销工作区后有独有文件应标出路径并保留
ok 3 - 注销工作区后 Git 忽略项可随重试清除
ok 4 - 注销工作区后失效 git 指针文件不应挡住清理
ok 5 - 注销工作区后已入库文件被改动应保留且恢复后可重试
ok 6 - 注销工作区后嵌套独有文件与软链接应带路径点名并保留
ok 7 - 注销工作区后空残留目录可直接清掉
ok 8 - 注销工作区后指向本仓已删登记的绝对路径指针不应挡住清理
ok 9 - 注销工作区后未改动的已入库基线文件可随重试清除
ok 10 - 注销工作区后与提交一致的二进制文件不应被误判为独有文件
ok 11 - 注销工作区后删除残留失败时保留现场且故障排除后可重试
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-004/1796641094875-3577af8c`。
