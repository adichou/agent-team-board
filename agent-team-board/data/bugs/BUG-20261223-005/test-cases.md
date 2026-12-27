# BUG-20261223-005 测试用例

## 用例统计

本单新增 3 条回归用例。EXPECT-01 对应 SC-01，EXPECT-02 对应 SC-02 和 SC-03。现有 REQ-20261222-003 SC-04、SC-05 覆盖按已接入模式选择插件和重新核验的零匹配拦截，清单中的目标名与目录名相同，输入及期望仍适用。SC-02 的短输出合回以及 SC-07 的无执行证据拦截同样保留原断言。BUG-20261222-012 的 SC-02 继续检验异步合回时展示名按登记路径解析。本单在这些测试文件内追加独立用例，共享现有装配入口，不替换既有用例。

通过 lite-board 与确认种子装配真实看板，通过模拟 Agent 执行真实 CLI。复用已锁定的 litenvi-node 1.3.0，只在外部 Swift 命令边界装配命令输出和退出码。登记方法用具名回调。

### 实际执行

```sh
node --test --test-name-pattern='SC-01 看板核验使用清单|SC-02 CLI 合回识别长输出|SC-03 后台重试合回识别长输出' scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs
./node_modules/.bin/eslint --max-warnings 0 scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs
```

分析阶段（修复前）三例均触发业务断言红灯：SC-01 实际过滤 `Plugin`，SC-02 和 SC-03 均将长输出误判为零匹配；定向 lint 为 0 错误、0 警告。

开发修复后（2026-12-24，本条目工作区，同步 dev 后复跑）：

- 三条登记用例按上列命令重跑：3 通过、0 失败。
- 五条受影响既有用例（REQ-20261222-003 SC-04、SC-05、SC-02 合回验证走插件范围入口、SC-07 汇总不冒充执行证据，BUG-20261222-012 SC-02 异步展示名）定向重跑：5 通过、0 失败。
- 界面用例稳定性复核：SC-01 所在 lintest-confirm-reverify 文件整文件单跑循环 5 轮全部通过（每轮 3 通过 0 失败）；与相邻同族文件 swift-confirm-reverify-req-20261216-012.test.mjs 并行跑一次，5 通过 0 失败。
- 定向 lint 本单改动文件（confirm-store.mjs、worktree-verification.mjs 与三个测试文件）：0 错误、0 警告。

未验证项（本单范围外）：全仓 `npm run lint` 仍有 22 处存量违规（本地调试链接的 atb-eslint-plugin 新规则 atb/no-missing-test-comment、atb/no-unasserted-page-click-in-test 命中既有测试文件），按第 1 轮人工决策由独立整改单先行清零，不在本单改动范围；合回前验证的 lint 步骤将因此被拦。

## 场景登记

- SCEN-01 通过看板核验提交，文件位于与清单目标不同名的子目录（对应：EXPECT-01 SC-01）
- SCEN-02 CLI 合回，登记方法通过行出现在插件长输出末尾（对应：EXPECT-02 SC-02）
- SCEN-03 看板后台确认并继续，登记方法通过行出现在 Swift 长输出末尾（对应：EXPECT-02 SC-03）

## 具体用例

### EXPECT-01 重新核验按清单选择 SwiftPM 测试目标并刷新最近核验。

##### SC-01 看板核验使用清单声明的测试目标

在含本单编号的提交中加入 `Tests/Plugin/ATBLintestFilterTests.swift`，清单声明 `ATBSwiftLintTests` 的路径为 `Tests`。点击真实按钮，等待任务完成。核对命令账本的过滤目标、项目根工作目录及任务记录中的通过结论。

```code-ref-js
{"path":"scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs","method":"testConfirmReverifyUsesManifestTargetForCustomPath"}
```

### EXPECT-02 合回前验证和合回后复验使用完整输出确认登记用例。

##### SC-02 CLI 合回识别长输出末尾的登记方法

从 CLI 上报再合回。Swift 命令输出先打印索引和检查日志，超过 12,000 字符后才打印登记方法通过行。核对合回成功、两个阶段均按登记方法过滤。

```code-ref-js
{"path":"scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs","method":"testMergebackRecognizesLateSwiftEvidence"}
```

##### SC-03 后台重试合回识别长输出末尾的登记方法

首轮 lint 失败进入待人工确认，恢复 lint 后走确认继续接口重试合回。登记方法通过行位于短摘要之外。等待任务结算，核对任务通过、dev 前进以及两个阶段的登记方法过滤命令。

```code-ref-js
{"path":"scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs","method":"testAsyncMergebackRecognizesLateSwiftEvidence"}
```
