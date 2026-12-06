# 测试报告 — REQ-20261204-008 AI 测试上报状态为已测试、测试中

- 时间：2026-12-06T08:57:51.110Z
- 执行者：zcode-loop-1206k
- 测试框架：node:test + playwright（lite-board 装配）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-008
- 上报时工作区 HEAD：26d3c84d905f42cfba48193b7f43034c353d0fa9

修复队列与看板口径分叉：f_holdReason 的在途分支补上reportedAt一致性核对，人工重新上报后旧在途运行不再拦队列（SC-20转绿），真实派发仍由条目认领锁把守。本单20条用例全绿，相邻队列回归41条全绿，eslint 0错0警。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T08:57:53.357Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-008 · 404986be8c02c6e2bff6cee74333400f03d6dfa4 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T08:59:11.511Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-008 · 404986be8c02c6e2bff6cee74333400f03d6dfa4 · `node --test --test-name-pattern ^(?:SPEC-01 SC-01 看板接口按运行账本下发 testState|SPEC-01 SC-03 详情接口下属 bugs 逐项装配 testState|SPEC-01 SC-02 合回未完成的条目仍是 testing|SPEC-02 SC-04 待测试档卡片按状态显示徽标|SPEC-03 SC-05 详情头部与下属 Bug 行徽标三态|SPEC-04 SC-06 详情提示条按状态切换文案|SPEC-04 SC-08 新增文案切换英文后有翻译)$ scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01 SC-01 看板接口按运行账本下发 testState
ok 2 - SPEC-01 SC-02 合回未完成的条目仍是 testing
ok 3 - SPEC-01 SC-03 详情接口下属 bugs 逐项装配 testState
ok 4 - SPEC-02 SC-04 待测试档卡片按状态显示徽标
ok 5 - SPEC-03 SC-05 详情头部与下属 Bug 行徽标三态
ok 6 - SPEC-04 SC-06 详情提示条按状态切换文案
ok 7 - SPEC-04 SC-08 新增文案切换英文后有翻译
````

- 2026-12-06T08:59:13.900Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-008 · 404986be8c02c6e2bff6cee74333400f03d6dfa4 · `node --test --test-name-pattern ^(?:SPEC-01 SC-09 多条运行记录时只看最新一条|SPEC-01 SC-10 重新上报后旧运行不再构成标记|SPEC-01 SC-11 不在待测试家族的条目不带标记|SPEC-01 SC-12 失败释放与各合回形态的判定|SPEC-01 SC-13 运行记录损坏时按无记录降级|SPEC-01 SC-14 独立 Bug 条目同口径装配 testState|SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊|SPEC-02 SC-17 英文界面的悬停说明与抽屉三态文案|SPEC-03 SC-16 抽屉打开期间状态变化自动更新|SPEC-05 SC-18 指定领取与按条目发起拒绝已测试条目|SPEC-05 SC-19 重新上报后回到可领队列且徽标清除|SPEC-05 SC-20 测试期间重新上报后可再领)$ scripts/tests/ui/requirements/test-state-branches-req-20261204-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01 SC-09 多条运行记录时只看最新一条
ok 2 - SPEC-01 SC-10 重新上报后旧运行不再构成标记
ok 3 - SPEC-01 SC-11 不在待测试家族的条目不带标记
ok 4 - SPEC-01 SC-12 失败释放与各合回形态的判定
ok 5 - SPEC-01 SC-13 运行记录损坏时按无记录降级
ok 6 - SPEC-01 SC-14 独立 Bug 条目同口径装配 testState
ok 7 - SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊
ok 8 - SPEC-03 SC-16 抽屉打开期间状态变化自动更新
ok 9 - SPEC-02 SC-17 英文界面的悬停说明与抽屉三态文案
ok 10 - SPEC-05 SC-18 指定领取与按条目发起拒绝已测试条目
ok 11 - SPEC-05 SC-19 重新上报后回到可领队列且徽标清除
ok 12 - SPEC-05 SC-20 测试期间重新上报后可再领
````

