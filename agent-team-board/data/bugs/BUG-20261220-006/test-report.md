# 测试报告 — BUG-20261220-006 npm 暂存发布时 atb 提前判定成功：publish 步在占位版本生成时即置完成，真实版本约两分钟后才可见

- 时间：2026-12-21T15:39:25.429Z
- 执行者：dev-22
- 测试框架：node:test + eslint（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-006
- 上报时工作区 HEAD：4d35a26e63788b4aed70b1b0fc7ceb63a15085be

复验全绿：lint 0 错 0 警；本单 6 例（SC-01~06，含修订夹具后的 SC-03 与开发新增 SC-06 等待终态）全过；受影响既有用例 6 文件 19 例全过。SC-06 code-ref 已随本轮补登记，用例统计更新为 6。三出口先核对再成功 + 等待轮询 + 占位版本提示 + 前端提示行与 i18n 双语已在场。引入来源：REQ-20261210-005（网页验证通路退出 0 即成功落盘；直接发布出口更早随 REQ-20261127-003 引入）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:22:52.466Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-006 · 0b3171f3e8631e93c97de58203a3dee512d072bc · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:24:37.610Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-006 · 0b3171f3e8631e93c97de58203a3dee512d072bc · `node --test --test-name-pattern ^(?:SC-01 网页验证退出0后版本未可见先等待生效版本出现再成功|SC-05 验证码重试退出0后版本未可见先等待生效|SC-02 直接发布退出0后版本未可见先等待生效不误判补传|SC-06 等待到上限仍未生效失败收尾并保持查询入口|SC-03 校验值与打包产物不一致时失败并如实提示|SC-04 占位版本在结果中提示且不自动删除)$ scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 网页验证退出0后版本未可见先等待生效版本出现再成功
ok 2 - SC-02 直接发布退出0后版本未可见先等待生效不误判补传
ok 3 - SC-03 校验值与打包产物不一致时失败并如实提示
ok 4 - SC-04 占位版本在结果中提示且不自动删除
ok 5 - SC-05 验证码重试退出0后版本未可见先等待生效
ok 6 - SC-06 等待到上限仍未生效失败收尾并保持查询入口
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:25:13.752Z · /Users/adichou/Documents/src/agent-team-board · eea00b400ff12af817e5600748cea275dbeda259 · `node --test --test-name-pattern ^(?:SC-01 网页验证退出0后版本未可见先等待生效版本出现再成功|SC-05 验证码重试退出0后版本未可见先等待生效|SC-02 直接发布退出0后版本未可见先等待生效不误判补传|SC-06 等待到上限仍未生效失败收尾并保持查询入口|SC-03 校验值与打包产物不一致时失败并如实提示|SC-04 占位版本在结果中提示且不自动删除)$ scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 网页验证退出0后版本未可见先等待生效版本出现再成功
ok 2 - SC-02 直接发布退出0后版本未可见先等待生效不误判补传
ok 3 - SC-03 校验值与打包产物不一致时失败并如实提示
ok 4 - SC-04 占位版本在结果中提示且不自动删除
ok 5 - SC-05 验证码重试退出0后版本未可见先等待生效
ok 6 - SC-06 等待到上限仍未生效失败收尾并保持查询入口
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-006/1797870172253-7eca3c03`。
