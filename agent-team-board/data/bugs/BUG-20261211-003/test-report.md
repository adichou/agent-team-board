# 测试报告 — BUG-20261211-003 已移出项目的看板仍可打开，但代码检视等接口报「项目未注册」

- 时间：2026-12-12T00:58:07.524Z
- 执行者：zcode-dev-loop1212
- 测试框架：Node.js 内置 node:test + litenvi-node（lite 四门面内存卷，真实前后端入口）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-003
- 上报时工作区 HEAD：a804454caaf0fcb7a15a5ca105eb738cb034f220

已移出项目深链统一拒绝与恢复：新建 scripts/lib/project-resolve.mjs 收敛四处 ?project= 解析（server.mjs 宽口径与 testing-routes/case-routes/demo-embed-routes 严口径副本），removed 项目统一 400 拒绝（文案含「移出」「重新导入」+ projectRemoved 标记，拒绝不写注册表）；模式闸门收进共享判定并由 server.mjs 注入模式结论；宽口径保留清单外隐式登记、严口径保留「项目未注册」（均按既有已确认用例口径校准，见 design.md 实现记录）。前端按 projectRemoved 标记动态挂载 #projectRemovedCard 提示卡（管理项目入口预填导入 + 刷新重试），文案同步 i18n 两语言。验证：npm run lint 通过；本单 SC-01~SC-06 六条用例全绿（修复前 6/6 红灯已验证）；受影响邻域套件（project/project-init/demo-embed 三件/serve-beta-mode/serve-command-module-mode/req-detail-testcase/case-count/dev-changes-tips/test-runner-selection/settings/tasks/i18n 五件）全部通过。引入来源 REQ-20260910-005（atb list 核验 done），REQ-20261007-001 未能核验已在 design.md 注明。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T00:58:11.704Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-003 · a804454caaf0fcb7a15a5ca105eb738cb034f220 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T00:59:45.318Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-003 · a804454caaf0fcb7a15a5ca105eb738cb034f220 · `node --test --test-name-pattern ^(?:SC-01 宽口径数据接口对已移出项目拒绝|SC-02 严口径接口拒绝且文案统一|SC-03 深链提示卡替代半可用看板|SC-04 重新导入后刷新恢复|SC-05 宽严口径拒绝行为一致|SC-06 默认项目正常且深链拒绝不回播)$ scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 宽口径数据接口对已移出项目拒绝
ok 2 - SC-02 严口径接口拒绝且文案统一
ok 3 - SC-03 深链提示卡替代半可用看板
ok 4 - SC-04 重新导入后刷新恢复
ok 5 - SC-05 宽严口径拒绝行为一致
ok 6 - SC-06 默认项目正常且深链拒绝不回播
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T00:59:47.507Z · /Users/adichou/Documents/src/agent-team-board · 9ac777dfc3a9637f92dc315b9df5174224b02493 · `node --test --test-name-pattern ^(?:SC-01 宽口径数据接口对已移出项目拒绝|SC-02 严口径接口拒绝且文案统一|SC-03 深链提示卡替代半可用看板|SC-04 重新导入后刷新恢复|SC-05 宽严口径拒绝行为一致|SC-06 默认项目正常且深链拒绝不回播)$ scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 宽口径数据接口对已移出项目拒绝
ok 2 - SC-02 严口径接口拒绝且文案统一
ok 3 - SC-03 深链提示卡替代半可用看板
ok 4 - SC-04 重新导入后刷新恢复
ok 5 - SC-05 宽严口径拒绝行为一致
ok 6 - SC-06 默认项目正常且深链拒绝不回播
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-003/1797037091642-23accc7b`。
