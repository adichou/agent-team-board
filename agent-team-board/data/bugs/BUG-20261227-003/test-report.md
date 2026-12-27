# 测试报告 — BUG-20261227-003 全量测试红灯：引用块缺 method 字段时只报写法不合规，不再写明规格编号与不可解析，回退 REQ-20260916-008 SPEC-1 拦下契约

- 时间：2026-12-27T03:34:12.779Z
- 执行者：agent-team-board-BUG-20261227-003
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-003
- 上报时工作区 HEAD：7319401dcef702b02ee4e5d4519f3d01d1a7d5c0

坏块前置拦截保留，四个上报/回执入口拦下信息并排补回 REQ-20260916-008 三要素（规格编号、不可解析、豁免形态）；引入来源 BUG-20261226-004（a325b0e12）。lint 0错0警；本单4例红转绿；守卫文件24/24；邻近回归16+51例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-27T03:34:13.452Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-003 · 7319401dcef702b02ee4e5d4519f3d01d1a7d5c0 · `npm run lint` · 通过（退出码 0）
- 2026-12-27T03:36:40.754Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-003 · 7319401dcef702b02ee4e5d4519f3d01d1a7d5c0 · `node --test --test-name-pattern ^(?:SC-01 试运行拦下坏引用块时同时写明规格编号与不可解析|SC-02 正式上报拦下坏引用块时同时写明规格编号与不可解析|SC-03 回执拦下坏引用块时同时写明规格编号与不可解析|SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析)$ scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 试运行拦下坏引用块时同时写明规格编号与不可解析
ok 2 - SC-02 正式上报拦下坏引用块时同时写明规格编号与不可解析
ok 3 - SC-03 回执拦下坏引用块时同时写明规格编号与不可解析
ok 4 - SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-27T03:38:59.583Z · /Users/adichou/Documents/src/agent-team-board · 63a93f6676eaf70154db51d5c47fcf74f344cded · `npm run lint` · 通过（退出码 0）
- 2026-12-27T03:42:33.800Z · /Users/adichou/Documents/src/agent-team-board · 63a93f6676eaf70154db51d5c47fcf74f344cded · `node --test --test-name-pattern ^(?:SC-01 试运行拦下坏引用块时同时写明规格编号与不可解析|SC-02 正式上报拦下坏引用块时同时写明规格编号与不可解析|SC-03 回执拦下坏引用块时同时写明规格编号与不可解析|SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析)$ scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 试运行拦下坏引用块时同时写明规格编号与不可解析
ok 2 - SC-02 正式上报拦下坏引用块时同时写明规格编号与不可解析
ok 3 - SC-03 回执拦下坏引用块时同时写明规格编号与不可解析
ok 4 - SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析
````


已合回，代码检视失败：复验期间 dev 已前进（本次选定 63a93f6676eaf70154db51d5c47fcf74f344cded，现为 452582ee62f0b46a1e74f2660558b5b2f59449d1），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261227-003/1798342453245-fef82309`。
