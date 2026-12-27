# 测试报告 — BUG-20261220-005 npm 两步验证「网页验证」点击后没有可见反馈：验证链接出现无提示、超时失败只报 E404

- 时间：2026-12-21T14:37:16.659Z
- 执行者：dev-6
- 测试框架：node --test（litenvi v2，Playwright 黑盒 UI）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-005
- 上报时工作区 HEAD：939e14f048ad9d0d5a1cbf6d7931d29ead71130f

修复 npm 两步验证「网页验证」无可见反馈：点击立即置灰并显示「已发起网页验证，正在获取验证网址…」且提前启动 2 秒等待轮询（EXPECT-01）；修复等待面板守卫只认 failed 导致面板分支不可达的前置缺口，等待面板重构为说明行＋「打开验证页」入口（href=验证网址、新标签）＋时效说明＋网址退路（EXPECT-02）；otp 内存状态附带 startedAt，面板显示「已等待 N 秒」且刷新后按发起时间连续计算（EXPECT-03）；链接已交出未完成验证的失败信息改为「网页验证未完成：验证链接未在有效期内完成验证。可重试网页验证或改用验证码方式（npm 详情：…）」，E404 原文降为详情（EXPECT-04）。i18n 新增 8 静态＋2 动态词条、删 4 条退役词条，中英同步。验证：npm run lint 通过；本单 SC-01～04 红灯 4/4 转绿；护栏（BUG-20261221-004、REQ-20261215-004）4/4 绿；i18n 测试 20/20 绿；稳定性复核单跑 4 次全绿＋同族并行 8/8。未新增用例，未删改已确认用例。引入来源：REQ-20261210-005

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:04:10.059Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-005 · 5e81467bfca43bc44b287e1c88db3ac17b16f3ff · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:06:10.957Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-005 · 5e81467bfca43bc44b287e1c88db3ac17b16f3ff · `node --test --test-name-pattern ^(?:SC-01 点击网页验证后立即出现进行中反馈|SC-02 验证网址出现后面板醒目提示并提供打开验证页入口与说明|SC-03 等待期间显示已等待时长且otp状态带发起时间|SC-04 链接过期退出的失败信息说明真实原因并给出指引)$ scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 点击网页验证后立即出现进行中反馈
ok 2 - SC-02 验证网址出现后面板醒目提示并提供打开验证页入口与说明
ok 3 - SC-03 等待期间显示已等待时长且otp状态带发起时间
ok 4 - SC-04 链接过期退出的失败信息说明真实原因并给出指引
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:06:46.073Z · /Users/adichou/Documents/src/agent-team-board · 242a29a3e0972318b2fccb0a95f90e5e4e7be8bf · `node --test --test-name-pattern ^(?:SC-01 点击网页验证后立即出现进行中反馈|SC-02 验证网址出现后面板醒目提示并提供打开验证页入口与说明|SC-03 等待期间显示已等待时长且otp状态带发起时间|SC-04 链接过期退出的失败信息说明真实原因并给出指引)$ scripts/tests/ui/build/release-webauth-feedback-bug-20261220-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 点击网页验证后立即出现进行中反馈
ok 2 - SC-02 验证网址出现后面板醒目提示并提供打开验证页入口与说明
ok 3 - SC-03 等待期间显示已等待时长且otp状态带发起时间
ok 4 - SC-04 链接过期退出的失败信息说明真实原因并给出指引
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-005/1797869049856-fa1a911d`。
