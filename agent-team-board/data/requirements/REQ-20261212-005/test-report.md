# 测试报告 — REQ-20261212-005 发布流程改为 main 全量测试通过后再写回并提交版本号

- 时间：2026-12-12T12:00:09.569Z
- 执行者：worker-1797076617
- 测试框架：litenvi-node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261212-005
- 上报时工作区 HEAD：758820148bb0c683a0c98ced87ec2ec3cba5197e

发布动作清单由五步改为七步（main 全量测试 → 写回版本号并提交 → 打包 → 推送 main → 推送 dev → 置为已发布 → 发布到 npm）：写回并提交与打包从循环前挪入清单；写回后用 i_commitPaths 只提交 package.json/package-lock.json（版本已一致不提交、无 package.json 跳过），再把该提交重放进 main。验证：四个关联用例文件 64/64 通过、i18n 相关 17/17 通过、npm run lint 0 错误；实现与用例由此前轮次（run-20261212-975 交回分析前）写入工作区，本轮核对并复测；报告未校验用例登记（缺开发开始基线）、README 规格映射核对未生效，需人工复核。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T12:00:54.947Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261212-005 · 758820148bb0c683a0c98ced87ec2ec3cba5197e · `npm run lint` · 通过（退出码 0）
- 2026-12-12T12:02:29.047Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261212-005 · 758820148bb0c683a0c98ced87ec2ec3cba5197e · `node --test --test-name-pattern ^(?:SC-01 测试通过后按新顺序发布且动作清单按新顺序显示|SC-03 测试通过后写回版本号并只提交两个版本文件|SC-04 版本号提交进入 main 且推送后两个分支版本一致|SC-05 版本号已一致时不改动文件也不产生空提交|SC-06 打包在写回并提交之后且包内版本是新版本|SC-10 确认窗的发布计划按新顺序排列|SC-02 测试失败时版本号与仓库都不动|SC-07 写回失败停在写回并提交且排除故障后可重试|SC-08 重试不重复提交版本号也不重复打包)$ scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 测试通过后按新顺序发布且动作清单按新顺序显示
ok 2 - SC-02 测试失败时版本号与仓库都不动
ok 3 - SC-03 测试通过后写回版本号并只提交两个版本文件
ok 4 - SC-04 版本号提交进入 main 且推送后两个分支版本一致
ok 5 - SC-05 版本号已一致时不改动文件也不产生空提交
ok 6 - SC-06 打包在写回并提交之后且包内版本是新版本
ok 7 - SC-07 写回失败停在写回并提交且排除故障后可重试
ok 8 - SC-08 重试不重复提交版本号也不重复打包
ok 9 - SC-10 确认窗的发布计划按新顺序排列
````

- 2026-12-12T12:02:35.140Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261212-005 · 758820148bb0c683a0c98ced87ec2ec3cba5197e · `node --test --test-name-pattern ^(?:SC-03 本地项目确认后回写并打包)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 本地项目确认后回写并打包
````

- 2026-12-12T12:02:36.307Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261212-005 · 758820148bb0c683a0c98ced87ec2ec3cba5197e · `node --test --test-name-pattern ^(?:SC-01 发布按顺序推送 main 和 dev 后才置为已发布|SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布按顺序推送 main 和 dev 后才置为已发布
ok 2 - SC-08 main 全量测试失败后不推送
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T12:02:38.353Z · /Users/adichou/Documents/src/agent-team-board · eae13594a1ff2a63cff7737c2da8f1bc65c92546 · `node --test --test-name-pattern ^(?:SC-01 测试通过后按新顺序发布且动作清单按新顺序显示|SC-03 测试通过后写回版本号并只提交两个版本文件|SC-04 版本号提交进入 main 且推送后两个分支版本一致|SC-05 版本号已一致时不改动文件也不产生空提交|SC-06 打包在写回并提交之后且包内版本是新版本|SC-10 确认窗的发布计划按新顺序排列|SC-02 测试失败时版本号与仓库都不动|SC-07 写回失败停在写回并提交且排除故障后可重试|SC-08 重试不重复提交版本号也不重复打包)$ scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 测试通过后按新顺序发布且动作清单按新顺序显示
ok 2 - SC-02 测试失败时版本号与仓库都不动
ok 3 - SC-03 测试通过后写回版本号并只提交两个版本文件
ok 4 - SC-04 版本号提交进入 main 且推送后两个分支版本一致
ok 5 - SC-05 版本号已一致时不改动文件也不产生空提交
ok 6 - SC-06 打包在写回并提交之后且包内版本是新版本
ok 7 - SC-07 写回失败停在写回并提交且排除故障后可重试
ok 8 - SC-08 重试不重复提交版本号也不重复打包
ok 9 - SC-10 确认窗的发布计划按新顺序排列
````

- 2026-12-12T12:02:44.303Z · /Users/adichou/Documents/src/agent-team-board · eae13594a1ff2a63cff7737c2da8f1bc65c92546 · `node --test --test-name-pattern ^(?:SC-03 本地项目确认后回写并打包)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 本地项目确认后回写并打包
````

- 2026-12-12T12:02:45.518Z · /Users/adichou/Documents/src/agent-team-board · eae13594a1ff2a63cff7737c2da8f1bc65c92546 · `node --test --test-name-pattern ^(?:SC-01 发布按顺序推送 main 和 dev 后才置为已发布|SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布按顺序推送 main 和 dev 后才置为已发布
ok 2 - SC-08 main 全量测试失败后不推送
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261212-005/1797076854836-3add165d`。
