# 测试报告 — BUG-20261216-017 发布模块的版本计划基本信息页面布局优化

- 时间：2026-12-16T17:57:55.572Z
- 执行者：dev-j
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-017
- 上报时工作区 HEAD：b1e3b34198309faed734e6d9644a467087fddb51

四处呈现缺陷已修复，全部落在 scripts/web/build.js 展示层（stabilityChip/renderInfoPane），服务端与 style.css 零改动：删除与页签名重复的基本信息 h4 标题；字段区改用条目详情页同款 meta-grid 三列网格（标签在上值在下，复用既有样式）；创建时间值后带独立文本节点「（本地时间）」标注（复用 i18n 既有词条，英文显示 local time）；已发布版本稳定性固定显示稳定徽标（与 statusChipFor 同口径判已发布，未发布路径不变）。验证：npm run lint 退出码 0（0 错误 0 警告）；本单 4 例 3 轮单跑全部通过（红灯转绿）；与相邻同族 release-info-tabs-req-20261215-004 并行 10/10 通过无相互干扰。无新增用例。引入来源：REQ-20261215-004（发布模块改造新增基本信息页签时引入的呈现缺陷，编号经 atb show 核验）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:34:45.705Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-017 · 2b641bececce489e00232e88b5464b3f14832b3b · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:36:09.940Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-017 · 2b641bececce489e00232e88b5464b3f14832b3b · `node --test --test-name-pattern ^(?:SC-01 基本信息页签不再重复区块标题|SC-02 字段改用条目详情页同款网格布局|SC-03 创建时间带本地时间标注|SC-04 已发布版本稳定性固定显示稳定)$ scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 基本信息页签不再重复区块标题
ok 2 - SC-02 字段改用条目详情页同款网格布局
ok 3 - SC-03 创建时间带本地时间标注
ok 4 - SC-04 已发布版本稳定性固定显示稳定
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:36:11.861Z · /Users/adichou/Documents/src/agent-team-board · 4597b0704c3a07ead294faae9d4499950a168c91 · `node --test --test-name-pattern ^(?:SC-01 基本信息页签不再重复区块标题|SC-02 字段改用条目详情页同款网格布局|SC-03 创建时间带本地时间标注|SC-04 已发布版本稳定性固定显示稳定)$ scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 基本信息页签不再重复区块标题
ok 2 - SC-02 字段改用条目详情页同款网格布局
ok 3 - SC-03 创建时间带本地时间标注
ok 4 - SC-04 已发布版本稳定性固定显示稳定
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-017/1797446085570-e77aa2c3`。
