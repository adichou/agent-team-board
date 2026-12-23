# 测试报告 — REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试

- 时间：2026-12-22T15:15:13.498Z
- 执行者：dev-atb-18
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-003
- 上报时工作区 HEAD：d77ffa096ee979a7ae72de5b1cd538b511da0b90

复工复核（run-20261222-1363）：实现沿用上一轮停放现场未重做；npm run lint 0 错 0 警；本单关联用例 10/10、夹具 swift-mode-routing 4/4、同族回归 24/24+8/8、界面用例单跑循环 5×3 与并行 7/7+5/5 全部通过；分析轮定稿的夹具修订随本轮收口。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T01:31:04.505Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-003 · c9ee60017e283c0386c415b1498924b7affdc606 · `npm run lint` · 通过（退出码 0）
- 2026-12-23T01:33:11.286Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-003 · c9ee60017e283c0386c415b1498924b7affdc606 · `node --test --test-name-pattern ^(?:SC-01 分析核验对 atb-swift-lint 依赖项目走插件范围入口|SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口|SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口|SC-07 汇总不能冒充登记用例的执行证据|SC-08 合回失败结论分类编译失败|SC-09 合回失败结论分类断言失败|SC-10 插件拒绝范围契约分类能力缺失且不回退)$ scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析核验对 atb-swift-lint 依赖项目走插件范围入口
ok 2 - SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口
ok 3 - SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口
ok 4 - SC-07 汇总不能冒充登记用例的执行证据
ok 5 - SC-08 合回失败结论分类编译失败
ok 6 - SC-09 合回失败结论分类断言失败
ok 7 - SC-10 插件拒绝范围契约分类能力缺失且不回退
````

- 2026-12-23T01:33:12.073Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-003 · c9ee60017e283c0386c415b1498924b7affdc606 · `node --test --test-name-pattern ^(?:SC-03 手动测试卡单跑走插件范围入口)$ scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 手动测试卡单跑走插件范围入口
````

- 2026-12-23T01:33:13.149Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-003 · c9ee60017e283c0386c415b1498924b7affdc606 · `node --test --test-name-pattern ^(?:SC-04 确认重新核验对 atb-swift-lint 依赖项目走插件范围入口|SC-05 重新核验零匹配不得按通过写回)$ scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 确认重新核验对 atb-swift-lint 依赖项目走插件范围入口
ok 2 - SC-05 重新核验零匹配不得按通过写回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T01:33:16.323Z · /Users/adichou/Documents/src/agent-team-board · e0ff5fd1d42febb8c7ca93353ced54d1bb3c17ec · `node --test --test-name-pattern ^(?:SC-01 分析核验对 atb-swift-lint 依赖项目走插件范围入口|SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口|SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口|SC-07 汇总不能冒充登记用例的执行证据|SC-08 合回失败结论分类编译失败|SC-09 合回失败结论分类断言失败|SC-10 插件拒绝范围契约分类能力缺失且不回退)$ scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析核验对 atb-swift-lint 依赖项目走插件范围入口
ok 2 - SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口
ok 3 - SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口
ok 4 - SC-07 汇总不能冒充登记用例的执行证据
ok 5 - SC-08 合回失败结论分类编译失败
ok 6 - SC-09 合回失败结论分类断言失败
ok 7 - SC-10 插件拒绝范围契约分类能力缺失且不回退
````

- 2026-12-23T01:33:24.994Z · /Users/adichou/Documents/src/agent-team-board · e0ff5fd1d42febb8c7ca93353ced54d1bb3c17ec · `node --test --test-name-pattern ^(?:SC-03 手动测试卡单跑走插件范围入口)$ scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 手动测试卡单跑走插件范围入口
````

- 2026-12-23T01:33:29.762Z · /Users/adichou/Documents/src/agent-team-board · e0ff5fd1d42febb8c7ca93353ced54d1bb3c17ec · `node --test --test-name-pattern ^(?:SC-04 确认重新核验对 atb-swift-lint 依赖项目走插件范围入口|SC-05 重新核验零匹配不得按通过写回)$ scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 确认重新核验对 atb-swift-lint 依赖项目走插件范围入口
ok 2 - SC-05 重新核验零匹配不得按通过写回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261222-003/1797988548372-9d3359df`。
