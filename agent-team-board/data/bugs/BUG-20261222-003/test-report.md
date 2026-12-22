# 测试报告 — BUG-20261222-003 打包 skills 文档全文无单号校验失败：技能文档带入完整单号（SC-PACK-01）

- 时间：2026-12-22T14:21:30.757Z
- 执行者：dev-atb-8
- 测试框架：Node.js (node:test) + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-003
- 上报时工作区 HEAD：9958cf303310f107493f566846ec77828ccc7b53

改写 4 篇打包 skills 文档 5 处完整单号为合规表述（时间/描述式，语义不变），守护测试与正则未动。验证：SC-PACK-01（package.test.mjs）12 过 0 败红灯转绿；stack-support 同口径门禁 2 过 0 败；npm run lint 0 错误 0 警告；grep 复扫 0 命中。引入来源：BUG-20261221-008 / BUG-20261221-009。 EXPECT-03 为人工评审维度（SC-03 豁免）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T23:08:20.588Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-003 · 18541d161e65060832f13da94891366b76d0ff9a · `npm run lint` · 通过（退出码 0）
- 2026-12-22T23:10:56.791Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-003 · 18541d161e65060832f13da94891366b76d0ff9a · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T23:10:57.715Z · /Users/adichou/Documents/src/agent-team-board · 75c989f089312e7075b52bf8b0a4f7ffc2cc2893 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-003/1797980900417-130cc15b`。
