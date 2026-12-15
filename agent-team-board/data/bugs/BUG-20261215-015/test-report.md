# 测试报告 — BUG-20261215-015 Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配

- 时间：2026-12-15T09:19:02.077Z
- 执行者：zcode-worker-20261215-glm
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-015
- 上报时工作区 HEAD：0135b8f8f7d9ee843c62da81a100b8daa9378c3c

修复 Swift 关联用例装配：测试目标名改按 Package.swift 声明测试 target 推导（缺省 Tests/<名>），推导不出时取任务设置 testing.swiftTargets，过滤实参改为逐方法「目标.方法」字面量（无锚点/正则元字符/斜杠）。lint 0 错 0 警；本单 4 例、REQ-20261215-002 既有 9 例及合回旁证 17+51 例全部通过。引入来源：REQ-20261215-002（经 atb list 核验）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-15T09:19:41.325Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-015 · 0135b8f8f7d9ee843c62da81a100b8daa9378c3c · `npm run lint` · 通过（退出码 0）
- 2026-12-15T09:21:20.545Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-015 · 0135b8f8f7d9ee843c62da81a100b8daa9378c3c · `node --test --test-name-pattern ^(?:SC-01 分析核验按 Package\.swift 目标生成字面量过滤|SC-02 swiftTargets 声明作为目标名来源|SC-03 登记方法全部入参且同名方法不混淆|SC-04 合回路径登记方法全部入参且字面量过滤)$ scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析核验按 Package.swift 目标生成字面量过滤
ok 2 - SC-02 swiftTargets 声明作为目标名来源
ok 3 - SC-03 登记方法全部入参且同名方法不混淆
ok 4 - SC-04 合回路径登记方法全部入参且字面量过滤
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-15T09:21:21.318Z · /Users/adichou/Documents/src/agent-team-board · 392e638da00f6978756dcef1ab0fc067575b84e4 · `node --test --test-name-pattern ^(?:SC-01 分析核验按 Package\.swift 目标生成字面量过滤|SC-02 swiftTargets 声明作为目标名来源|SC-03 登记方法全部入参且同名方法不混淆|SC-04 合回路径登记方法全部入参且字面量过滤)$ scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析核验按 Package.swift 目标生成字面量过滤
ok 2 - SC-02 swiftTargets 声明作为目标名来源
ok 3 - SC-03 登记方法全部入参且同名方法不混淆
ok 4 - SC-04 合回路径登记方法全部入参且字面量过滤
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-015/1797326381245-f207203f`。
