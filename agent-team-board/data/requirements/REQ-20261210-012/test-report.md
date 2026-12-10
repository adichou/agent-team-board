# 测试报告 — REQ-20261210-012 已完成的条目不允许驳回完成，改为提供“取消发布”按钮，逻辑和待测试的「取消合入」功能一样

- 时间：2026-12-10T20:16:57.694Z
- 执行者：dev-012
- 测试框架：Node.js 内置测试运行器（node --test）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-012
- 上报时工作区 HEAD：fa462d773659bba4891815baf4f57a1f9e057157

复工验证通过，无新增实现改动。SC-1 状态机移除 done→in-progress 边（core.mjs）并停用快捷撤销，SC-6/SC-7 网页接口与终端同步拦截；SC-2~SC-4 已完成详情改挂警示色「取消发布」按钮，复用取消合入共用构建器弹窗三原因单选，确认后创建回退+复制两条 submitted 新条目、原条目保持已完成；SC-5 i18n 中英文同步；SC-8 未选原因禁用提交、取消无副作用。SC-4-01 观察面修订已承接：新条目描述断言改读 data/requirements/<新单>/README.md。本单关联用例 8/8 绿，全量 npm test 2102/2102 绿（含 pretest lint），touched 文件 eslint --max-warnings 0 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-10T20:24:09.098Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-012 · 1de62e339569fcf096b38ae51e0bc72e285d126c · `npm run lint` · 通过（退出码 0）
- 2026-12-10T20:25:34.039Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-012 · 1de62e339569fcf096b38ae51e0bc72e285d126c · `node --test --test-name-pattern ^(?:SC-1-01 已完成详情不再显示驳回完成按钮|SC-2-01 已完成详情显示取消发布按钮|SC-3-01 取消发布弹窗显示三个原因选项|SC-4-01 确认取消发布创建回退与复制需求|SC-5-01 英文界面下取消发布文案同步|SC-6-01 网页状态接口拒绝已完成条目驳回|SC-8-01 未选原因不能提交且取消无副作用)$ scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 已完成详情不再显示驳回完成按钮
ok 2 - SC-2-01 已完成详情显示取消发布按钮
ok 3 - SC-3-01 取消发布弹窗显示三个原因选项
ok 4 - SC-4-01 确认取消发布创建回退与复制需求
ok 5 - SC-5-01 英文界面下取消发布文案同步
ok 6 - SC-6-01 网页状态接口拒绝已完成条目驳回
ok 7 - SC-8-01 未选原因不能提交且取消无副作用
````

- 2026-12-10T20:25:36.639Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-012 · 1de62e339569fcf096b38ae51e0bc72e285d126c · `node --test --test-name-pattern ^(?:SC-7-01 atb status 拒绝已完成条目驳回完成)$ scripts/tests/bin/tasks/status-done-reject-req-20261210-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-7-01 atb status 拒绝已完成条目驳回完成
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-10T20:25:37.167Z · /Users/adichou/Documents/src/agent-team-board · 01aed4fa2df1137d2d0b8b07dd1a2695eacdbb3b · `node --test --test-name-pattern ^(?:SC-1-01 已完成详情不再显示驳回完成按钮|SC-2-01 已完成详情显示取消发布按钮|SC-3-01 取消发布弹窗显示三个原因选项|SC-4-01 确认取消发布创建回退与复制需求|SC-5-01 英文界面下取消发布文案同步|SC-6-01 网页状态接口拒绝已完成条目驳回|SC-8-01 未选原因不能提交且取消无副作用)$ scripts/tests/ui/requirements/cancel-publish-req-20261210-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 已完成详情不再显示驳回完成按钮
ok 2 - SC-2-01 已完成详情显示取消发布按钮
ok 3 - SC-3-01 取消发布弹窗显示三个原因选项
ok 4 - SC-4-01 确认取消发布创建回退与复制需求
ok 5 - SC-5-01 英文界面下取消发布文案同步
ok 6 - SC-6-01 网页状态接口拒绝已完成条目驳回
ok 7 - SC-8-01 未选原因不能提交且取消无副作用
````

- 2026-12-10T20:25:39.533Z · /Users/adichou/Documents/src/agent-team-board · 01aed4fa2df1137d2d0b8b07dd1a2695eacdbb3b · `node --test --test-name-pattern ^(?:SC-7-01 atb status 拒绝已完成条目驳回完成)$ scripts/tests/bin/tasks/status-done-reject-req-20261210-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-7-01 atb status 拒绝已完成条目驳回完成
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-012/1796934249028-9f144cd3`。
