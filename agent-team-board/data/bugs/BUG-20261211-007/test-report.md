# 测试报告 — BUG-20261211-007 atb rename --desc 更新需求说明后，README 描述一节重复追加旧说明而不是整体替换

- 时间：2026-12-12T06:32:47.756Z
- 执行者：zcode-dev-batch1212b
- 测试框架：node --test（真实 CLI 入口黑盒用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-007
- 上报时工作区 HEAD：6f61e5582ff3970e10d7996664d12e143dfab3d8

见条目 test-report.md（分析修订 SC-01 装配时点后的复上报：lint 0 错 0 警，关联用例 4/4 绿，实现未变）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T06:33:08.486Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-007 · 6f61e5582ff3970e10d7996664d12e143dfab3d8 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T06:34:36.163Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-007 · 6f61e5582ff3970e10d7996664d12e143dfab3d8 · `node --test --test-name-pattern ^(?:SC-01 Bug 连续两次更新说明只保留最后一版|SC-02 需求连续两次更新说明只保留最后一版|SC-03 重复提交同一份说明不再重复写入|SC-04 已含二级标题的说明单次更新后各节唯一)$ scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Bug 连续两次更新说明只保留最后一版
ok 2 - SC-02 需求连续两次更新说明只保留最后一版
ok 3 - SC-03 重复提交同一份说明不再重复写入
ok 4 - SC-04 已含二级标题的说明单次更新后各节唯一
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T06:34:36.703Z · /Users/adichou/Documents/src/agent-team-board · 2946e2e5f0a7a4ad81658489d8abd0e75ab399aa · `node --test --test-name-pattern ^(?:SC-01 Bug 连续两次更新说明只保留最后一版|SC-02 需求连续两次更新说明只保留最后一版|SC-03 重复提交同一份说明不再重复写入|SC-04 已含二级标题的说明单次更新后各节唯一)$ scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Bug 连续两次更新说明只保留最后一版
ok 2 - SC-02 需求连续两次更新说明只保留最后一版
ok 3 - SC-03 重复提交同一份说明不再重复写入
ok 4 - SC-04 已含二级标题的说明单次更新后各节唯一
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-007/1797057188421-cc167f9e`。
