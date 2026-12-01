# 测试报告 — REQ-20261201-010 点击发布时先跑 main 全量测试并推送 main 和 dev 到远端，成功才置为已发布，然后发布到 npm

- 时间：2026-12-01T12:23:33.212Z
- 执行者：zcode-batch-20261201-166-7
- 测试框架：node:test + playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-010
- 上报时工作区 HEAD：28f619237ec815f3da63a75818e8e048924a84f7

发布改为五步串行：main 全量测试→推送 main→推送 dev→置为已发布→发布到 npm；动作清单逐行状态、失败可从失败步骤续跑、推送结果不明先查远端、npm 失败保留已发布并可只重发 npm；lint 0 错误，本单 11 例与关联 26 例通过；main 测试为简化口径待 REQ-20261201-009 替换；004 测试夹具加远端请人工复核；覆盖率未测量（按 0 占位）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T12:23:35.679Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-010 · 28f619237ec815f3da63a75818e8e048924a84f7 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T12:24:37.188Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-010 · 28f619237ec815f3da63a75818e8e048924a84f7 · `node --test --test-name-pattern ^(?:SC-01 发布按顺序推送 main 和 dev 后才置为已发布|SC-02 远端 main 有新提交时拒绝推送并可重试|SC-04 没有 origin 远端时发布失败并说明|SC-03 推送 dev 失败后重试不重复推送 main|SC-09 置为已发布后才上传 npm|SC-10 npm 上传失败保留已发布且重试只发 npm|SC-11 npm 结果不明先查仓库再重试只发 npm|SC-08 main 全量测试失败后不推送|SC-07 结果不明且远端查不到时失败待核对|SC-05 推送结果不明时先查远端且不重复推送|SC-06 结果不明且远端没有时重新推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布按顺序推送 main 和 dev 后才置为已发布
ok 2 - SC-02 远端 main 有新提交时拒绝推送并可重试
ok 3 - SC-03 推送 dev 失败后重试不重复推送 main
ok 4 - SC-04 没有 origin 远端时发布失败并说明
ok 5 - SC-05 推送结果不明时先查远端且不重复推送
ok 6 - SC-06 结果不明且远端没有时重新推送
ok 7 - SC-07 结果不明且远端查不到时失败待核对
ok 8 - SC-08 main 全量测试失败后不推送
ok 9 - SC-09 置为已发布后才上传 npm
ok 10 - SC-10 npm 上传失败保留已发布且重试只发 npm
ok 11 - SC-11 npm 结果不明先查仓库再重试只发 npm
````

- 2026-12-01T12:24:43.580Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-010 · 28f619237ec815f3da63a75818e8e048924a84f7 · `node --test --test-name-pattern ^(?:SC-BUILD-PUBLISH-01 检查与明确确认分离|SC-BUILD-PUBLISH-06 发布零 git 工作区操作|SC-BUILD-PUBLISH-07 冻结链主分支解析)$ scripts/tests/ui/build/build-publish.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-PUBLISH-01 检查与明确确认分离
ok 2 - SC-BUILD-PUBLISH-06 发布零 git 工作区操作
ok 3 - SC-BUILD-PUBLISH-07 冻结链主分支解析
````

- 2026-12-01T12:24:45.674Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-010 · 28f619237ec815f3da63a75818e8e048924a84f7 · `node --test --test-name-pattern ^(?:SC-NPM-01 二次确认才提交到仓库|SC-NPM-03 仓库拒绝后保留已发布|SC-NPM-04 响应超时后查询已提交版本|SC-NPM-05 查询失败时维持待核对且保留已发布)$ scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-01 二次确认才提交到仓库
ok 2 - SC-NPM-03 仓库拒绝后保留已发布
ok 3 - SC-NPM-04 响应超时后查询已提交版本
ok 4 - SC-NPM-05 查询失败时维持待核对且保留已发布
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T12:24:48.601Z · /Users/adichou/Documents/src/agent-team-board · b9df4cca941642f689e7dbc02af60f5b80f45fc1 · `node --test --test-name-pattern ^(?:SC-01 发布按顺序推送 main 和 dev 后才置为已发布|SC-02 远端 main 有新提交时拒绝推送并可重试|SC-04 没有 origin 远端时发布失败并说明|SC-03 推送 dev 失败后重试不重复推送 main|SC-09 置为已发布后才上传 npm|SC-10 npm 上传失败保留已发布且重试只发 npm|SC-11 npm 结果不明先查仓库再重试只发 npm|SC-08 main 全量测试失败后不推送|SC-07 结果不明且远端查不到时失败待核对|SC-05 推送结果不明时先查远端且不重复推送|SC-06 结果不明且远端没有时重新推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布按顺序推送 main 和 dev 后才置为已发布
ok 2 - SC-02 远端 main 有新提交时拒绝推送并可重试
ok 3 - SC-03 推送 dev 失败后重试不重复推送 main
ok 4 - SC-04 没有 origin 远端时发布失败并说明
ok 5 - SC-05 推送结果不明时先查远端且不重复推送
ok 6 - SC-06 结果不明且远端没有时重新推送
ok 7 - SC-07 结果不明且远端查不到时失败待核对
ok 8 - SC-08 main 全量测试失败后不推送
ok 9 - SC-09 置为已发布后才上传 npm
ok 10 - SC-10 npm 上传失败保留已发布且重试只发 npm
ok 11 - SC-11 npm 结果不明先查仓库再重试只发 npm
````

- 2026-12-01T12:24:54.853Z · /Users/adichou/Documents/src/agent-team-board · b9df4cca941642f689e7dbc02af60f5b80f45fc1 · `node --test --test-name-pattern ^(?:SC-BUILD-PUBLISH-01 检查与明确确认分离|SC-BUILD-PUBLISH-06 发布零 git 工作区操作|SC-BUILD-PUBLISH-07 冻结链主分支解析)$ scripts/tests/ui/build/build-publish.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-PUBLISH-01 检查与明确确认分离
ok 2 - SC-BUILD-PUBLISH-06 发布零 git 工作区操作
ok 3 - SC-BUILD-PUBLISH-07 冻结链主分支解析
````

- 2026-12-01T12:24:56.939Z · /Users/adichou/Documents/src/agent-team-board · b9df4cca941642f689e7dbc02af60f5b80f45fc1 · `node --test --test-name-pattern ^(?:SC-NPM-01 二次确认才提交到仓库|SC-NPM-03 仓库拒绝后保留已发布|SC-NPM-04 响应超时后查询已提交版本|SC-NPM-05 查询失败时维持待核对且保留已发布)$ scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-01 二次确认才提交到仓库
ok 2 - SC-NPM-03 仓库拒绝后保留已发布
ok 3 - SC-NPM-04 响应超时后查询已提交版本
ok 4 - SC-NPM-05 查询失败时维持待核对且保留已发布
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-010/1796127815554-08e17f24`。
