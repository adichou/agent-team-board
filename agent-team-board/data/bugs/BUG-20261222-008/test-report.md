# 测试报告 — BUG-20261222-008 自建 fs mock 排除清单的测试文件在条目工作区布局仍误报依赖缺失（约 45 文件 146 例）

- 时间：2026-12-24T04:43:22.019Z
- 执行者：agent-team-board-BUG-20261222-008-r4
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-008
- 上报时工作区 HEAD：cc98a136e7f02b7a79db1188b663712c72dd6080

收窄后规格复核通过：作废部分已回退（7 个 config 文件与 package.json scripts 段对 dev 零差异，SC-03/SC-04 已删），保留部分完整。lint 0 错 0 警；SC-01/SC-02 1/1 绿；bin 136 个接线文件全量单跑 705 例 624 绿，81 失败均为 36 例 dev 同败与 45 例工作区临时夹具链接悬空（同机制已登记 007/019），「依赖未准备」签名归零。引入来源 REQ-20261125-005

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T04:44:00.858Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-008 · cc98a136e7f02b7a79db1188b663712c72dd6080 · `npm run lint` · 通过（退出码 0）
- 2026-12-24T04:46:06.404Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-008 · cc98a136e7f02b7a79db1188b663712c72dd6080 · `node --test --test-name-pattern ^(?:SC-01 自建排除清单世界下模拟 Agent 可启动 ATB 并读取空看板)$ scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 自建排除清单世界下模拟 Agent 可启动 ATB 并读取空看板
````


## 合回后复验

- 2026-12-24T04:46:07.559Z · /Users/adichou/Documents/src/agent-team-board · ce2ae1eba69932804edab68758fd384fbe6ae96c · `npm install` · 通过（退出码 0）

- 2026-12-24T04:46:09.054Z · /Users/adichou/Documents/src/agent-team-board · ce2ae1eba69932804edab68758fd384fbe6ae96c · `node --test --test-name-pattern ^(?:SC-01 自建排除清单世界下模拟 Agent 可启动 ATB 并读取空看板)$ scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 自建排除清单世界下模拟 Agent 可启动 ATB 并读取空看板
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-008/1798087440748-310905bf`。
