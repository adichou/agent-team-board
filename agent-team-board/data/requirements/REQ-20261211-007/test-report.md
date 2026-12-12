# 测试报告 — REQ-20261211-007 支持需求特性开关管理

- 时间：2026-12-12T02:14:29.156Z
- 执行者：zcode-dev-batch1212
- 测试框架：node:test + Playwright(lite)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-007
- 上报时工作区 HEAD：51040664d8525918a82d5ac904b5e5dd5cb474af

特性开关管理落地：已合入需求详情一键创建「增加特性开关」需求单（SC-1/SC-2，含默认关闭与实验室免责声明模板、忙态防重复、失败可重试）；特性开关需求单合回 dev 时按条目 README 机器标记行自动登记 agent-team-board/data/requirements/feature-flags.json 并随收口提交入 dev（SC-3，幂等）；创建版本计划面板候选上方提示特性开关清单（SC-4，四态：加载/清单/空不显示/损坏失败态不阻断）；勾选一键创建「去掉特性开关」需求单（SC-5，未勾选禁用、失败保留勾选）；去掉单合回后自动移除登记并入 dev（SC-6，记录不存在跳过）。文案中英文同步（i18n.js）。7 条登记用例全绿 + 1 护栏，lint 通过，改动区域既有用例 39 例无回归。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T02:14:42.023Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-007 · 51040664d8525918a82d5ac904b5e5dd5cb474af · `npm run lint` · 通过（退出码 0）
- 2026-12-12T02:16:16.807Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-007 · 51040664d8525918a82d5ac904b5e5dd5cb474af · `node --test --test-name-pattern ^(?:SC-1-01 已合入需求详情显示增加特性开关按钮|SC-2-01 点击按钮创建特性开关需求单|SC-4-01 创建面板显示特性开关提示区与清单|SC-4-02 登记损坏时面板失败态不阻断创建|SC-5-01 勾选开关创建去掉特性开关需求单)$ scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 已合入需求详情显示增加特性开关按钮
ok 2 - SC-2-01 点击按钮创建特性开关需求单
ok 3 - SC-4-01 创建面板显示特性开关提示区与清单
ok 4 - SC-5-01 勾选开关创建去掉特性开关需求单
ok 5 - SC-4-02 登记损坏时面板失败态不阻断创建
````

- 2026-12-12T02:16:19.280Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-007 · 51040664d8525918a82d5ac904b5e5dd5cb474af · `node --test --test-name-pattern ^(?:SC-3-01 特性开关需求单合回后自动登记|SC-6-01 去掉开关需求单合回后移除登记)$ scripts/tests/ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-3-01 特性开关需求单合回后自动登记
ok 2 - SC-6-01 去掉开关需求单合回后移除登记
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T02:16:21.040Z · /Users/adichou/Documents/src/agent-team-board · ae0081b942a9352770a9cedcf75f96c9e358161a · `node --test --test-name-pattern ^(?:SC-1-01 已合入需求详情显示增加特性开关按钮|SC-2-01 点击按钮创建特性开关需求单|SC-4-01 创建面板显示特性开关提示区与清单|SC-4-02 登记损坏时面板失败态不阻断创建|SC-5-01 勾选开关创建去掉特性开关需求单)$ scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1-01 已合入需求详情显示增加特性开关按钮
ok 2 - SC-2-01 点击按钮创建特性开关需求单
ok 3 - SC-4-01 创建面板显示特性开关提示区与清单
ok 4 - SC-5-01 勾选开关创建去掉特性开关需求单
ok 5 - SC-4-02 登记损坏时面板失败态不阻断创建
````

- 2026-12-12T02:16:23.346Z · /Users/adichou/Documents/src/agent-team-board · ae0081b942a9352770a9cedcf75f96c9e358161a · `node --test --test-name-pattern ^(?:SC-3-01 特性开关需求单合回后自动登记|SC-6-01 去掉开关需求单合回后移除登记)$ scripts/tests/ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-3-01 特性开关需求单合回后自动登记
ok 2 - SC-6-01 去掉开关需求单合回后移除登记
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261211-007/1797041681957-b5ad1227`。
