# 测试报告 — REQ-20261126-005 删除条目时没有同步删除对应的 worktree 目录

- 时间：2026-11-28T03:23:48.374Z
- 执行者：zcode-batch-137-11
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-005
- 上报时工作区 HEAD：701ecb4376939462335e4d0d51756e5afd615e79

删除待接受条目时同步清理关联工作区：i_deleteItem 落盘前经 i_cleanupWorktreeForDelete 全有或全无核对与清理（目录/工作分支/书签分支/记录），未提交改动、独有提交、Git 拒绝、目录无效四种阻止带回原因与路径（CLI 非零退出、网页端 409 blocked）；看板确认框加工作区说明行、删除中防重复、无法删除对话框与复制路径，文案中英同步。bin 8/8、ui 5/5、回归 edit 10/lifecycle 4/i18n 6 全绿，eslint 退出 0。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T03:24:57.083Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-005 · 701ecb4376939462335e4d0d51756e5afd615e79 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T03:25:04.754Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-005 · 701ecb4376939462335e4d0d51756e5afd615e79 · `node --test --test-name-pattern ^(?:SC-01 关联工作区干净且没有独有提交时，删除条目一并清理工作区|SC-06 已合回但清理待处理的遗留记录随条目删除一并清掉|SC-07 Bug 条目删除时一并清理关联工作区|SC-02 工作区有未提交改动时阻止删除，人工丢弃改动后可重试|SC-03 工作区有未合入目标分支的独有提交时阻止删除|SC-04 Git 拒绝清理工作区时阻止删除，故障排除后可重试|SC-05 工作区目录无效时阻止删除，人工清走目录后可重试|护栏 需求还有下属 Bug 时删除被拒且不动工作区)$ scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 关联工作区干净且没有独有提交时，删除条目一并清理工作区
ok 2 - SC-02 工作区有未提交改动时阻止删除，人工丢弃改动后可重试
ok 3 - SC-03 工作区有未合入目标分支的独有提交时阻止删除
ok 4 - SC-04 Git 拒绝清理工作区时阻止删除，故障排除后可重试
ok 5 - SC-05 工作区目录无效时阻止删除，人工清走目录后可重试
ok 6 - SC-06 已合回但清理待处理的遗留记录随条目删除一并清掉
ok 7 - SC-07 Bug 条目删除时一并清理关联工作区
ok 8 - 护栏 需求还有下属 Bug 时删除被拒且不动工作区
````

- 2026-11-28T03:25:05.223Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-005 · 701ecb4376939462335e4d0d51756e5afd615e79 · `node --test --test-name-pattern ^(?:SC-10 待接受卡片删除后条目与关联工作区一并删除|SC-11 工作区有未提交改动时删除被阻止，处理后可从原入口重试|SC-14 确认框只在带工作区时提示会一并清理并给出路径|SC-12 英文界面显示对应的英文文案|SC-13 删除进行中不重复提交)$ scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 待接受卡片删除后条目与关联工作区一并删除
ok 2 - SC-11 工作区有未提交改动时删除被阻止，处理后可从原入口重试
ok 3 - SC-12 英文界面显示对应的英文文案
ok 4 - SC-13 删除进行中不重复提交
ok 5 - SC-14 确认框只在带工作区时提示会一并清理并给出路径
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261126-005/1795836296999-59072561`。
