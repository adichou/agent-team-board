# 测试报告 — BUG-20261204-005 定时测试失败：SC-01 留存时就不存在的文件条目不拦下上报 等 269 条用例

- 时间：2026-12-05T14:25:38.249Z
- 执行者：zcode-loop-w6
- 测试框架：node:test+playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005
- 上报时工作区 HEAD：e902eed3c1b41e6c23c543c1e6ca3f8708387db8

hold 裁定后修 i18n 退化模板：ZH_PATTERNS 反向编译跳过字面量锚点不足 3 的词条（全 681 条恰 5 条：◇ 秒/◇ 分 ◇ 秒/◇ 小时 ◇ 分=REQ-20261204-001、◇ 天/◇ 小时=6f2ead600 同类），5 个裁定用例 SC-22/SC-08/SC-CASES-TAB-01/SC-06/SC-CONFIRM-07 全部转绿且断言零改动，269 清单无已知红灯；lint 0 错 0 警、bin/agent 203/203、bin/tasks 132/132、config 7/7；UI 分区全量 1128 例 1125 过，3 败均归因不在本单：SC-SITE-I18N-01 为 HEAD 基线既有红（REQ-20261204-001 d0757f58 静态词条 '等待中':'Pending' 与 '待接受':'Pending' 撞英文值、ZH_EXACT 后者覆盖，HEAD 快照复现同签名，待另立新单），另 2 例单文件复跑 3/3 绿为并发竞态伪失败。引入来源：REQ-20261204-001（退化模板本体，经 git log -S 核验）、6f2ead600（天/小时词条，初始批量导入无单一源单）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T14:28:46.820Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · 2347553747e27b28146a570a22bf0d9c9b9ae2cd · `npm run lint` · 通过（退出码 0）
- 2026-12-05T14:29:57.744Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · 2347553747e27b28146a570a22bf0d9c9b9ae2cd · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````


## 合回后复验

- 2026-12-05T14:29:58.318Z · /Users/adichou/Documents/src/agent-team-board · 773f78ea29d07a8a6dbfd92c8737df8a9f9bc6d1 · `npm install` · 通过（退出码 0）

- 2026-12-05T14:29:58.948Z · /Users/adichou/Documents/src/agent-team-board · 773f78ea29d07a8a6dbfd92c8737df8a9f9bc6d1 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-005/1796480926759-c3847bae`。
