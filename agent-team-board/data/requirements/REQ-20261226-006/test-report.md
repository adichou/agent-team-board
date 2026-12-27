# 测试报告 — REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0（清单、锁文件、登记键同步，并修订冻结旧版本的用例）

- 时间：2026-12-26T16:03:19.425Z
- 执行者：dev-worker-7
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-006
- 上报时工作区 HEAD：b5d39da7565d872580ff5bee19ad35fe37be4a44

按登记键五步把 litenvi-node 与 atb-eslint-plugin 从 1.3.0 升到 npm 精确版 1.4.0：npm install <包>@1.4.0 --save-exact 逐包重装，锁文件无 ../ 键与 link 条目（插件嵌套 litenvi-node 1.2.0 保留），「//」登记键两行同步 1.4.0。验证全部跑在 npm 版 1.4.0：node --test package.test.mjs 15 过 0 败、eslint.config.test.mjs 43 过 0 败，npm run lint 0 错 0 警；全新目录 npm ci 还原成功且两包为普通目录 1.4.0。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-26T16:10:13.558Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-006 · b5d39da7565d872580ff5bee19ad35fe37be4a44 · `npm run lint` · 通过（退出码 0）
- 2026-12-26T16:18:40.472Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-006 · b5d39da7565d872580ff5bee19ad35fe37be4a44 · `node --test --test-name-pattern ^(?:SC-01 清单两条生态依赖升级到 1\.4\.0 精确写法|SC-02 登记键当前写法登记两行同步为 1\.4\.0|SC-03 锁文件生态依赖条目升级到 1\.4\.0 且无本地链接残留|清单生态依赖只写 npm 精确正式版本|REQ-20261217-001 依赖接入含页面全局写入检查的 atb-eslint-plugin 版本)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单生态依赖只写 npm 精确正式版本
ok 2 - REQ-20261217-001 依赖接入含页面全局写入检查的 atb-eslint-plugin 版本
ok 3 - SC-01 清单两条生态依赖升级到 1.4.0 精确写法
ok 4 - SC-02 登记键当前写法登记两行同步为 1.4.0
ok 5 - SC-03 锁文件生态依赖条目升级到 1.4.0 且无本地链接残留
````

- 2026-12-26T16:18:52.617Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261226-006 · b5d39da7565d872580ff5bee19ad35fe37be4a44 · `node --test --test-name-pattern ^(?:SC-06 清单浮动版本范围被生效配置拦截)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 清单浮动版本范围被生效配置拦截
````


## 合回后复验

- 2026-12-26T16:19:06.354Z · /Users/adichou/Documents/src/agent-team-board · e26d170dbd8f5ba34aa7c76f50ae98d721799ff2 · `npm install` · 通过（退出码 0）

- 2026-12-26T16:19:07.705Z · /Users/adichou/Documents/src/agent-team-board · e26d170dbd8f5ba34aa7c76f50ae98d721799ff2 · `node --test --test-name-pattern ^(?:SC-01 清单两条生态依赖升级到 1\.4\.0 精确写法|SC-02 登记键当前写法登记两行同步为 1\.4\.0|SC-03 锁文件生态依赖条目升级到 1\.4\.0 且无本地链接残留|清单生态依赖只写 npm 精确正式版本|REQ-20261217-001 依赖接入含页面全局写入检查的 atb-eslint-plugin 版本)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单生态依赖只写 npm 精确正式版本
ok 2 - REQ-20261217-001 依赖接入含页面全局写入检查的 atb-eslint-plugin 版本
ok 3 - SC-01 清单两条生态依赖升级到 1.4.0 精确写法
ok 4 - SC-02 登记键当前写法登记两行同步为 1.4.0
ok 5 - SC-03 锁文件生态依赖条目升级到 1.4.0 且无本地链接残留
````

- 2026-12-26T16:19:22.666Z · /Users/adichou/Documents/src/agent-team-board · e26d170dbd8f5ba34aa7c76f50ae98d721799ff2 · `node --test --test-name-pattern ^(?:SC-06 清单浮动版本范围被生效配置拦截)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 清单浮动版本范围被生效配置拦截
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261226-006/1798301413298-256e7210`。
