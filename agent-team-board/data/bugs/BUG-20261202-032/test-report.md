# 测试报告 — BUG-20261202-032 变更详细弹层界面，如果没有变更内容的提交不要显示出来，如果有超过一条提交显示的，需要标明排序方向（从晚到近还是从近到晚）

- 时间：2026-12-03T00:57:23.294Z
- 执行者：zcode-exec-1203-main
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经基本信息摘要区「详情」进入变更明细弹层；Playwright 断言）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-032
- 上报时工作区 HEAD：713a2e0cb302e03ee23a1cffc5be86aa0dce536b

排序方向标注（scripts/web/app.js f_openDevChangesTips）：左栏列出的提交超过一笔时，在首个提交容器上方显示固定文案「按提交时间从旧到新排列」（muted 弱化样式，不可点击）；单笔与空分类不渲染；排序不变。scripts/web/i18n.js 登记英文译文 Sorted by commit time, oldest first。EXPECT-01/02/05 已由 BUG-20261202-005 实现，本单只做不回退守护。工作区已合入 dev（含 005/001/002/036）。TDD：本单 SC-BUG-32-01、SC-BUG-32-02 绿（32-02 由红转绿）；关联回归 SC-BUG-05-01/02/03、SC-PER-COMMIT-01/02 绿；SC-ITEM-REPORT-02 绿。已知遗留（不在本单范围，分析文档已写明）：SC-ITEM-REPORT-01 在本单修订的提交计数断言之后，仍红在第 195 行文件行文字格式（期望 .gitignore （+1 −0），实际「修改（+1 −0）」），是 BUG-20261203-001 改弹层后的遗留，已另登记 BUG-20261203-003。eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T01:55:04.490Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-032 · 674bcfb92b5b46b114eae57786b1f9d54405e6aa · `npm run lint` · 通过（退出码 0）
- 2026-12-03T01:56:05.087Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-032 · 674bcfb92b5b46b114eae57786b1f9d54405e6aa · `node --test --test-name-pattern ^(?:SC-BUG-32-01 弹层只列本分类有变更文件的提交|SC-BUG-32-02 超过一笔提交时标明排序方向)$ scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-32-01 弹层只列本分类有变更文件的提交
ok 2 - SC-BUG-32-02 超过一笔提交时标明排序方向
````

- 2026-12-03T01:56:11.602Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-032 · 674bcfb92b5b46b114eae57786b1f9d54405e6aa · `node --test --test-name-pattern ^(?:SC-BUG-05-03 左栏按提交时间线列出有文件的提交|SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数)$ scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数
ok 2 - SC-BUG-05-03 左栏按提交时间线列出有文件的提交
````

- 2026-12-03T01:56:18.161Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-032 · 674bcfb92b5b46b114eae57786b1f9d54405e6aa · `node --test --test-name-pattern ^(?:SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息)$ scripts/tests/ui/requirements/item-report.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T02:05:24.738Z · /Users/adichou/Documents/src/agent-team-board · 5ae2b5c898d636ecff34531b6da9f2fd94812249 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T02:06:24.322Z · /Users/adichou/Documents/src/agent-team-board · 5ae2b5c898d636ecff34531b6da9f2fd94812249 · `node --test --test-name-pattern ^(?:SC-BUG-32-01 弹层只列本分类有变更文件的提交|SC-BUG-32-02 超过一笔提交时标明排序方向)$ scripts/tests/ui/requirements/commit-filter-direction-bug-20261202-032.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-32-01 弹层只列本分类有变更文件的提交
ok 2 - SC-BUG-32-02 超过一笔提交时标明排序方向
````

- 2026-12-03T02:06:30.865Z · /Users/adichou/Documents/src/agent-team-board · 5ae2b5c898d636ecff34531b6da9f2fd94812249 · `node --test --test-name-pattern ^(?:SC-BUG-05-03 左栏按提交时间线列出有文件的提交|SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数)$ scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数
ok 2 - SC-BUG-05-03 左栏按提交时间线列出有文件的提交
````

- 2026-12-03T02:06:37.412Z · /Users/adichou/Documents/src/agent-team-board · 5ae2b5c898d636ecff34531b6da9f2fd94812249 · `node --test --test-name-pattern ^(?:SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息)$ scripts/tests/ui/requirements/item-report.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-032/1796262695141-427d8d6a`。
