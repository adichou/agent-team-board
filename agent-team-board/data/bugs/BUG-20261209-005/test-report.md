# 测试报告 — BUG-20261209-005 依赖纳入把带非 .md 文件的条目文档提交当成代码纳入，在已删除条目的文档上冲突；报错还点名无关的条目

- 时间：2026-12-09T04:59:50.903Z
- 执行者：dev-worker
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-005
- 上报时工作区 HEAD：316d8fd6aa7daf5e22e61b91688410e6f70953dc

依赖纳入两处缺陷修复：纯条目文档提交判定从只认 .md 扩为按条目目录路径（agent-team-board/data/{requirements,bugs}/<ID>/ 内不论扩展名，混合提交只看代码部分，条目文档冲突跳过重放口径扩到无主提交）；「缺少前置提交」blocker 只取改过本次冲突文件（含改名前旧路径）的现存条目祖先，与冲突无关的未选祖先不再点名、无相关祖先时按真实冲突口径报错。新增 build-merge-docpath-bug-20261209-005.test.mjs 四条黑盒用例（SC-01~04 对应 EXPECT-01~04）登记前全红、修复后全绿；相关 24 条既有用例与 build-workflows 21 条回归全绿；npm run lint 0 错 0 警。引入来源 BUG-20261208-004。详见 test-cases.md。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T04:59:53.717Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-005 · 316d8fd6aa7daf5e22e61b91688410e6f70953dc · `npm run lint` · 通过（退出码 0）
- 2026-12-09T05:01:24.180Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-005 · 316d8fd6aa7daf5e22e61b91688410e6f70953dc · `node --test --test-name-pattern ^(?:SC-01 条目目录内非md文件也算条目文档|SC-02 混合提交只看代码且条目文档冲突不阻断|SC-03 点名前置必须改过冲突文件|SC-04 实际2\.0\.0形态不再停在文档纳入与无关点名)$ scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 条目目录内非md文件也算条目文档
ok 2 - SC-02 混合提交只看代码且条目文档冲突不阻断
ok 3 - SC-03 点名前置必须改过冲突文件
ok 4 - SC-04 实际2.0.0形态不再停在文档纳入与无关点名
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T05:01:27.016Z · /Users/adichou/Documents/src/agent-team-board · 3120667e76b020d1458df6be0132cbc207f422de · `node --test --test-name-pattern ^(?:SC-01 条目目录内非md文件也算条目文档|SC-02 混合提交只看代码且条目文档冲突不阻断|SC-03 点名前置必须改过冲突文件|SC-04 实际2\.0\.0形态不再停在文档纳入与无关点名)$ scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 条目目录内非md文件也算条目文档
ok 2 - SC-02 混合提交只看代码且条目文档冲突不阻断
ok 3 - SC-03 点名前置必须改过冲突文件
ok 4 - SC-04 实际2.0.0形态不再停在文档纳入与无关点名
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-005/1796792393660-a04e9100`。
