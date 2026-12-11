# 测试报告 — REQ-20261210-005 看板发布到 npm 时支持输入一次性验证码（两步验证），不再因无法输入验证码而必然失败

- 时间：2026-12-11T01:51:17.014Z
- 执行者：dev-loop
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-005
- 上报时工作区 HEAD：5931a4a70c362ba31675b893d35432576fc7eca4

SC-1 面板触发收窄为双结构化标志（f_isEotp：code EOTP 行 + 规范句同时出现），两处调用点切换，f_ANSI_RE 上移；本单 12 例、bug-004/005 共存 12 例、相邻回归 79 例全绿，lint 0/0。新增能力单，无引入来源。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T01:51:19.700Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-005 · 5931a4a70c362ba31675b893d35432576fc7eca4 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T01:52:56.473Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-005 · 5931a4a70c362ba31675b893d35432576fc7eca4 · `node --test --test-name-pattern ^(?:SC-1-01 EOTP 后呈现两步验证面板并保持已发布|SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅|SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr|SC-1-04 其他错误码含 one-time password 文案不弹面板|SC-2-01 验证码重试只重跑 npm 步并成功落盘|SC-3-01 网页验证呈现网址并自动完成上传|SC-4-01 验证网址不落盘且运行结束不再返回|SC-5-01 空验证码提交不发 npm 并提示|SC-5-02 错误验证码如实反馈不落盘且可再试|SC-6-01 网页验证无网址退出后提示改用验证码|SC-7-01 等待期间取消终止 npm 并取消运行|SC-8-01 等待超时结束并提示可重试)$ scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 EOTP 后呈现两步验证面板并保持已发布
ok 2 - SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅
ok 3 - SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr
ok 4 - SC-1-04 其他错误码含 one-time password 文案不弹面板
ok 5 - SC-2-01 验证码重试只重跑 npm 步并成功落盘
ok 6 - SC-5-01 空验证码提交不发 npm 并提示
ok 7 - SC-3-01 网页验证呈现网址并自动完成上传
ok 8 - SC-4-01 验证网址不落盘且运行结束不再返回
ok 9 - SC-6-01 网页验证无网址退出后提示改用验证码
ok 10 - SC-7-01 等待期间取消终止 npm 并取消运行
ok 11 - SC-8-01 等待超时结束并提示可重试
ok 12 - SC-5-02 错误验证码如实反馈不落盘且可再试
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T01:53:04.897Z · /Users/adichou/Documents/src/agent-team-board · 42446996559662a4aac8573f6cf9ce669fd1e2ca · `node --test --test-name-pattern ^(?:SC-1-01 EOTP 后呈现两步验证面板并保持已发布|SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅|SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr|SC-1-04 其他错误码含 one-time password 文案不弹面板|SC-2-01 验证码重试只重跑 npm 步并成功落盘|SC-3-01 网页验证呈现网址并自动完成上传|SC-4-01 验证网址不落盘且运行结束不再返回|SC-5-01 空验证码提交不发 npm 并提示|SC-5-02 错误验证码如实反馈不落盘且可再试|SC-6-01 网页验证无网址退出后提示改用验证码|SC-7-01 等待期间取消终止 npm 并取消运行|SC-8-01 等待超时结束并提示可重试)$ scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 EOTP 后呈现两步验证面板并保持已发布
ok 2 - SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅
ok 3 - SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr
ok 4 - SC-1-04 其他错误码含 one-time password 文案不弹面板
ok 5 - SC-2-01 验证码重试只重跑 npm 步并成功落盘
ok 6 - SC-5-01 空验证码提交不发 npm 并提示
ok 7 - SC-3-01 网页验证呈现网址并自动完成上传
ok 8 - SC-4-01 验证网址不落盘且运行结束不再返回
ok 9 - SC-6-01 网页验证无网址退出后提示改用验证码
ok 10 - SC-7-01 等待期间取消终止 npm 并取消运行
ok 11 - SC-8-01 等待超时结束并提示可重试
ok 12 - SC-5-02 错误验证码如实反馈不落盘且可再试
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-005/1796953879576-d6848a5e`。
