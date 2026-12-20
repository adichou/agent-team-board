# 测试报告 — BUG-20261217-025 依赖一致性检查在依赖库处于调试模式（本地链接）时误报传递依赖未安装，挡住收口合回

- 时间：2026-12-17T15:53:40.229Z
- 执行者：zcode-deps-link-transitive
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-025
- 上报时工作区 HEAD：b6b5f92c60263ed36602d8ef9864ba65255d1f5f

依赖一致性检查改为只核对从锁文件根可达的包：本地链接库的传递依赖不再要求装在项目根；新用例 9/9（原 5 红）、既有 3/3 与关联 15 例全绿，lint 0 错

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T15:53:40.589Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-025 · b6b5f92c60263ed36602d8ef9864ba65255d1f5f · `npm run lint` · 通过（退出码 0）
- 2026-12-17T15:55:27.021Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-025 · b6b5f92c60263ed36602d8ef9864ba65255d1f5f · `node --test --test-name-pattern ^(?:SC-01 链接库的传递依赖未装在项目根时合回放行|SC-02 链接库的多级传递依赖未装在项目根时合回放行|SC-03 只经链接库 peerDependencies 引入的包未装时合回放行|SC-04 链接库可选依赖及其依赖未装在项目根时合回放行|SC-05 拒绝提示只点名真实不一致的包不出现被跳过的包)$ scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 链接库的传递依赖未装在项目根时合回放行
ok 2 - SC-02 链接库的多级传递依赖未装在项目根时合回放行
ok 3 - SC-03 只经链接库 peerDependencies 引入的包未装时合回放行
ok 4 - SC-04 链接库可选依赖及其依赖未装在项目根时合回放行
ok 5 - SC-05 拒绝提示只点名真实不一致的包不出现被跳过的包
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T15:55:28.211Z · /Users/adichou/Documents/src/agent-team-board · fd8f9d0807e048f24e0a28485246a2bb29d04c52 · `node --test --test-name-pattern ^(?:SC-01 链接库的传递依赖未装在项目根时合回放行|SC-02 链接库的多级传递依赖未装在项目根时合回放行|SC-03 只经链接库 peerDependencies 引入的包未装时合回放行|SC-04 链接库可选依赖及其依赖未装在项目根时合回放行|SC-05 拒绝提示只点名真实不一致的包不出现被跳过的包)$ scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 链接库的传递依赖未装在项目根时合回放行
ok 2 - SC-02 链接库的多级传递依赖未装在项目根时合回放行
ok 3 - SC-03 只经链接库 peerDependencies 引入的包未装时合回放行
ok 4 - SC-04 链接库可选依赖及其依赖未装在项目根时合回放行
ok 5 - SC-05 拒绝提示只点名真实不一致的包不出现被跳过的包
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-025/1797522820509-306c1153`。
