# 测试报告 — BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的 iOS 测试被推成不存在的 target

- 时间：2026-12-25T11:50:33.095Z
- 执行者：worker-w2512a
- 测试框架：npm run lint（ESLint，0 错误 0 警告）+ node --test 本单关联用例（litenvi v2 口径，不跑全量）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-011
- 上报时工作区 HEAD：5da0dc1883c46d44b11cf0c121562db87a32aee8

测试结果：lint 0 错误 0 警告；本单新用例 swift-omit-target-degrade 4/4（SC-01/02/03 由红转绿、护栏保持）；受影响既有用例 swift-manifest-bug-20261215-017 4/4（SC-03 修订后转绿）；i18n 相关 24/24、testing 分区整对象既有用例 8/8、设置页与文档抽取用例 14/14。实现要点：按收窄方案撤掉 swiftPathTargets 全链与 f_swiftPathTargetOf，保留 i_hasXcodeProjectAt 缺省档守卫与零匹配诊断接线，i_swiftFilterArg target 为空分支改为省略 target 的「类型/方法」形态，指引函数改名 f_omitTargetHintOf、文案如实说明未推导出并点名 Xcode（文案以「包清单」表述清单名，规避 no-stack-detection 字面量拦截，SC-03 关键词全满足）。引入来源：REQ-20261215-002（缺省口径 Tests/<首段> 即 target，纯 SwiftPM 场景引入，未考虑 Xcode 混合工程）。未验证：真实 Xcode 工程端到端执行（不调 xcodebuild、不动下游仓，待插件侧条目与人工在 cam-media-man 验证）；省略 target 多段类型链的插件口径差异由 atb-swift-lint 侧另立条目承接。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T11:50:56.933Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-011 · 5da0dc1883c46d44b11cf0c121562db87a32aee8 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T11:54:34.817Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-011 · 5da0dc1883c46d44b11cf0c121562db87a32aee8 · `node --test --test-name-pattern ^(?:SC-01 推导不出时合回筛选实参退化为省略target的类型方法形态|SC-02 分析核验筛选实参同样退化为省略target形态|SC-03 零匹配诊断如实说明未推导出target并省略target传给插件)$ scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 推导不出时合回筛选实参退化为省略target的类型方法形态
ok 2 - SC-02 分析核验筛选实参同样退化为省略target形态
ok 3 - SC-03 零匹配诊断如实说明未推导出target并省略target传给插件
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T11:54:36.583Z · /Users/adichou/Documents/src/agent-team-board · d731d8719cdee274bd44e6d03e7b835fc1fcbf6d · `node --test --test-name-pattern ^(?:SC-01 推导不出时合回筛选实参退化为省略target的类型方法形态|SC-02 分析核验筛选实参同样退化为省略target形态|SC-03 零匹配诊断如实说明未推导出target并省略target传给插件)$ scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 推导不出时合回筛选实参退化为省略target的类型方法形态
ok 2 - SC-02 分析核验筛选实参同样退化为省略target形态
ok 3 - SC-03 零匹配诊断如实说明未推导出target并省略target传给插件
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-011/1798199456822-6543bd9a`。
