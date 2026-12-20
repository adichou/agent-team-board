# 测试报告 — BUG-20261215-019 swift 项目条目代码检视按钮报错

- 时间：2026-12-16T11:55:58.225Z
- 执行者：dev-20
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-019
- 上报时工作区 HEAD：d338a1341e6c6021be698c4cb57b712cc99c1a24

Swift 项目条目点「代码检视」不再报错：i_runCoverage 入口按 Package.swift 判定 SwiftPM 项目（与检视分类同口径），跳过 Node 覆盖率运行（不解析引用、不发起命令），落盘「暂不支持」说明报告 coverage-report.md 并返回 skipped 状态；接口返回 200 + skipped + 含「Swift」「暂不支持」语义原因，前端零改动（仅 failed 才弹错），Node 项目路径零改动。引入来源：REQ-20261107-001（覆盖率生成建立时只认 code-ref-js 引用，属当时合理边界），经 REQ-20261215-002 接入 Swift 技术栈时未覆盖覆盖率块放大暴露。验证：npm run lint 0 错 0 警；本单 2 例全绿；单跑 5 轮稳定，与 018/020 及 Node 覆盖率护栏 4 路并行 14/14 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:43:31.350Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-019 · c35c7857704115e9a2ab5b47099231fa2c78d08b · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:46:19.848Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-019 · c35c7857704115e9a2ab5b47099231fa2c78d08b · `node --test --test-name-pattern ^(?:SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明|SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行)$ scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明
ok 2 - SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:46:22.242Z · /Users/adichou/Documents/src/agent-team-board · 9a7986bdea797be9fe89755b949c9739083d7ea9 · `node --test --test-name-pattern ^(?:SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明|SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行)$ scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明
ok 2 - SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-019/1797425011201-5961e32a`。
