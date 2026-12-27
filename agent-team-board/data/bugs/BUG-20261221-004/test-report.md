# 测试报告 — BUG-20261221-004 发布到 npm 的「网页验证」不会自动打开浏览器：授权链接只打印不弹出，要等终端回车

- 时间：2026-12-20T19:04:28.531Z
- 执行者：sess_subagent_agent_06b5723d-3284-4667-aea7-eae1f2c7821e
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-004
- 上报时工作区 HEAD：78943f556a49216beb4437a75b10cac5ccdb896e

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:18:34.372Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-004 · ca8bda01c266f7a03954a695a96b00c61dbd4877 · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:20:14.594Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-004 · ca8bda01c266f7a03954a695a96b00c61dbd4877 · `node --test --test-name-pattern ^(?:SC-1 网页验证交出链接后看板主动打开浏览器恰一次且轮询不重复|SC-2 打开浏览器失败不阻断发布且otp状态带打开失败标记)$ scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 网页验证交出链接后看板主动打开浏览器恰一次且轮询不重复
ok 2 - SC-2 打开浏览器失败不阻断发布且otp状态带打开失败标记
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:20:19.844Z · /Users/adichou/Documents/src/agent-team-board · ffb545eaece1df44f51e6c72a5fb84da6273d59c · `node --test --test-name-pattern ^(?:SC-1 网页验证交出链接后看板主动打开浏览器恰一次且轮询不重复|SC-2 打开浏览器失败不阻断发布且otp状态带打开失败标记)$ scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 网页验证交出链接后看板主动打开浏览器恰一次且轮询不重复
ok 2 - SC-2 打开浏览器失败不阻断发布且otp状态带打开失败标记
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-004/1797794314242-438a4566`。
