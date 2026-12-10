# 测试报告 — BUG-20261209-006 已在旧版本发布的条目挡住新版本合并：它从未入选的提交既加不进计划，又被报成缺少前置

- 时间：2026-12-09T05:56:36.275Z
- 执行者：zcode-merge-released-item
- 测试框架：litenvi 开启：eslint（--max-warnings 0）+ 本单关联用例（本单 6 条新增 + 合并相关 7 文件 49 条 + i18n 2 文件 8 条）+ 真实数据预演（临时克隆重放 2.0.0）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-006
- 上报时工作区 HEAD：32404f9898dea3eda9bf6207045caf44a0b4cc8d

修复「已在旧版本发布的条目挡住新版本合并」：合并依赖查找对归属现存条目的候选先判 EXPECT-02 四条件（归属现存条目、条目已纳入已合并或已发布版本、改过冲突文件或其改名前旧路径、非 main 祖先且无重放副本），满足的按被依赖提交自动纳入并在留账记 origin=released-item、条目号与原版本编号（releasedIn）；blocker 条目已纳入其他版本计划时报错改为说明「已纳入版本 X，不能重复纳入」并去掉加入计划引导（EXPECT-01），未纳入任何版本时维持原指引；前端「自动纳入 N 个被依赖提交」区块徽标新增「已发布条目 ◇（原版本 ◇）」并中英文同步。引入来源：REQ-20261208-003（见 design.md「引入来源」节）。实现：build-git.mjs（判定与纳入路径）、server.mjs（占用映射 occupiedItems 传入）、build-store.mjs（落账透传 releasedIn）、web/build.js + web/actions/build.mjs + web/i18n.js（徽标与文案）。验证：本单 6 条用例先红后绿（红灯 4 条 ERR_ASSERTION 为旧引导文案、护栏 2 条），npm run lint 0 错误 0 警告，关联回归合并相关 7 文件 49 条与 i18n 2 文件 8 条全绿；真实数据预演（临时克隆）不再停在 da34e5f4，7fa6ea02 按 released-item/REQ-20260907-001/BLD-20260927-001 自动纳入且重放成功，共重放成功 281 行提交、62 个条目完成，停在 af9e3d59（REQ-20261031-001 技能文档冲突，BUG-20261209-007 领地）。首次上报时同步 dev 在 design.md 冲突，已解决冲突（保留 dev 方案节并入实施留痕）后重新上报

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T05:58:02.082Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-006 · c97240e34c6b809417e52d7fcec72e087467719c · `npm run lint` · 通过（退出码 0）
- 2026-12-09T05:59:52.618Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-006 · c97240e34c6b809417e52d7fcec72e087467719c · `node --test --test-name-pattern ^(?:SC-01 已纳入其他版本计划的条目报错不再引导加入计划|SC-04 从未纳入版本的条目维持原点名口径|SC-02 已发布条目的漏选提交自动纳入并记原版本|SC-05 合并失败留账且重试不重复纳入|SC-03 没改冲突文件的已发布条目提交不纳入不点名|SC-06 界面徽标显示已发布条目且中英文同步)$ scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已纳入其他版本计划的条目报错不再引导加入计划
ok 2 - SC-02 已发布条目的漏选提交自动纳入并记原版本
ok 3 - SC-03 没改冲突文件的已发布条目提交不纳入不点名
ok 4 - SC-04 从未纳入版本的条目维持原点名口径
ok 5 - SC-05 合并失败留账且重试不重复纳入
ok 6 - SC-06 界面徽标显示已发布条目且中英文同步
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T05:59:57.599Z · /Users/adichou/Documents/src/agent-team-board · 58b9137f0e754ab8ea602e9bcf1c027bae5e85e2 · `node --test --test-name-pattern ^(?:SC-01 已纳入其他版本计划的条目报错不再引导加入计划|SC-04 从未纳入版本的条目维持原点名口径|SC-02 已发布条目的漏选提交自动纳入并记原版本|SC-05 合并失败留账且重试不重复纳入|SC-03 没改冲突文件的已发布条目提交不纳入不点名|SC-06 界面徽标显示已发布条目且中英文同步)$ scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已纳入其他版本计划的条目报错不再引导加入计划
ok 2 - SC-02 已发布条目的漏选提交自动纳入并记原版本
ok 3 - SC-03 没改冲突文件的已发布条目提交不纳入不点名
ok 4 - SC-04 从未纳入版本的条目维持原点名口径
ok 5 - SC-05 合并失败留账且重试不重复纳入
ok 6 - SC-06 界面徽标显示已发布条目且中英文同步
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-006/1796795683125-96a14cdd`。
