# 测试报告 — BUG-20261209-008 重放时一律跳过 .md 文件，把不是条目文档的 Markdown 也丢下了，后续提交改这些文件时冲突

- 时间：2026-12-09T09:07:51.607Z
- 执行者：BUG-20261209-008
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-008
- 上报时工作区 HEAD：940d0181a8a44e0a0f55398a721136f238f9afc3

定向重放跳过范围收窄：build-git.mjs 的 f_replaySkippingDocs 不再按扩展名跳过所有 .md，只跳过条目目录内文件与文档合并托管文件；无主提交定向重放进入条件收紧为冲突文件全是条目目录内文件。技能文档、命令说明等非条目 Markdown 照常进 main，后续提交改这些文件不再冲突；非条目 Markdown 冲突按真实冲突报错。新增 6 条用例全绿（含 2.0.0 实际形态缩小场景），真实数据预演不再停在 f7611d0c；与 BUG-20261208-004 SC-08 的规格冲突经用户裁决保留本单规格、对方已修订用例，关联回归 60 条全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T09:08:56.958Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-008 · 940d0181a8a44e0a0f55398a721136f238f9afc3 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T09:10:24.817Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-008 · 940d0181a8a44e0a0f55398a721136f238f9afc3 · `node --test --test-name-pattern ^(?:SC-01 定向重放不再丢技能文档且后续提交正常重放|SC-02 跳过范围恰为条目文档与托管文件|SC-03 未托管根目录发布文档参与核对进main|SC-04 未托管根目录发布文档核对不上报真实冲突|SC-05 无主提交非条目md冲突按真实冲突处理|SC-06 实际2\.0\.0形态新建技能文档进main且后续提交可重放)$ scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 定向重放不再丢技能文档且后续提交正常重放
ok 2 - SC-02 跳过范围恰为条目文档与托管文件
ok 3 - SC-03 未托管根目录发布文档参与核对进main
ok 4 - SC-04 未托管根目录发布文档核对不上报真实冲突
ok 5 - SC-05 无主提交非条目md冲突按真实冲突处理
ok 6 - SC-06 实际2.0.0形态新建技能文档进main且后续提交可重放
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T09:10:28.394Z · /Users/adichou/Documents/src/agent-team-board · 4adb9174b7ac4601d5b217ebf1fd6ef8d9a84b00 · `node --test --test-name-pattern ^(?:SC-01 定向重放不再丢技能文档且后续提交正常重放|SC-02 跳过范围恰为条目文档与托管文件|SC-03 未托管根目录发布文档参与核对进main|SC-04 未托管根目录发布文档核对不上报真实冲突|SC-05 无主提交非条目md冲突按真实冲突处理|SC-06 实际2\.0\.0形态新建技能文档进main且后续提交可重放)$ scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 定向重放不再丢技能文档且后续提交正常重放
ok 2 - SC-02 跳过范围恰为条目文档与托管文件
ok 3 - SC-03 未托管根目录发布文档参与核对进main
ok 4 - SC-04 未托管根目录发布文档核对不上报真实冲突
ok 5 - SC-05 无主提交非条目md冲突按真实冲突处理
ok 6 - SC-06 实际2.0.0形态新建技能文档进main且后续提交可重放
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-008/1796807336872-172cfe2d`。
