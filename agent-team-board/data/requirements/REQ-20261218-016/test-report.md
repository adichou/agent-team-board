# 测试报告 — REQ-20261218-016 版本计划页面布局优化

- 时间：2026-12-18T18:38:15.105Z
- 执行者：dev-loop-5
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-016
- 上报时工作区 HEAD：965d827fa1cb44218987ba7a56c74da4b9665764

版本计划布局优化已实现并验证：SPEC-01 四个页签（基本信息/清单对比/发布/需求和 Bug）收进详情标题栏，在版本名称右侧同排显示（style.css h3 收窄为内容宽、页签行 flex-wrap，窄屏换行仍可见可操作）；SPEC-02 更新时间与关联单数量移入基本信息正文 meta-grid（无关联单显示 0），标题栏元信息行撤除，其他页签不显示基本信息字段；新增词条已在 i18n.js 中英同步（更新时间/关联单数量）。验证：npm run lint 通过（退出码 0）；本单用例 scripts/tests/ui/build/release-header-req-20261218-016.test.mjs 2/2 通过，单跑循环 10 次全过，与同族 4 个用例文件（release-info-tabs/release-info-layout/release-diff-layout/release-items-detail）并行跑 19/19 通过，旧用例无位置断言、预期仍成立全部通过。未新增用例，test-cases.md 不需更新；README 规格未改。实现说明：原标题栏『发布于』随元信息行撤除，发布时间仍在发布页签『发布时间』字段展示，未丢失。改动仅 scripts/web/build.js、style.css、i18n.js 三个文件。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T19:56:55.606Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-016 · 54bc7d6589eef12266cb4376c717db4124ce1b86 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T19:58:22.910Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-016 · 54bc7d6589eef12266cb4376c717db4124ce1b86 · `node --test --test-name-pattern ^(?:SC-01 在版本名右侧切换页签|SC-02 基本信息展示更新时间和零关联单)$ scripts/tests/ui/build/release-header-req-20261218-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 在版本名右侧切换页签
ok 2 - SC-02 基本信息展示更新时间和零关联单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T19:58:24.459Z · /Users/adichou/Documents/src/agent-team-board · 485bf5598a4ec2cf69b124b0e5d47a367a55e39a · `node --test --test-name-pattern ^(?:SC-01 在版本名右侧切换页签|SC-02 基本信息展示更新时间和零关联单)$ scripts/tests/ui/build/release-header-req-20261218-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 在版本名右侧切换页签
ok 2 - SC-02 基本信息展示更新时间和零关联单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-016/1797623815506-bc4e5690`。
