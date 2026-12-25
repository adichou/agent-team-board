# 测试报告 — BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope，全量测试 29 例守卫拦截用例红灯

- 时间：2026-12-25T05:53:53.346Z
- 执行者：worker-wk-8823
- 测试框架：node（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-005
- 上报时工作区 HEAD：48903e6ad1a922ab295461bbbd1da09d8e61224b

根因：REQ-20261221-004（merged，经 atb list 核验）引入提交 4a31c4a9b 给 commit-store.mjs 新增 ./project-dirs-store.mjs 导入（再导入 config-scope.mjs 叶子），mock-agent 钩子夹具 MODULE_COPIES 未随闭包同步，守卫副本启动即失败、宿主按钩子运行失败放行，bin/agent 29 例拦截类用例假红。修复：MODULE_COPIES 补 project-dirs-store 与 config-scope 两项并按惯例补复发注释，夹具其余装配未动，未新增、未改任何用例。验证：修复前基线 lint 退出码 0、本单关联用例 2 fail；修复后 lint 退出码 0，关联用例 guard-fixture-dep-chain-bug-20261225-005.test.mjs 2 pass / 0 fail（SC-01/SC-02 转绿），EXPECT-03 九个受影响文件合计 52 例全过 0 fail（含恢复的 29 例）。全量未重跑（v2 口径），红灯散点归属 006-009。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T06:11:10.768Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-005 · 2459dd173675a63cf97f0e19119ea1635ee38d11 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T06:12:57.773Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-005 · 2459dd173675a63cf97f0e19119ea1635ee38d11 · `node --test --test-name-pattern ^(?:拷贝清单补齐 commit-store 新依赖链且夹具世界拦截状态直写|夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误)$ scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 拷贝清单补齐 commit-store 新依赖链且夹具世界拦截状态直写
ok 2 - 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T06:12:58.491Z · /Users/adichou/Documents/src/agent-team-board · 82cdf0ef2c038804f242e2afee8da6a4919a3636 · `node --test --test-name-pattern ^(?:拷贝清单补齐 commit-store 新依赖链且夹具世界拦截状态直写|夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误)$ scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 拷贝清单补齐 commit-store 新依赖链且夹具世界拦截状态直写
ok 2 - 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-005/1798179070615-c8af8c64`。
