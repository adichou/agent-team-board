# 测试报告 — REQ-20261210-002 待测试条目区分已合入与未合入：已合入的条目不支持退回，并提供「取消合入」；未合入的条目支持退回重新分析和开发

- 时间：2026-12-10T19:14:29.368Z
- 执行者：dev-002
- 测试框架：node:test（Node 内置测试）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-002
- 上报时工作区 HEAD：417ba894f88e1de3fe8a21537c3f1e1231436ee4

复工验证通过，未改业务实现。SC-1~SC-5 沿用上轮实现：SC-1 待测试条目列表与详情按合回账本 phase=committed 留痕显示已合入/未合入徽标（i_attachMergeStates，/api/board 与 /api/item 同源）；SC-2/SC-4 三层拦截收敛在 core i_setStatus（已合入禁退回、待测试禁人工完成，--force 亦不放行，落盘前拒绝零附带变化）；SC-3 取消合入 i_cancelMerge + POST /api/item/<ID>/cancel-merge + 弹窗三选一原因，创建回退单与复制单两个 submitted 需求单；SC-5 未合入退回路径不动。承接重新分析轮对 5 个夹具文件 28 例的修订（按人工流转清理口径直接构造前置现场，未删减断言），本轮全量 npm test 2089/2089 全绿；本单关联用例（merge-state UI 7 例、CLI 3 例、requirements-transitions）与 5 个修订夹具文件抽查全过；14 个 touched 文件 eslint --max-warnings 0 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-10T19:14:33.718Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-002 · 417ba894f88e1de3fe8a21537c3f1e1231436ee4 · `npm run lint` · 通过（退出码 0）
- 2026-12-10T19:15:58.817Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-002 · 417ba894f88e1de3fe8a21537c3f1e1231436ee4 · `node --test --test-name-pattern ^(?:SC-1-01 待测试条目列表与详情显示已合入未合入徽标|SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入|SC-2-02 看板状态接口拒绝已合入条目退回|SC-3-01 取消合入弹窗展示三个原因选项|SC-3-02 确认取消合入创建回退单与复制单|SC-3-03 关闭取消合入弹窗不创建条目|SC-4-01 待测试条目详情不渲染确认完成按钮|SC-4-02 看板状态接口拒绝待测试条目完成)$ scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 待测试条目列表与详情显示已合入未合入徽标
ok 2 - SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入
ok 3 - SC-2-02 看板状态接口拒绝已合入条目退回
ok 4 - SC-3-01 取消合入弹窗展示三个原因选项
ok 5 - SC-3-02 确认取消合入创建回退单与复制单
ok 6 - SC-3-03 关闭取消合入弹窗不创建条目
ok 7 - SC-4-01 待测试条目详情不渲染确认完成按钮
ok 8 - SC-4-02 看板状态接口拒绝待测试条目完成
````

- 2026-12-10T19:16:01.160Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-002 · 417ba894f88e1de3fe8a21537c3f1e1231436ee4 · `node --test --test-name-pattern ^(?:SC-2-03 终端拒绝已合入条目退回|SC-4-03 终端拒绝待测试条目手工完成)$ scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-2-03 终端拒绝已合入条目退回
ok 2 - SC-4-03 终端拒绝待测试条目手工完成
````

- 2026-12-10T19:16:01.356Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-002 · 417ba894f88e1de3fe8a21537c3f1e1231436ee4 · `node --test --test-name-pattern ^(?:SC-REQ-FLOW-08 待测试确认完成入口移除且接口拒绝完成)$ scripts/tests/ui/requirements/requirements-transitions.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-FLOW-08 待测试确认完成入口移除且接口拒绝完成
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-10T19:16:02.629Z · /Users/adichou/Documents/src/agent-team-board · 77113e179d30260193cd5c67f71d39d3746575bf · `node --test --test-name-pattern ^(?:SC-1-01 待测试条目列表与详情显示已合入未合入徽标|SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入|SC-2-02 看板状态接口拒绝已合入条目退回|SC-3-01 取消合入弹窗展示三个原因选项|SC-3-02 确认取消合入创建回退单与复制单|SC-3-03 关闭取消合入弹窗不创建条目|SC-4-01 待测试条目详情不渲染确认完成按钮|SC-4-02 看板状态接口拒绝待测试条目完成)$ scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 待测试条目列表与详情显示已合入未合入徽标
ok 2 - SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入
ok 3 - SC-2-02 看板状态接口拒绝已合入条目退回
ok 4 - SC-3-01 取消合入弹窗展示三个原因选项
ok 5 - SC-3-02 确认取消合入创建回退单与复制单
ok 6 - SC-3-03 关闭取消合入弹窗不创建条目
ok 7 - SC-4-01 待测试条目详情不渲染确认完成按钮
ok 8 - SC-4-02 看板状态接口拒绝待测试条目完成
````

- 2026-12-10T19:16:04.989Z · /Users/adichou/Documents/src/agent-team-board · 77113e179d30260193cd5c67f71d39d3746575bf · `node --test --test-name-pattern ^(?:SC-2-03 终端拒绝已合入条目退回|SC-4-03 终端拒绝待测试条目手工完成)$ scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-2-03 终端拒绝已合入条目退回
ok 2 - SC-4-03 终端拒绝待测试条目手工完成
````

- 2026-12-10T19:16:05.185Z · /Users/adichou/Documents/src/agent-team-board · 77113e179d30260193cd5c67f71d39d3746575bf · `node --test --test-name-pattern ^(?:SC-REQ-FLOW-08 待测试确认完成入口移除且接口拒绝完成)$ scripts/tests/ui/requirements/requirements-transitions.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-FLOW-08 待测试确认完成入口移除且接口拒绝完成
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-002/1796930073621-6ea9302c`。
