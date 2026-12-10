# 测试报告 — BUG-20261202-005 代码变更详情弹层布局太局促，而且无变更的提交不用显示。

- 时间：2026-12-02T17:41:57.268Z
- 执行者：sess_e105a5cd-e628-450e-9d2a-f67973193472
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-005
- 上报时工作区 HEAD：42af101ef8ffe4cebe9a5bce33fea27bf2e21836

修复代码变更详情弹层：宽弹层 1188px/79vh、左栏约四成、文件行两行排版；逐笔弹层只列有文件提交、无文件提交不列、空分类显「本分类无变更」、新文案中英同步；去掉代码检视页签、生成留基本信息就地刷新、旧快照回落、有报告才显摘要区。本单 9 条用例 9 pass / 0 fail（EN 界面定位与抽屉关闭断言两处用例缺陷已经分析轮修订）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T17:42:03.730Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-005 · 42af101ef8ffe4cebe9a5bce33fea27bf2e21836 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T17:43:01.477Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-005 · 42af101ef8ffe4cebe9a5bce33fea27bf2e21836 · `node --test --test-name-pattern ^(?:SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口|SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示|SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口|SC-BUG-005-04 弹层只列当前分类下有文件的提交|SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层|SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新|SC-BUG-005-07 旧快照停在代码检视页签时回落基本信息|SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成|SC-BUG-005-09 只有覆盖率报告时摘要区仍显示)$ scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口
ok 2 - SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示
ok 3 - SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口
ok 4 - SC-BUG-005-04 弹层只列当前分类下有文件的提交
ok 5 - SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层
ok 6 - SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新
ok 7 - SC-BUG-005-07 旧快照停在代码检视页签时回落基本信息
ok 8 - SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成
ok 9 - SC-BUG-005-09 只有覆盖率报告时摘要区仍显示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T17:43:22.377Z · /Users/adichou/Documents/src/agent-team-board · ebf5b69a94137a72e51561e0cc25bb5309c62a45 · `node --test --test-name-pattern ^(?:SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口|SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示|SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口|SC-BUG-005-04 弹层只列当前分类下有文件的提交|SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层|SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新|SC-BUG-005-07 旧快照停在代码检视页签时回落基本信息|SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成|SC-BUG-005-09 只有覆盖率报告时摘要区仍显示)$ scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口
ok 2 - SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示
ok 3 - SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口
ok 4 - SC-BUG-005-04 弹层只列当前分类下有文件的提交
ok 5 - SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层
ok 6 - SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新
ok 7 - SC-BUG-005-07 旧快照停在代码检视页签时回落基本信息
ok 8 - SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成
ok 9 - SC-BUG-005-09 只有覆盖率报告时摘要区仍显示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-005/1796233323603-7ace1209`。
