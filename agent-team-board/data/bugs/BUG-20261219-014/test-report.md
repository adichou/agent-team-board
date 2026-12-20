# 测试报告 — BUG-20261219-014 main 本地打包在未装依赖的隔离工作树里执行：prepack 需要构建时 npm pack 失败（退出码 127）

- 时间：2026-12-19T16:19:23.437Z
- 执行者：sess_subagent_agent_6e899cb5-35c6-442c-9709-6e5aec96567e
- 测试框架：node:test + litenvi-node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-014
- 上报时工作区 HEAD：54623c696720afe14f2e7dc790e6d13b840c0284

第⑨步 main 打包前在隔离工作树安装依赖（有锁文件 npm ci、无锁 npm install，与第⑧步同口径），抽出共享接口 i_installIsolatedDeps；失败/超时按第⑧步文案抛错并清理工作树。lint 通过，SC-01~03 全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T16:41:43.725Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-014 · e614e4e8c688a53855401510c0d2e2bb7c68b4d9 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T16:43:14.540Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-014 · e614e4e8c688a53855401510c0d2e2bb7c68b4d9 · `node --test --test-name-pattern ^(?:SC-01 main 打包前在隔离工作树安装依赖并成功打包|SC-02 无锁文件的打包工作树用 npm install|SC-03 打包工作树安装失败时第⑨步失败并写明原因)$ scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 main 打包前在隔离工作树安装依赖并成功打包
ok 2 - SC-02 无锁文件的打包工作树用 npm install
ok 3 - SC-03 打包工作树安装失败时第⑨步失败并写明原因
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T16:43:16.439Z · /Users/adichou/Documents/src/agent-team-board · 66b9ecbf81f2a6efa6a39bff5c794ed04156e3b0 · `node --test --test-name-pattern ^(?:SC-01 main 打包前在隔离工作树安装依赖并成功打包|SC-02 无锁文件的打包工作树用 npm install|SC-03 打包工作树安装失败时第⑨步失败并写明原因)$ scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 main 打包前在隔离工作树安装依赖并成功打包
ok 2 - SC-02 无锁文件的打包工作树用 npm install
ok 3 - SC-03 打包工作树安装失败时第⑨步失败并写明原因
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-014/1797698503595-8f882d2c`。
