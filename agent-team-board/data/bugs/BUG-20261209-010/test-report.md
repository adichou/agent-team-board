# 测试报告 — BUG-20261209-010 文档提示词用例「不同语言顺序的总结和校对提示覆盖页面与 Agent」页面动作过多，单独运行近 15 秒

- 时间：2026-12-10T00:59:11.988Z
- 执行者：zcode-dev-loop1210
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-010
- 上报时工作区 HEAD：53fddbfeefe89e9985f2368130922bc626297f74

测试内部操作路径重排完成：目标用例单独运行由基线 15080~15535 毫秒降至 999.6 毫秒（低于 5 秒门槛），门禁 SC-BUILD-DOC-PROMPT-11 单独运行 2021 毫秒绿灯（内层目标用例保持通过），整文件 16/16 全绿且 stderr 0 字节，npm run lint 0 错 0 警。5 组语言顺序断言与 check() 对照 HEAD 逐字保留；页面路径仅保留代表组 en,ja,cn 与 Agent 对照，逐文件审核改用装配层 version 覆写预置（播种输入）。引入来源 REQ-20261031-004（经 atb list 核验）。上一轮因用例操作路径与认领基线不一致被用例保护拦下交回分析，分析轮按 EXPECT-03 授权完成修订登记，本轮按修订版基线复验通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-10T00:59:14.706Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-010 · 53fddbfeefe89e9985f2368130922bc626297f74 · `npm run lint` · 通过（退出码 0）
- 2026-12-10T01:00:53.287Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-010 · 53fddbfeefe89e9985f2368130922bc626297f74 · `node --test --test-name-pattern ^(?:SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过)$ scripts/tests/ui/build/build-docs-prompt.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-10T01:00:56.420Z · /Users/adichou/Documents/src/agent-team-board · 875cf26cc798d14c51d5a83d6768cdfca8da6cc0 · `node --test --test-name-pattern ^(?:SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过)$ scripts/tests/ui/build/build-docs-prompt.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-010/1796864354611-e515ff4f`。
