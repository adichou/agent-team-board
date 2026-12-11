# 测试报告 — REQ-20261210-009 设置模块的上架目标增加 NPM

- 时间：2026-12-11T11:35:58.391Z
- 执行者：dev-loop-20261211d
- 测试框架：Node.js

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-009
- 上报时工作区 HEAD：4aa2942d9e71741581b98a045205382882d16662

复工轮复核：上一轮实现完整在位，零代码改动。9/9 关联用例全绿（SC-05/08/09 经续分析修订后以运行时动态捕获单号断言格式与落盘一致，通过）；npm run lint 0 错误 0 警告；规格 SC-01～SC-09 与用例文档逐项对应，开发零新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T11:36:02.966Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-009 · 4aa2942d9e71741581b98a045205382882d16662 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T11:37:25.545Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-009 · 4aa2942d9e71741581b98a045205382882d16662 · `node --test --test-name-pattern ^(?:SC-01 已配置npm项目默认选中NPM并锁定其他选项|SC-02 已配置npm项目忽略历史存储映射锁定NPM|SC-03 锁定项目保存NPM目标落盘并刷新回显|SC-04 未配置项目选择NPM出现代创建提示不自动创建|SC-05 确认后代创建需求条目真实落盘|SC-06 坏packagejson按未配置处理不锁定|SC-07 取消代创建不发请求草稿保留可保存npm|SC-08 代创建失败反馈原因可重试|SC-09 创建在途禁用入口不重复创建)$ scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已配置npm项目默认选中NPM并锁定其他选项
ok 2 - SC-02 已配置npm项目忽略历史存储映射锁定NPM
ok 3 - SC-03 锁定项目保存NPM目标落盘并刷新回显
ok 4 - SC-04 未配置项目选择NPM出现代创建提示不自动创建
ok 5 - SC-05 确认后代创建需求条目真实落盘
ok 6 - SC-06 坏packagejson按未配置处理不锁定
ok 7 - SC-07 取消代创建不发请求草稿保留可保存npm
ok 8 - SC-08 代创建失败反馈原因可重试
ok 9 - SC-09 创建在途禁用入口不重复创建
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T11:37:29.722Z · /Users/adichou/Documents/src/agent-team-board · 72f74ea4178df00d0add9e70c8c69e02e996b06d · `node --test --test-name-pattern ^(?:SC-01 已配置npm项目默认选中NPM并锁定其他选项|SC-02 已配置npm项目忽略历史存储映射锁定NPM|SC-03 锁定项目保存NPM目标落盘并刷新回显|SC-04 未配置项目选择NPM出现代创建提示不自动创建|SC-05 确认后代创建需求条目真实落盘|SC-06 坏packagejson按未配置处理不锁定|SC-07 取消代创建不发请求草稿保留可保存npm|SC-08 代创建失败反馈原因可重试|SC-09 创建在途禁用入口不重复创建)$ scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已配置npm项目默认选中NPM并锁定其他选项
ok 2 - SC-02 已配置npm项目忽略历史存储映射锁定NPM
ok 3 - SC-03 锁定项目保存NPM目标落盘并刷新回显
ok 4 - SC-04 未配置项目选择NPM出现代创建提示不自动创建
ok 5 - SC-05 确认后代创建需求条目真实落盘
ok 6 - SC-06 坏packagejson按未配置处理不锁定
ok 7 - SC-07 取消代创建不发请求草稿保留可保存npm
ok 8 - SC-08 代创建失败反馈原因可重试
ok 9 - SC-09 创建在途禁用入口不重复创建
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-009/1796988962883-a3442db8`。
