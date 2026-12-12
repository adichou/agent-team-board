# 测试报告 — BUG-20261211-006 发布前 main 全量测试失败（v2.0.1，1 个用例）

- 时间：2026-12-12T05:57:46.010Z
- 执行者：zcode-dev-batch1212b
- 测试框架：node --test（lite 链真实页面 + 生产前后端）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-006
- 上报时工作区 HEAD：a3e0e1fb87cbb40b20b25095de5461faab1a8bcf

测试时序修复复核轮（非产品缺陷，改动此前已在条目分支）：i_openBatchMenu 加恢复重试（断言失败且触发按钮已收起才再点，最多尝试 3 次）；新增 i_clickBatchItem 点菜单项带一次恢复重试（仅菜单隐藏时）；SC-REQ-BATCH-09 第二次展开菜单前等触发按钮回到未展开（依据 BUG-20261206-001 流转完成菜单收起的规格行为，输入与断言逐字未改）。SC-01 用闸门确定性复现「点击等待期间菜单被收起」，验证重试恰好补做一次（A 请求 1 次、B 恰好 2 次）。本轮为基线刷新收口后的复上报：工作区零改动，关联用例 11/11 绿、npm run lint 0 错。引入来源：BUG-20261206-001（批量操作改二级菜单时新增的 i_openBatchMenu 未考虑上一轮流转收尾）。产品页面（scripts/web）无差异。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T05:57:49.116Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-006 · a3e0e1fb87cbb40b20b25095de5461faab1a8bcf · `npm run lint` · 通过（退出码 0）
- 2026-12-12T05:59:16.517Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-006 · a3e0e1fb87cbb40b20b25095de5461faab1a8bcf · `node --test --test-name-pattern ^(?:SC-01 流转收尾收起菜单后点菜单项能自动恢复)$ scripts/tests/ui/requirements/batch-menu-recovery-bug-20261211-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 流转收尾收起菜单后点菜单项能自动恢复
````

- 2026-12-12T05:59:27.880Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-006 · a3e0e1fb87cbb40b20b25095de5461faab1a8bcf · `node --test --test-name-pattern ^(?:SC-REQ-BATCH-09 文件写入部分失败与精确重试)$ scripts/tests/ui/requirements/requirements-batch.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-BATCH-09 文件写入部分失败与精确重试
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T05:59:29.282Z · /Users/adichou/Documents/src/agent-team-board · 850d9cb59e09e9839b45068b168e7dcf7cd9bd67 · `node --test --test-name-pattern ^(?:SC-01 流转收尾收起菜单后点菜单项能自动恢复)$ scripts/tests/ui/requirements/batch-menu-recovery-bug-20261211-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 流转收尾收起菜单后点菜单项能自动恢复
````

- 2026-12-12T05:59:40.454Z · /Users/adichou/Documents/src/agent-team-board · 850d9cb59e09e9839b45068b168e7dcf7cd9bd67 · `node --test --test-name-pattern ^(?:SC-REQ-BATCH-09 文件写入部分失败与精确重试)$ scripts/tests/ui/requirements/requirements-batch.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-BATCH-09 文件写入部分失败与精确重试
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-006/1797055069049-62a290d0`。
