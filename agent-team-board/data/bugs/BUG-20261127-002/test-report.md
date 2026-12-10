# 测试报告 — BUG-20261127-002 atb serve 在已有看板探活超时时误报启动失败

- 时间：2026-12-03T13:12:56.969Z
- 执行者：zcode-dev-170-14
- 测试框架：node --test + eslint（litenvi 口径）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-002
- 上报时工作区 HEAD：e460b791d3d290e7388361363901b49281e17376

修复 atb serve 探活两态折叠误报：f_probeHealth 结果区分 refused（端口空闲）/responded（有服务但健康非 200）/unconfirmed（超时）；探活失败非 refused 时先 f_confirmProbe 短暂复探给慢看板恢复机会；复探成功走复用（EXPECT-01），复探后仍无法确认且端口已有监听时明确输出端口、已有监听与健康检查未通过说明且不再盲目冷启动（EXPECT-02）。关联用例 2/2 绿，service-lifecycle 既有用例 2/2 绿，eslint 0 错 0 警。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T13:12:58.966Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-002 · e460b791d3d290e7388361363901b49281e17376 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T13:13:58.129Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-002 · e460b791d3d290e7388361363901b49281e17376 · `node --test --test-name-pattern ^(?:首次探活失败后恢复时 serve 应复用现有看板|健康检查持续失败时 serve 应明确提示端口已有监听)$ scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - 首次探活失败后恢复时 serve 应复用现有看板
ok 2 - 健康检查持续失败时 serve 应明确提示端口已有监听
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T13:14:01.452Z · /Users/adichou/Documents/src/agent-team-board · a5366597a55e73302f42707184256bc510527fc7 · `node --test --test-name-pattern ^(?:首次探活失败后恢复时 serve 应复用现有看板|健康检查持续失败时 serve 应明确提示端口已有监听)$ scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - 首次探活失败后恢复时 serve 应复用现有看板
ok 2 - 健康检查持续失败时 serve 应明确提示端口已有监听
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261127-002/1796303578914-52029cee`。