- 2026-12-06T08:59:25.289Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-008 · 404986be8c02c6e2bff6cee74333400f03d6dfa4 · `node --test --test-name-pattern ^(?:SPEC-05 SC-07 领取跳过已测试条目且看板状态一致)$ scripts/tests/ui/tasks/test-state-filter-req-20261204-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-05 SC-07 领取跳过已测试条目且看板状态一致
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T08:59:28.988Z · /Users/adichou/Documents/src/agent-team-board · c2a460a3e7feb9e18d3f7fb94453e312a247ab76 · `node --test --test-name-pattern ^(?:SPEC-01 SC-01 看板接口按运行账本下发 testState|SPEC-01 SC-03 详情接口下属 bugs 逐项装配 testState|SPEC-01 SC-02 合回未完成的条目仍是 testing|SPEC-02 SC-04 待测试档卡片按状态显示徽标|SPEC-03 SC-05 详情头部与下属 Bug 行徽标三态|SPEC-04 SC-06 详情提示条按状态切换文案|SPEC-04 SC-08 新增文案切换英文后有翻译)$ scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01 SC-01 看板接口按运行账本下发 testState
ok 2 - SPEC-01 SC-02 合回未完成的条目仍是 testing
ok 3 - SPEC-01 SC-03 详情接口下属 bugs 逐项装配 testState
ok 4 - SPEC-02 SC-04 待测试档卡片按状态显示徽标
ok 5 - SPEC-03 SC-05 详情头部与下属 Bug 行徽标三态
ok 6 - SPEC-04 SC-06 详情提示条按状态切换文案
ok 7 - SPEC-04 SC-08 新增文案切换英文后有翻译
````

- 2026-12-06T08:59:31.128Z · /Users/adichou/Documents/src/agent-team-board · c2a460a3e7feb9e18d3f7fb94453e312a247ab76 · `node --test --test-name-pattern ^(?:SPEC-01 SC-09 多条运行记录时只看最新一条|SPEC-01 SC-10 重新上报后旧运行不再构成标记|SPEC-01 SC-11 不在待测试家族的条目不带标记|SPEC-01 SC-12 失败释放与各合回形态的判定|SPEC-01 SC-13 运行记录损坏时按无记录降级|SPEC-01 SC-14 独立 Bug 条目同口径装配 testState|SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊|SPEC-02 SC-17 英文界面的悬停说明与抽屉三态文案|SPEC-03 SC-16 抽屉打开期间状态变化自动更新|SPEC-05 SC-18 指定领取与按条目发起拒绝已测试条目|SPEC-05 SC-19 重新上报后回到可领队列且徽标清除|SPEC-05 SC-20 测试期间重新上报后可再领)$ scripts/tests/ui/requirements/test-state-branches-req-20261204-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-01 SC-09 多条运行记录时只看最新一条
ok 2 - SPEC-01 SC-10 重新上报后旧运行不再构成标记
ok 3 - SPEC-01 SC-11 不在待测试家族的条目不带标记
ok 4 - SPEC-01 SC-12 失败释放与各合回形态的判定
ok 5 - SPEC-01 SC-13 运行记录损坏时按无记录降级
ok 6 - SPEC-01 SC-14 独立 Bug 条目同口径装配 testState
ok 7 - SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊
ok 8 - SPEC-03 SC-16 抽屉打开期间状态变化自动更新
ok 9 - SPEC-02 SC-17 英文界面的悬停说明与抽屉三态文案
ok 10 - SPEC-05 SC-18 指定领取与按条目发起拒绝已测试条目
ok 11 - SPEC-05 SC-19 重新上报后回到可领队列且徽标清除
ok 12 - SPEC-05 SC-20 测试期间重新上报后可再领
````

- 2026-12-06T08:59:42.524Z · /Users/adichou/Documents/src/agent-team-board · c2a460a3e7feb9e18d3f7fb94453e312a247ab76 · `node --test --test-name-pattern ^(?:SPEC-05 SC-07 领取跳过已测试条目且看板状态一致)$ scripts/tests/ui/tasks/test-state-filter-req-20261204-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-05 SC-07 领取跳过已测试条目且看板状态一致
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261204-008/1796547473205-d41b3fb8`。
