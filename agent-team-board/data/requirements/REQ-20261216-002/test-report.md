# 测试报告 — REQ-20261216-002 新增技术栈支持指导文档：如何接入一门新语言（TS / Java / Swift）

- 时间：2026-12-16T10:50:15.022Z
- 执行者：dev-2
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-002
- 上报时工作区 HEAD：7ed4f1968a2fe4a79fd8e92810dca3dc5ac94976

新增 skills/references/stack-support.md 技术栈接入指南（三层接入模型、第③层接入清单、覆盖率现状与接入五步、TS/Java/Swift 差距、Swift 七场景清单、接入三教训、流程约束、发布流程按 JS/TS/Swift/Java 差异并链接 stack-remediation.md），AGENTS.md 技术栈对照表加入口链接；不改源码行为，全部事实已逐项与 dev 源码核对。新增 12 条交付守护用例（bin 分区经模拟 npm 分发包读交付原文断言，含源码路径/函数名一致性检查），单文件实跑 12/12 通过（两轮稳定）；npm run lint 通过。无开源库引入，无引入来源问题（需求单）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:22:37.282Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-002 · 97aa5111d9a37a69eef6f632dca3f2fcf0df18f7 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:24:11.594Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-002 · 97aa5111d9a37a69eef6f632dca3f2fcf0df18f7 · `node --test --test-name-pattern ^(?:SC-01 技术栈接入指南随分发包交付|SC-02 指南讲清三层接入模型|SC-03 指南给出第③层接入清单|SC-04 指南单独讲覆盖率运行|SC-05 指南给出 TS、Java、Swift 现状差距|SC-06 指南以 TS 说明测试目录与运行器的区别|SC-07 指南提供 Swift 测试场景清单|SC-08 指南沉淀 Swift 接入教训|SC-09 指南写明流程约束|SC-10 AGENTS\.md 对照表有指南入口链接|SC-11 指南讲发布流程按技术栈的差异|SC-12 指南引用的源码路径与函数名真实存在)$ scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 技术栈接入指南随分发包交付
ok 2 - SC-02 指南讲清三层接入模型
ok 3 - SC-03 指南给出第③层接入清单
ok 4 - SC-04 指南单独讲覆盖率运行
ok 5 - SC-05 指南给出 TS、Java、Swift 现状差距
ok 6 - SC-06 指南以 TS 说明测试目录与运行器的区别
ok 7 - SC-07 指南提供 Swift 测试场景清单
ok 8 - SC-08 指南沉淀 Swift 接入教训
ok 9 - SC-09 指南写明流程约束
ok 10 - SC-10 AGENTS.md 对照表有指南入口链接
ok 11 - SC-11 指南讲发布流程按技术栈的差异
ok 12 - SC-12 指南引用的源码路径与函数名真实存在
````


## 合回后复验

- 2026-12-16T15:43:15.079Z · /Users/adichou/Documents/src/agent-team-board · 975962515744f503ed7934200a728af3afdf08d8 · `npm install` · 通过（退出码 0）

- 2026-12-16T15:43:15.731Z · /Users/adichou/Documents/src/agent-team-board · 975962515744f503ed7934200a728af3afdf08d8 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T15:44:56.905Z · /Users/adichou/Documents/src/agent-team-board · 975962515744f503ed7934200a728af3afdf08d8 · `node --test --test-name-pattern ^(?:SC-01 技术栈接入指南随分发包交付|SC-02 指南讲清三层接入模型|SC-03 指南给出第③层接入清单|SC-04 指南单独讲覆盖率运行|SC-05 指南给出 TS、Java、Swift 现状差距|SC-06 指南以 TS 说明测试目录与运行器的区别|SC-07 指南提供 Swift 测试场景清单|SC-08 指南沉淀 Swift 接入教训|SC-09 指南写明流程约束|SC-10 AGENTS\.md 对照表有指南入口链接|SC-11 指南讲发布流程按技术栈的差异|SC-12 指南引用的源码路径与函数名真实存在)$ scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 技术栈接入指南随分发包交付
ok 2 - SC-02 指南讲清三层接入模型
ok 3 - SC-03 指南给出第③层接入清单
ok 4 - SC-04 指南单独讲覆盖率运行
ok 5 - SC-05 指南给出 TS、Java、Swift 现状差距
ok 6 - SC-06 指南以 TS 说明测试目录与运行器的区别
ok 7 - SC-07 指南提供 Swift 测试场景清单
ok 8 - SC-08 指南沉淀 Swift 接入教训
ok 9 - SC-09 指南写明流程约束
ok 10 - SC-10 AGENTS.md 对照表有指南入口链接
ok 11 - SC-11 指南讲发布流程按技术栈的差异
ok 12 - SC-12 指南引用的源码路径与函数名真实存在
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-002/1797423757148-3974fbfd`。
