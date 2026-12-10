# 测试报告 — BUG-20261207-004 发布页流程数据加载缓慢：合并影响分析对全部提交逐个起 git log，页面长时间停在加载中

- 时间：2026-12-07T15:41:07.188Z
- 执行者：sess_f9c8cb96-3d47-4b54-838c-c28b5118f2fd
- 测试框架：litenvi-node UI 黑盒（lite 内存卷/git/http + Playwright）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-004
- 上报时工作区 HEAD：74fe289842384427ae8f96c900b0e13ee5e6da3a

发布页装配不再逐提交分析：publish-plan 拆出 i_analyzePublishIsolation，新增 GET /api/build/merge-analysis 只在进入「挑选合并」步按需拉取（计划就绪后补触发，防首跳竞态；计划失败面板显错误而非永久加载）；①⑤忙碌归因 pf.busyOp 各自显示进行中文案（新增 i18n「① 启动中…」）。本单 6 用例全绿，build 目录回归 300/300 全绿，lint 通过。EXPECT-06（/api/confirms 轮询停顿）已归因 i_legacyConfirmViews 逐轮询无缓存 git 校验，修复移交专项 BUG-20261207-005，本单如实记未覆盖。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T15:41:11.417Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-004 · 74fe289842384427ae8f96c900b0e13ee5e6da3a · `npm run lint` · 通过（退出码 0）
- 2026-12-07T15:43:30.981Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-004 · 74fe289842384427ae8f96c900b0e13ee5e6da3a · `node --test --test-name-pattern ^(?:BUG-20261207-004 SC-01 进入文档页签装配不逐提交分析|BUG-20261207-004 SC-02 流程数据装配接口零逐提交分析|BUG-20261207-004 SC-03 总结启动期间五步提交按钮不误显提交中|BUG-20261207-004 SC-04 总结按钮启动期间显示自己的进行中状态|BUG-20261207-004 SC-05 刷新按钮重新装配不逐提交分析|BUG-20261207-004 SC-06 并发装配请求不各排逐提交分析)$ scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261207-004 SC-01 进入文档页签装配不逐提交分析
ok 2 - BUG-20261207-004 SC-02 流程数据装配接口零逐提交分析
ok 3 - BUG-20261207-004 SC-03 总结启动期间五步提交按钮不误显提交中
ok 4 - BUG-20261207-004 SC-04 总结按钮启动期间显示自己的进行中状态
ok 5 - BUG-20261207-004 SC-05 刷新按钮重新装配不逐提交分析
ok 6 - BUG-20261207-004 SC-06 并发装配请求不各排逐提交分析
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T15:43:34.699Z · /Users/adichou/Documents/src/agent-team-board · d321c8a7ba18f0d8660a2f2ffe3473fa76072317 · `node --test --test-name-pattern ^(?:BUG-20261207-004 SC-01 进入文档页签装配不逐提交分析|BUG-20261207-004 SC-02 流程数据装配接口零逐提交分析|BUG-20261207-004 SC-03 总结启动期间五步提交按钮不误显提交中|BUG-20261207-004 SC-04 总结按钮启动期间显示自己的进行中状态|BUG-20261207-004 SC-05 刷新按钮重新装配不逐提交分析|BUG-20261207-004 SC-06 并发装配请求不各排逐提交分析)$ scripts/tests/ui/build/build-docs-flow-busy-bug-20261207-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261207-004 SC-01 进入文档页签装配不逐提交分析
ok 2 - BUG-20261207-004 SC-02 流程数据装配接口零逐提交分析
ok 3 - BUG-20261207-004 SC-03 总结启动期间五步提交按钮不误显提交中
ok 4 - BUG-20261207-004 SC-04 总结按钮启动期间显示自己的进行中状态
ok 5 - BUG-20261207-004 SC-05 刷新按钮重新装配不逐提交分析
ok 6 - BUG-20261207-004 SC-06 并发装配请求不各排逐提交分析
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-004/1796658071318-428e3448`。
