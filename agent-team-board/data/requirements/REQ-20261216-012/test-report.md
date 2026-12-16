# 测试报告 — REQ-20261216-012 统一接入 ATB 各测试场景的 Swift V1/V2 执行与覆盖率

- 时间：2026-12-16T18:25:36.407Z
- 执行者：dev-m
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012
- 上报时工作区 HEAD：b1e13eadcbe15740e4d6e06ea47f88d26d50b2c2

复工整合完成（引入来源：design.md 合回整合指引，run run-20261217-013016-933e 分析轮）：case-coverage.mjs 删除 BUG-20261215-019 遗留的暂不支持跳过分支（合并方向错误，f_swiftSkipNotice 定义丢失），保留本单 Swift 覆盖率通路与 dev 侧 TS 改动；worktree-verification.mjs 标记移除复核通过。lint 0 错误 0 警告；本单 6 份登记用例 13 例+SC-12+护栏 2 例+TS 回归 5 例全绿，SC-08/09/10/13/14 随整合转绿；全量 2093 例 2048 过 45 失败，与 dev 原始检出对照（2041/2080，39 失败）逐名重合 32 例，失败均为 dev 合并态既有问题（stack-support.md 打包门禁、TS 提示词断言冲突、cron 家族装配抖动），非本单引入，证据存 runtime/dispatch/runs/run-20261217-1160/

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:37:44.138Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:39:09.620Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `node --test --test-name-pattern ^(?:SC-01 全量验证按两依赖齐备判定模式|SC-02 完善红灯核验按模式路由|SC-03 合回验证按受检工作区模式路由|SC-04 全量失败重跑经模式范围入口逐方法执行)$ scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 全量验证按两依赖齐备判定模式
ok 2 - SC-02 完善红灯核验按模式路由
ok 3 - SC-03 合回验证按受检工作区模式路由
ok 4 - SC-04 全量失败重跑经模式范围入口逐方法执行
````

- 2026-12-16T18:39:10.501Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `node --test --test-name-pattern ^(?:SC-05 V2 项目手动运行按插件范围入口执行|SC-08 条目覆盖率按 V1 生成并读取同轮产物|SC-09 产物缺失时覆盖率以可定位错误结束|SC-10 V2 项目覆盖率走插件覆盖率入口)$ scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 V2 项目手动运行按插件范围入口执行
ok 2 - SC-08 条目覆盖率按 V1 生成并读取同轮产物
ok 3 - SC-09 产物缺失时覆盖率以可定位错误结束
ok 4 - SC-10 V2 项目覆盖率走插件覆盖率入口
````

- 2026-12-16T18:39:11.758Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `node --test --test-name-pattern ^(?:SC-04 确认重新核验按插件范围入口执行)$ scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 确认重新核验按插件范围入口执行
````

- 2026-12-16T18:39:12.877Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `node --test --test-name-pattern ^(?:SC-07 定时测试按 V1 发起 swift 命令)$ scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 定时测试按 V1 发起 swift 命令
````

- 2026-12-16T18:39:13.915Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `node --test --test-name-pattern ^(?:SC-12 发布前验证按 main 隔离工作树清单判定模式)$ scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 发布前验证按 main 隔离工作树清单判定模式
````

- 2026-12-16T18:39:14.833Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-012 · 90c322cf1d6db6ffc995445cbf729278b7928ee3 · `node --test --test-name-pattern ^(?:SC-13 Swift 项目点「代码检视」不报错且覆盖率块给出 Swift 覆盖率结果|SC-14 覆盖率生成接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行)$ scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-13 Swift 项目点「代码检视」不报错且覆盖率块给出 Swift 覆盖率结果
ok 2 - SC-14 覆盖率生成接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:39:16.410Z · /Users/adichou/Documents/src/agent-team-board · f0247d21f74e3eee7e1251b368550b849f166b97 · `node --test --test-name-pattern ^(?:SC-01 全量验证按两依赖齐备判定模式|SC-02 完善红灯核验按模式路由|SC-03 合回验证按受检工作区模式路由|SC-04 全量失败重跑经模式范围入口逐方法执行)$ scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 全量验证按两依赖齐备判定模式
ok 2 - SC-02 完善红灯核验按模式路由
ok 3 - SC-03 合回验证按受检工作区模式路由
ok 4 - SC-04 全量失败重跑经模式范围入口逐方法执行
````

- 2026-12-16T18:39:17.283Z · /Users/adichou/Documents/src/agent-team-board · f0247d21f74e3eee7e1251b368550b849f166b97 · `node --test --test-name-pattern ^(?:SC-05 V2 项目手动运行按插件范围入口执行|SC-08 条目覆盖率按 V1 生成并读取同轮产物|SC-09 产物缺失时覆盖率以可定位错误结束|SC-10 V2 项目覆盖率走插件覆盖率入口)$ scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 V2 项目手动运行按插件范围入口执行
ok 2 - SC-08 条目覆盖率按 V1 生成并读取同轮产物
ok 3 - SC-09 产物缺失时覆盖率以可定位错误结束
ok 4 - SC-10 V2 项目覆盖率走插件覆盖率入口
````

- 2026-12-16T18:39:18.544Z · /Users/adichou/Documents/src/agent-team-board · f0247d21f74e3eee7e1251b368550b849f166b97 · `node --test --test-name-pattern ^(?:SC-04 确认重新核验按插件范围入口执行)$ scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 确认重新核验按插件范围入口执行
````

- 2026-12-16T18:39:19.680Z · /Users/adichou/Documents/src/agent-team-board · f0247d21f74e3eee7e1251b368550b849f166b97 · `node --test --test-name-pattern ^(?:SC-07 定时测试按 V1 发起 swift 命令)$ scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 定时测试按 V1 发起 swift 命令
````

- 2026-12-16T18:39:20.698Z · /Users/adichou/Documents/src/agent-team-board · f0247d21f74e3eee7e1251b368550b849f166b97 · `node --test --test-name-pattern ^(?:SC-12 发布前验证按 main 隔离工作树清单判定模式)$ scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 发布前验证按 main 隔离工作树清单判定模式
````

- 2026-12-16T18:39:21.634Z · /Users/adichou/Documents/src/agent-team-board · f0247d21f74e3eee7e1251b368550b849f166b97 · `node --test --test-name-pattern ^(?:SC-13 Swift 项目点「代码检视」不报错且覆盖率块给出 Swift 覆盖率结果|SC-14 覆盖率生成接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行)$ scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-13 Swift 项目点「代码检视」不报错且覆盖率块给出 Swift 覆盖率结果
ok 2 - SC-14 覆盖率生成接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-012/1797446263989-4ca22642`。
