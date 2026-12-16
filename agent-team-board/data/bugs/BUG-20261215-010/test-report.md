# 测试报告 — BUG-20261215-010 npm 两步验证「浏览器验证」立即失败：script: tcgetattr/ioctl: Operation not supported on socket（stdin 为套接字），且误报为账号不支持

- 时间：2026-12-15T23:34:36.290Z
- 执行者：dev-j1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-010
- 上报时工作区 HEAD：c8760429450672c1901522ca2ce39d6e115d484f

复工复验（上一轮 dev-12 实施后被人工退回已计划，撤单重排）：实现零改动，与 dev 同步（合并 c92eefa5）后全量复验通过。修复内容：i_startNpmWebAuth 启动 script 显式 stdio:['ignore','pipe','pipe'] 不接管 stdin（macOS 27 套接字 stdin 根因）；失败文案按「script 启动失败 / npm 已启动但无网址」分流并登记 i18n 英文动态条目。验证：lint 0 错 0 警；本单 2/2 绿；关联回归 REQ-20261210-005 12/12、BUG-20261215-011 5/5、i18n 10/10 全绿；稳定性复核单跑 10 遍与同族并行 19/19 全绿。真实账号端到端（UC-03）列未验证（需人工）。引入来源：REQ-20261210-005（spawn('script',…) 默认 pipe 且既有用例在 script 命令边界打桩致 spawn 形态不可见）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:10:29.925Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-010 · b4c3d0505435ad26bc0f4c593f5d79462f4c1b1a · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:12:11.081Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-010 · b4c3d0505435ad26bc0f4c593f5d79462f4c1b1a · `node --test --test-name-pattern ^(?:SC-1-01 网页验证冒烟 script 启动交出网址并自动完成上传|SC-2-01 script 启动失败给出明确提示不误报账号不支持)$ scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 网页验证冒烟 script 启动交出网址并自动完成上传
ok 2 - SC-2-01 script 启动失败给出明确提示不误报账号不支持
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:12:13.885Z · /Users/adichou/Documents/src/agent-team-board · ad58493a865876981663565651d7eb2b7779a413 · `node --test --test-name-pattern ^(?:SC-1-01 网页验证冒烟 script 启动交出网址并自动完成上传|SC-2-01 script 启动失败给出明确提示不误报账号不支持)$ scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 网页验证冒烟 script 启动交出网址并自动完成上传
ok 2 - SC-2-01 script 启动失败给出明确提示不误报账号不支持
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-010/1797379829773-11963482`。
