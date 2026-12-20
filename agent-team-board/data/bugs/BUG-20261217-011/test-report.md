# 测试报告 — BUG-20261217-011 atb 进程被强行终止后遗留收口锁，持有者已死仍阻塞合回近 4 小时

- 时间：2026-12-16T23:28:24.645Z
- 执行者：dev-6
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-011
- 上报时工作区 HEAD：92ca4edc8a50a16e027807b3492d43cd134befec

修复收口锁死持有者阻塞合回：i_acquireLock 在年龄判定外增加持有者存活接管（有限TTL+合法pid+信号0探测ESRCH才接管，EPERM按存活，Infinity锁不参与）；引入来源 REQ-20261127-002。本单2例转绿，受影响BUG-20261204-004用例bin 20/20、ui 8/8通过，lint 0错0警

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T23:59:54.439Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-011 · 18b4264d29d28349749ed52507a9154709f2d8f8 · `npm run lint` · 通过（退出码 0）
- 2026-12-17T00:01:23.919Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-011 · 18b4264d29d28349749ed52507a9154709f2d8f8 · `node --test --test-name-pattern ^(?:SC-1 持有者已死的收口锁被重试收口接管且用后释放|SC-2 持有者已死的收口锁被解除清理记录接管并正常解除)$ scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 持有者已死的收口锁被重试收口接管且用后释放
ok 2 - SC-2 持有者已死的收口锁被解除清理记录接管并正常解除
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T00:01:24.602Z · /Users/adichou/Documents/src/agent-team-board · ffdb675493b72d3cbeb0eb3dcd8130955c546bfc · `node --test --test-name-pattern ^(?:SC-1 持有者已死的收口锁被重试收口接管且用后释放|SC-2 持有者已死的收口锁被解除清理记录接管并正常解除)$ scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 持有者已死的收口锁被重试收口接管且用后释放
ok 2 - SC-2 持有者已死的收口锁被解除清理记录接管并正常解除
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-011/1797465594323-19f03048`。
