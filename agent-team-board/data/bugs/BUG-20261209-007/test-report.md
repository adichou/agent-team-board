# 测试报告 — BUG-20261209-007 文档合并先把根文档与技能文档的最终版带进 main，挑选合并里改过这些文档的历史提交无法重放

- 时间：2026-12-09T07:47:53.687Z
- 执行者：zcode-merge-docs-managed
- 测试框架：litenvi 开启：eslint（--max-warnings 0）+ 本单关联用例（本单 5 条新增 + 合并相关 8 文件 55 条 + i18n 2 文件 8 条）+ 真实数据预演（临时克隆重放 2.0.0）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-007
- 上报时工作区 HEAD：2ba231718f5bd3b0c1c840afc14d3a26e67995b6

修复「文档合并先把根文档与技能文档的最终版带进 main，挑选合并里改过这些文档的历史提交无法重放」：版本文档合并已完成（docsMerge 落账）时，挑选合并重放对归文档合并管理的文件（发布文档提交与技能文档提交带入 main 的实际变更文件，按文件级映射到依据提交）不再参与三方比对——纯文档提交短路（不重放、不在 main 产生新提交，合入证据记 via='docs-merge' 与依据）；混合提交文档部分跳过、代码部分照常重放（冲突时定向重放，代码核对不上仍报真实冲突，冲突清单剔除托管文件）；条目全部提交纯托管的记 mergedVia='docs-merge' 与依据，条目行新增「文档随文档合并」徽标（中英文同步），重放证据计数只计真重放行。文档合并未做时行为不变（docsManaged 缺省 null）。引入来源：BUG-20261208-003（其修复只覆盖逐行完全相等；更早起因 REQ-20260926-002 的流程顺序，见 design.md「引入来源」节）。实现：build-git.mjs（i_docsMergeManaged 托管集合 + i_mergeIsolatedIntoMain 托管短路/恢复 amend/定向重放 + f_replaySkippingDocs 返回形态 status 对象与 skipFn 参数）、server.mjs（docsManaged 组装传入）、build-store.mjs（i_finishMerge 聚合 docs-merge、i_saveMergeReplays 透传 docsManaged）、web/build.js + web/i18n.js（徽标与计数、词条中英文同步）。验证：本单 5 条用例先红后绿（红灯 4 条 ERR_ASSERTION——SC-01/02/05 合并停在「隔离合并冲突（AGENTS.md）」、SC-03 报错含已托管的 AGENTS.md；护栏 SC-04 即绿），修复后 5/5 绿退出码 0；npm run lint 0 错误 0 警告退出码 0；关联回归 8 文件 55 条全绿退出码 0（003/REQ-20261208-003/004 recover+swallow/002/005/006/build-workflows）；i18n 2 文件 8 条全绿退出码 0。真实数据预演（临时共享克隆，已删除，真实仓库 main 前后一致 4703ab59）：不再停在 af9e3d59（EXPECT-04 达成）——重放成功 285 行、54 个条目完成、纳入 45 个被依赖提交（含 7fa6ea02 released-item 纳入），合入证据 3 行 via='docs-merge'（af37cb36/c3924afe 同构纯托管）+ 2 行 docsManaged（af9e3d59 混合跳过、代码照常重放）；之后停在 f7611d0c（REQ-20261031-001）报「隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）」，定性为真实冲突非本单同类问题——该文件不在 2.0.0 技能文档合并托管范围（只带入 6 个文件）且 main 上没有它（af9e3d59 重放按既有「.md 不落地」规则未带入），修复方向涉及技能文档覆盖范围或 .md 落地口径，未在本单扩大范围

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T07:47:54.020Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-007 · 2ba231718f5bd3b0c1c840afc14d3a26e67995b6 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T07:49:36.522Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-007 · 2ba231718f5bd3b0c1c840afc14d3a26e67995b6 · `node --test --test-name-pattern ^(?:SC-01 纯文档提交不再重放且合入证据记文档合并为准|SC-02 混合提交文档跳过代码照常重放|SC-03 代码部分真实冲突照常报错不列托管文件|SC-04 文档合并未做时照常重放报冲突|SC-05 同行被改写不报冲突且徽标中英文同步)$ scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 纯文档提交不再重放且合入证据记文档合并为准
ok 2 - SC-02 混合提交文档跳过代码照常重放
ok 3 - SC-03 代码部分真实冲突照常报错不列托管文件
ok 4 - SC-04 文档合并未做时照常重放报冲突
ok 5 - SC-05 同行被改写不报冲突且徽标中英文同步
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T07:49:40.245Z · /Users/adichou/Documents/src/agent-team-board · 2cd9c37c536add01af84d4160ae69163b71a9cbd · `node --test --test-name-pattern ^(?:SC-01 纯文档提交不再重放且合入证据记文档合并为准|SC-02 混合提交文档跳过代码照常重放|SC-03 代码部分真实冲突照常报错不列托管文件|SC-04 文档合并未做时照常重放报冲突|SC-05 同行被改写不报冲突且徽标中英文同步)$ scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 纯文档提交不再重放且合入证据记文档合并为准
ok 2 - SC-02 混合提交文档跳过代码照常重放
ok 3 - SC-03 代码部分真实冲突照常报错不列托管文件
ok 4 - SC-04 文档合并未做时照常重放报冲突
ok 5 - SC-05 同行被改写不报冲突且徽标中英文同步
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-007/1796802473933-f892958c`。
