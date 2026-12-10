# 测试报告 — REQ-20261210-003 发布模块挑选条目的范围改为「待测试中已合入」的条目，发布成功后自动把条目置为已完成

- 时间：2026-12-10T19:38:53.483Z
- 执行者：dev-003
- 测试框架：node:test + playwright（litenvi-node lite 门面，真实页面与生产前后端）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-003
- 上报时工作区 HEAD：7a7d3dcb147e07ac7cd31e7ada2c609abfdd490a

候选范围改「待测试中已合入」（SC-1）：/api/build/candidates 过滤条件由 done 改为待测试（in-progress 且已上报）且关联提交已合回 dev，已合入判定复用 002 合回账本（i_autoAssociationIndex 自动集 = i_committedItemIndex phase=committed ∪ 主题归属）逐一 merge-base --is-ancestor dev 核对（git-flow 新增 i_itemMergedIntoDev），totalDone 更名 totalCandidates；创建/添加接口对候选范围外条目 400 兜底（SC-4，assertCandidateScope，占用沿用数据层）。发布成功自动完成（SC-3）：build-publish i_start 在「版本计划置为已发布」步完成（main/dev 推送成功后）经 core 新增系统专用通路 i_completeItemOnRelease 自动把版本计划内待测试条目置为 done（绕开 002 的待测试禁人工 done 拦截，清理同人工口径、历史留痕「发布成功自动完成」，运行记录 autoDone 汇总），已完成幂等、非待测试与看板缺失条目跳过不阻塞，重试越过 released 步时补做；hold 未答条目按 README 待确认保守口径跳过留痕。前端（SC-2）：面板副标题与两种空态文案更新、候选行「暂无关联提交」提示移除、doneCandidates 更名 scopeCandidates，i18n 中英同步（新增 4 词条、移除 4 条失效词条）；根 AGENTS/AGENTS_en 状态铁律补发布自动完成例外（走发布文档流程）。另修渲染缺口：候选为空时提交错误提示不再依赖候选行渲染（FLOW-02 空选择拦截提示可达）。验证：本单 7 例红灯全转绿；修订的 4 个既有测试文件全绿；build 目录 379 例全绿；touched 文件 eslint --max-warnings 0 通过；全量 npm test 2096/2096 通过（含 pretest lint），退出码 0。SC-5/SC-6 由 002 前已合入的推送失败保持待测试与 npm 失败不回退已发布既有口径承接，用例验证通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-10T19:39:05.962Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-003 · 7a7d3dcb147e07ac7cd31e7ada2c609abfdd490a · `npm run lint` · 通过（退出码 0）
- 2026-12-10T19:40:31.335Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-003 · 7a7d3dcb147e07ac7cd31e7ada2c609abfdd490a · `node --test --test-name-pattern ^(?:SC-1-01 新建与添加面板只列待测试中已合入条目|SC-2-01 候选面板空态区分无候选与全部占用|SC-3-01 发布成功后版本计划内待测试条目自动完成|SC-3-02 已完成条目不变且非待测试条目跳过不阻塞|SC-4-01 非候选条目创建与添加被拒绝|SC-5-01 推送失败条目保持待测试修复重试后自动完成|SC-6-01 npm 失败保留已发布与自动完成并如实展示)$ scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 新建与添加面板只列待测试中已合入条目
ok 2 - SC-2-01 候选面板空态区分无候选与全部占用
ok 3 - SC-4-01 非候选条目创建与添加被拒绝
ok 4 - SC-3-01 发布成功后版本计划内待测试条目自动完成
ok 5 - SC-3-02 已完成条目不变且非待测试条目跳过不阻塞
ok 6 - SC-5-01 推送失败条目保持待测试修复重试后自动完成
ok 7 - SC-6-01 npm 失败保留已发布与自动完成并如实展示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-10T19:40:35.429Z · /Users/adichou/Documents/src/agent-team-board · 7f9bc6861814935a72f1d14e007f5960cf9fdf47 · `node --test --test-name-pattern ^(?:SC-1-01 新建与添加面板只列待测试中已合入条目|SC-2-01 候选面板空态区分无候选与全部占用|SC-3-01 发布成功后版本计划内待测试条目自动完成|SC-3-02 已完成条目不变且非待测试条目跳过不阻塞|SC-4-01 非候选条目创建与添加被拒绝|SC-5-01 推送失败条目保持待测试修复重试后自动完成|SC-6-01 npm 失败保留已发布与自动完成并如实展示)$ scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 新建与添加面板只列待测试中已合入条目
ok 2 - SC-2-01 候选面板空态区分无候选与全部占用
ok 3 - SC-4-01 非候选条目创建与添加被拒绝
ok 4 - SC-3-01 发布成功后版本计划内待测试条目自动完成
ok 5 - SC-3-02 已完成条目不变且非待测试条目跳过不阻塞
ok 6 - SC-5-01 推送失败条目保持待测试修复重试后自动完成
ok 7 - SC-6-01 npm 失败保留已发布与自动完成并如实展示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-003/1796931545891-b91a6eb9`。
